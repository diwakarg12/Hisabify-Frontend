// Smaller, modern-format copies of Cloudinary images (#7). Inserts a delivery
// transformation after /upload/; any other URL is returned unchanged.
// Works on images uploaded before #7 too.
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export const cldUrl = (url, transformation = 'f_auto,q_auto') => {
  if (typeof url !== 'string' || !transformation) return url;
  const match = url.match(CLOUDINARY_UPLOAD);
  if (!match) return url;
  const [, head, rest] = match;
  // Already transformed by us: leave it alone.
  if (/^(?:[a-z]{1,3}_[^/]*)\//.test(rest) && !/^v\d+\//.test(rest)) return url;
  return `${head}${transformation}/${rest}`;
};

export const cldThumb = (url, width) => cldUrl(url, `c_limit,w_${width},f_auto,q_auto`);
