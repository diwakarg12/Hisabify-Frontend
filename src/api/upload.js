// Direct signed uploads to Cloudinary (#7). The image is shrunk in the
// browser, the API signs the upload (/api/uploads/sign), and the file goes
// straight to Cloudinary; only the resulting URL is sent to the API later.
// This avoids Vercel's 4.5 MB request limit and keeps the API fast.

import { api, ApiError } from './client';
import { compressImage, ImageError } from '../helpers/imageCompress';

const SIZES = {
  receipt: { maxSide: 1600, quality: 0.8 },
  avatar: { maxSide: 512, quality: 0.85 },
};

const isAbort = (error) => error?.name === 'AbortError';

// kind: 'receipt' | 'avatar'. Resolves to the image's https URL.
// Throws ApiError (code ABORTED when `signal` aborts it).
export const uploadImage = async (file, kind, { signal } = {}) => {
  let blob;
  try {
    blob = await compressImage(file, SIZES[kind]);
  } catch (error) {
    if (error instanceof ImageError) throw new ApiError(400, 'BAD_IMAGE', error.message);
    throw new ApiError(400, 'BAD_IMAGE', 'Could not read this image');
  }
  if (signal?.aborted) throw new ApiError(0, 'ABORTED', 'Upload cancelled');

  // background: the form shows its own "Uploading…", not the full-screen loader.
  const signed = await api.post('/uploads/sign', { kind }, { background: true });
  if (signal?.aborted) throw new ApiError(0, 'ABORTED', 'Upload cancelled');

  const form = new FormData();
  form.append('file', blob, blob.name || 'image.jpg');
  form.append('api_key', signed.apiKey);
  form.append('signature', signed.signature);
  Object.entries(signed.params).forEach(([key, value]) => form.append(key, value));

  let response;
  try {
    // No credentials: Cloudinary is another site and needs no cookie.
    response = await fetch(signed.uploadUrl, { method: 'POST', body: form, credentials: 'omit', signal, quiet: true });
  } catch (error) {
    if (isAbort(error)) throw new ApiError(0, 'ABORTED', 'Upload cancelled');
    throw new ApiError(0, 'NETWORK', 'Upload failed, please check your connection');
  }

  let result = null;
  try {
    result = await response.json();
  } catch {
    result = null;
  }
  if (!response.ok || !result?.secure_url) {
    throw new ApiError(response.status, 'UPLOAD_FAILED', 'Upload failed, please try again');
  }
  return result.secure_url;
};
