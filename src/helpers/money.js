// Money helpers, mirrored from server/src/utils/money.js (keep them in sync).
// Amounts are handled in whole paise so splits always add up to the total.

export const MAX_AMOUNT_RUPEES = 10000000; // ₹1,00,00,000
export const MAX_AMOUNT_PAISE = MAX_AMOUNT_RUPEES * 100;

// A positive rupee amount with at most 2 decimals, as whole paise; null if invalid.
export const parseRupeesToPaise = (value) => {
  let text;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    text = String(value);
  } else if (typeof value === 'string') {
    text = value.trim();
  } else {
    return null;
  }
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > MAX_AMOUNT_PAISE) return null;
  return paise;
};

export const AMOUNT_ERROR = 'Enter an amount above 0 with at most 2 decimals';

// Equal split: everyone gets floor(total / n); the leftover paise go one each
// to the first entries (put the payer first).
export const splitEqually = (totalPaise, n) => {
  if (!n) return [];
  const base = Math.floor(totalPaise / n);
  const left = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < left ? 1 : 0));
};
