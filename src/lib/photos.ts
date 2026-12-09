/**
 * Local progress photos.
 *
 * Deliberately stored in IndexedDB, not in the localStorage envelope: photos
 * are excluded from the JSON export, the cloud mirror, the merge function and
 * account-level sync. They never leave the device. Deleting the account clears
 * the object store through `deleteAllPhotos`.
 */

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTOS = 500;
export const MAX_PHOTO_EDGE = 1080;

const DB_NAME = 'forge-photos';
const STORE = 'photos';
const DB_VERSION = 1;

export interface PhotoRecord {
  id: string;
  userId: string;
  createdAt: string;
  takenAt: string;
  width: number;
  height: number;
  size: number;
  blob: Blob;
  thumbnail: Blob;
}

export interface PhotoValidation {
  ok: boolean;
  error?: string;
}

export function validatePhotoFile(input: { type: string; size: number }): PhotoValidation {
  if (!input.type.startsWith('image/')) {
    return { ok: false, error: 'Only image files can be added.' };
  }
  if (input.size > MAX_PHOTO_BYTES) {
    return { ok: false, error: 'Each photo must be 2 MB or smaller.' };
  }
  if (input.size <= 0) return { ok: false, error: 'That file is empty.' };
  return { ok: true };
}

export function canAddPhoto(count: number): PhotoValidation {
  if (count >= MAX_PHOTOS) {
    return {
      ok: false,
      error: `The ${MAX_PHOTOS}-photo limit is reached. Delete some photos first.`,
    };
  }
  return { ok: true };
}

/** Longest edge capped at `maxEdge`, preserving aspect ratio (never upscales). */
export function targetDimensions(
  width: number,
  height: number,
  maxEdge = MAX_PHOTO_EDGE,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function photosSupported(
  scope: { indexedDB?: IDBFactory } | undefined = globalThis as never,
): boolean {
  return Boolean(scope && scope.indexedDB);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!photosSupported(globalThis as never)) {
      reject(new Error('Photos are unavailable on this device (IndexedDB is disabled).'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('userId', 'userId');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open photo storage.'));
  });
}

function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = run(transaction.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Photo storage error.'));
        transaction.oncomplete = () => database.close();
      }),
  );
}

export async function listPhotos(userId: string): Promise<PhotoRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly');
    const index = transaction.objectStore(STORE).index('userId');
    const request = index.getAll(userId);
    request.onsuccess = () =>
      resolve((request.result as PhotoRecord[]).sort((a, b) => b.takenAt.localeCompare(a.takenAt)));
    request.onerror = () => reject(request.error ?? new Error('Could not read photos.'));
    transaction.oncomplete = () => db.close();
  });
}

export async function addPhoto(record: PhotoRecord): Promise<void> {
  const existing = await listPhotos(record.userId);
  const cap = canAddPhoto(existing.length);
  if (!cap.ok) throw new Error(cap.error);
  await tx('readwrite', (store) => store.put(record));
}

export async function deletePhoto(id: string): Promise<void> {
  await tx('readwrite', (store) => store.delete(id));
}

/** Removes every photo for an account (used by account deletion). */
export async function deleteAllPhotos(userId?: string): Promise<void> {
  if (!photosSupported(globalThis as never)) return;
  if (!userId) {
    await tx('readwrite', (store) => store.clear());
    return;
  }
  const rows = await listPhotos(userId);
  await Promise.all(rows.map((row) => deletePhoto(row.id)));
}

async function blobToBitmap(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function drawScaled(
  image: HTMLImageElement,
  maxEdge: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = targetDimensions(image.naturalWidth, image.naturalHeight, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
  );
  if (!blob) throw new Error('Could not encode the photo.');
  return { blob, width, height };
}

/** Downscale an imported photo and build its stored thumbnail. */
export async function preparePhoto(input: {
  file: File;
  userId: string;
  id: string;
  takenAt: string;
}): Promise<PhotoRecord> {
  const validation = validatePhotoFile(input.file);
  if (!validation.ok) throw new Error(validation.error);
  const image = await blobToBitmap(input.file);
  const full = await drawScaled(image, MAX_PHOTO_EDGE);
  const thumb = await drawScaled(image, 320);
  return {
    id: input.id,
    userId: input.userId,
    createdAt: new Date().toISOString(),
    takenAt: input.takenAt,
    width: full.width,
    height: full.height,
    size: full.blob.size,
    blob: full.blob,
    thumbnail: thumb.blob,
  };
}
