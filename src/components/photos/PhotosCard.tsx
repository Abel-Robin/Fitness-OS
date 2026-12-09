import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge, Card, SectionHeader } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Input';
import {
  MAX_PHOTOS,
  addPhoto,
  canAddPhoto,
  deleteAllPhotos,
  deletePhoto,
  listPhotos,
  preparePhoto,
  validatePhotoFile,
  type PhotoRecord,
} from '@/lib/photos';
import { toDateKey, uid } from '@/lib/utils';

export function PhotosCard({ userId }: { userId: string }) {
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [unsupported, setUnsupported] = useState(false);
  const [error, setError] = useState('');
  const [takenAt, setTakenAt] = useState(toDateKey());
  const [compare, setCompare] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    try {
      setPhotos(await listPhotos(userId));
      setUnsupported(false);
    } catch {
      setUnsupported(true);
      setPhotos([]);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const map: Record<string, string> = {};
    photos.forEach((photo) => {
      map[photo.id] = URL.createObjectURL(photo.thumbnail);
    });
    setThumbs(map);
    return () => {
      Object.values(map).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [photos]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const validation = validatePhotoFile(file);
    if (!validation.ok) {
      setError(validation.error ?? 'That photo cannot be added.');
      return;
    }
    const cap = canAddPhoto(photos.length);
    if (!cap.ok) {
      setError(cap.error ?? 'The photo limit is reached.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const prepared = await preparePhoto({ file, userId, id: uid('photo'), takenAt });
      await addPhoto(prepared);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not store that photo.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const selected = photos.filter((p) => compare.includes(p.id));

  return (
    <Card className="p-4 sm:p-5">
      <SectionHeader
        title="Progress photos"
        subtitle="Stored on this device only"
        icon={Camera}
        action={
          <Badge>
            {photos.length}/{MAX_PHOTOS}
          </Badge>
        }
      />
      {unsupported ? (
        <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-[11px] leading-relaxed text-amber-200">
          Photos cannot be stored on this device because IndexedDB is unavailable. Everything else
          keeps working.
        </p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <Field label="Photo date">
              <Input type="date" value={takenAt} onChange={(e) => setTakenAt(e.target.value)} />
            </Field>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              aria-label="Add progress photo"
              className="field cursor-pointer file:mr-2 file:rounded file:border-0 file:bg-white/10 file:px-2 file:py-1 file:text-xs file:text-ink-100"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => fileRef.current?.click()}
              aria-label="Choose a progress photo"
            >
              Add photo
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-xs text-ember">
              {error}
            </p>
          )}

          {selected.length === 2 && (
            <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Photo comparison">
              {selected.map((photo) => (
                <figure key={photo.id} className="rounded-lg border border-white/[0.08] p-1.5">
                  <img
                    src={URL.createObjectURL(photo.blob)}
                    alt={`Progress photo from ${photo.takenAt}`}
                    className="h-40 w-full rounded object-cover"
                  />
                  <figcaption className="mt-1 text-center text-[10px] text-ink-400">
                    {photo.takenAt}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {photos.length > 0 ? (
            <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((photo) => (
                <li key={photo.id} className="relative">
                  <img
                    src={thumbs[photo.id]}
                    alt={`Progress photo from ${photo.takenAt}`}
                    className="h-24 w-full rounded-lg border border-white/[0.06] object-cover"
                  />
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCompare((prev) =>
                          prev.includes(photo.id)
                            ? prev.filter((id) => id !== photo.id)
                            : [...prev.slice(-1), photo.id],
                        )
                      }
                      className="text-[10px] text-ink-400 hover:text-lime-300"
                      aria-pressed={compare.includes(photo.id)}
                    >
                      {compare.includes(photo.id) ? 'Selected' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete photo from ${photo.takenAt}`}
                      className="text-ink-500 hover:text-ember"
                      onClick={async () => {
                        await deletePhoto(photo.id);
                        setCompare((prev) => prev.filter((id) => id !== photo.id));
                        await refresh();
                      }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-ink-500">
              No photos yet. Add one to compare your physique over time.
            </p>
          )}

          {photos.length > 0 && (
            <Button
              size="sm"
              variant="danger"
              icon={Trash2}
              className="mt-3"
              onClick={async () => {
                await deleteAllPhotos(userId);
                setCompare([]);
                await refresh();
              }}
            >
              Delete all photos
            </Button>
          )}
        </>
      )}
      <p className="mt-3 text-[10px] leading-relaxed text-ink-500">
        Photos never leave this device: they are excluded from the JSON export, the cloud mirror and
        the merge, and are deleted with your account.
      </p>
    </Card>
  );
}
