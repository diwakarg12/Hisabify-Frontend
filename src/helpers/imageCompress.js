// Shrinks a photo in the browser before upload (#7), with no library: decode,
// draw on a canvas at most `maxSide` pixels wide/high, re-encode as JPEG.
// Phone photos (often 3–8 MB) become a few hundred KB.

export const MAX_PICK_BYTES = 25 * 1024 * 1024; // refused before decoding
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // Cloudinary free-plan image limit

export class ImageError extends Error {}

const decode = async (file) => {
  if (typeof createImageBitmap === 'function') {
    // from-image keeps phone photos upright (EXIF orientation).
    return createImageBitmap(file, { imageOrientation: 'from-image' });
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
};

const toBlob = (canvas, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

export const compressImage = async (file, { maxSide = 1600, quality = 0.8 } = {}) => {
  if (!file || !String(file.type || '').startsWith('image/') || /svg/i.test(file.type)) {
    throw new ImageError('Only image files are allowed');
  }
  if (file.size > MAX_PICK_BYTES) {
    throw new ImageError('Image is too large (max 25 MB)');
  }

  const original = () => {
    if (file.size > MAX_UPLOAD_BYTES) throw new ImageError('Image is too large (max 10 MB)');
    return file;
  };

  let image;
  try {
    image = await decode(file);
  } catch {
    // E.g. HEIC outside Safari: Cloudinary converts it itself.
    return original();
  }

  const width = image.width || image.naturalWidth;
  const height = image.height || image.naturalHeight;
  if (!width || !height) return original();

  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  // JPEG has no transparency: use a white background.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (typeof image.close === 'function') image.close();

  const blob = await toBlob(canvas, quality);
  if (!blob || blob.size >= file.size) return original();
  return blob;
};
