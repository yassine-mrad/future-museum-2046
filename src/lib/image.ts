import { MAX_IMAGE_DATA_URL } from '../domain/schemas';

const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

/**
 * Safe image handling: only PNG/JPEG/WebP, decoded by the browser and re-encoded through a canvas.
 * Re-encoding strips metadata (EXIF, GPS) and any non-image payload, and keeps the result small
 * enough to travel over a DataChannel and live inside the shared document.
 */
export async function compressImage(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type)) throw new Error('Formats acceptés : PNG, JPEG ou WebP.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Image trop lourde (8 Mo maximum avant compression).');
  const bitmap = await createImageBitmap(file);
  try {
    for (const [maxSide, quality] of [[640, 0.75], [480, 0.6], [360, 0.5], [240, 0.45]] as const) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let url = canvas.toDataURL('image/webp', quality);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality); // Safari without WebP encoding
      if (url.length <= MAX_IMAGE_DATA_URL) return url;
    }
  } finally {
    bitmap.close();
  }
  throw new Error('Impossible de réduire suffisamment cette image.');
}
