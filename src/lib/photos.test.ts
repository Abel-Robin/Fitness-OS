import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  canAddPhoto,
  deleteAllPhotos,
  listPhotos,
  photosSupported,
  targetDimensions,
  validatePhotoFile,
} from './photos';

describe('progress photos', () => {
  it('rejects non-images and oversized files with messages', () => {
    expect(validatePhotoFile({ type: 'application/pdf', size: 100 })).toEqual({
      ok: false,
      error: 'Only image files can be added.',
    });
    expect(validatePhotoFile({ type: 'image/jpeg', size: MAX_PHOTO_BYTES + 1 })).toEqual({
      ok: false,
      error: 'Each photo must be 2 MB or smaller.',
    });
    expect(validatePhotoFile({ type: 'image/png', size: 10 })).toEqual({ ok: true });
  });

  it('enforces the 500-photo cap with a message', () => {
    expect(canAddPhoto(MAX_PHOTOS - 1).ok).toBe(true);
    expect(canAddPhoto(MAX_PHOTOS)).toEqual({
      ok: false,
      error: 'The 500-photo limit is reached. Delete some photos first.',
    });
  });

  it('caps the long edge at 1080 px without upscaling', () => {
    expect(targetDimensions(2160, 1080)).toEqual({ width: 1080, height: 540 });
    expect(targetDimensions(1080, 2160)).toEqual({ width: 540, height: 1080 });
    expect(targetDimensions(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('explains when IndexedDB is unavailable instead of throwing on load', async () => {
    // jsdom has no IndexedDB, so this path is the documented unsupported path.
    expect(photosSupported(undefined)).toBe(false);
    await expect(listPhotos('u1')).rejects.toThrow('Photos are unavailable');
    await expect(deleteAllPhotos('u1')).resolves.toBeUndefined();
  });
});
