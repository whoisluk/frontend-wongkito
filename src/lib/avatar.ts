// Profile photo helpers. The chosen picture is cropped to a square and shrunk in the browser, so
// only a small JPEG (about 10–20 KB) is sent to the server, whatever the size of the original.
// The server re-checks the result (backend/src/utils/avatar.ts).

export const AVATAR_SIZE = 192; // px; shown at 28–64 px, so this stays sharp on high-density screens
export const AVATAR_QUALITY = 0.82;
export const MAX_AVATAR_SOURCE_BYTES = 5 * 1024 * 1024;
export const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp';

const ACCEPTED_TYPES = AVATAR_ACCEPT.split(',');

const loadBitmap = async (file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> => {
  // createImageBitmap applies the photo's rotation (EXIF) so phone pictures are not sideways.
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // fall through to the <img> route below
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Foto tidak bisa dibaca. Coba foto lain.'));
      el.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
};

/** Returns the picture as a square JPEG data URL, or throws an Error with a message fit to show. */
export const prepareAvatar = async (file: File): Promise<string> => {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new Error('Foto harus berformat JPG, PNG, atau WebP.');
  if (file.size > MAX_AVATAR_SOURCE_BYTES) throw new Error('Ukuran foto maksimal 5 MB.');

  const { source, width, height, release } = await loadBitmap(file);
  try {
    if (!width || !height) throw new Error('Foto tidak bisa dibaca. Coba foto lain.');

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung pemrosesan foto.');

    // JPEG has no transparency; a transparent PNG would otherwise turn black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);

    // Centre square crop ("cover"), so faces are not stretched.
    const side = Math.min(width, height);
    ctx.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    return canvas.toDataURL('image/jpeg', AVATAR_QUALITY);
  } finally {
    release();
  }
};
