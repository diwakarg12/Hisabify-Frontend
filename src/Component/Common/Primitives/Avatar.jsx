import React, { useState } from 'react';
import { cldThumb } from '../../../helpers/cloudinaryUrl';

// Round avatar (#11): the photo if there is one and it loads, else initials.
const SIZES = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-28 h-28 text-3xl',
};
const THUMB_PX = { xs: 56, sm: 72, md: 88, lg: 128, xl: 224 };

const initialsOf = (name = '') =>
  String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export const Avatar = ({ src, name = '', size = 'sm', className = '', tone = 'brand', title }) => {
  const [failed, setFailed] = useState(false);
  const [lastSrc, setLastSrc] = useState(src);
  if (src !== lastSrc) {
    setLastSrc(src);
    setFailed(false);
  }
  const tones = {
    brand: 'bg-[var(--brand-light)] text-[var(--brand)]',
    muted: 'bg-[var(--surface-2)] text-[var(--text-secondary)]',
    warning: 'bg-[var(--warning-bg)] text-[var(--warning)]',
  };
  const showImg = src && !failed;
  return (
    <span
      title={title}
      className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden font-bold select-none border border-[var(--border)] ${
        SIZES[size] || SIZES.sm
      } ${showImg ? 'bg-[var(--surface-2)]' : tones[tone] || tones.brand} ${className}`}
    >
      {showImg ? (
        <img
          src={cldThumb(src, THUMB_PX[size] || 72)}
          alt={name ? `${name}'s photo` : ''}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden={Boolean(name)}>{initialsOf(name)}</span>
      )}
    </span>
  );
};

export default Avatar;
