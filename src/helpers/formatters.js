/**
 * HisabiFY Money and Date Formatters
 * Strict adherence to Product Rules (Section 4.1 & 4.2)
 */

/**
 * Money as text, e.g. ₹1,23,456 or ₹45.50 (Indian grouping).
 * The 4th argument picks how paise are shown (#11):
 * - default ('auto'): paise only when there are any: ₹45.50, ₹1,200
 * - true: always two decimals: ₹1,200.00 (detail views)
 * - { compact: true }: whole rupees, for charts and very narrow tiles
 * The amount is first rounded to whole paise, so float sums never show as ₹0.30000000004.
 */
export const formatMoney = (amount, currency = 'INR', locale = 'en-IN', showPaise = 'auto') => {
  if (amount === undefined || amount === null || amount === '' || isNaN(Number(amount))) {
    return '₹0';
  }
  const paise = Math.round(Number(amount) * 100);
  const compact = typeof showPaise === 'object' && showPaise !== null && showPaise.compact;
  let digits;
  if (compact) digits = 0;
  else if (showPaise === true) digits = 2;
  else digits = paise % 100 === 0 ? 0 : 2;
  const value = compact ? Math.round(paise / 100) : paise / 100;

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${currency === 'INR' ? '₹' : currency + ' '}${value.toLocaleString(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    })}`;
  }
};

/**
 * Format dates into relative terms: "Today", "Yesterday", "X days ago"
 * Fallback format: 26 Aug 2026 (Never includes day of the week)
 */
export const formatRelativeDate = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const diffTime = startOfToday.getTime() - startOfTarget.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays <= 7) return `${diffDays} days ago`;

  // Standard fallback format: "26 Aug 2026"
  const day = date.getDate();
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();

  return `${day} ${month} ${year}`;
};

/**
 * Format relative date for OKCredit timeline headers ("Aaj", "Yesterday", "22 Sep 2026")
 */
export const formatOkCreditDate = (dateInput) => {
  if (!dateInput) return 'Aaj';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const diffTime = startOfToday.getTime() - startOfTarget.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Aaj';
  if (diffDays === 1) return 'Yesterday';

  const day = date.getDate();
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();

  return `${day} ${month} ${year}`;
};

/**
 * Format time only (e.g. 10:42 AM)
 */
export const formatTimeOnly = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return '';

  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;

  return `${hours}:${minutes} ${ampm}`;
};


/**
 * Format added on timestamp with date and time (e.g. 17 Sep 2026 at 2:30 PM)
 */
export const formatAddedOnDate = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return '';

  const day = date.getDate();
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;

  return `${day} ${month} ${year}, ${hours}:${minutes} ${ampm}`;
};

/**
 * Check if an expense object has been updated after its creation
 */
export const isExpenseUpdated = (expense) => {
  if (!expense || !expense.updatedAt || !expense.createdAt) return false;
  const createdTime = new Date(expense.createdAt).getTime();
  const updatedTime = new Date(expense.updatedAt).getTime();
  return !isNaN(updatedTime) && !isNaN(createdTime) && updatedTime - createdTime > 1000;
};


// ─── Expense dates (India time), mirrored from server/src/utils/dates.js ─────
// Expense dates are "YYYY-MM-DD" strings. They can be from the 1st of last
// month up to 90 days ahead (counting today).
const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Today's date in India as YYYY-MM-DD (not UTC, so entries made after
// midnight keep today's date).
export const todayIST = (now = new Date()) => istDateFormatter.format(now);

// A stored date as YYYY-MM-DD for a date input (older records may carry a
// full timestamp); today when empty.
export const toDateInput = (value) => {
  if (!value) return todayIST();
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? todayIST() : todayIST(d);
};

const shiftDays = (ymd, days) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

// Allowed range for an expense date: { min, max } as YYYY-MM-DD.
// keepDate: an existing (older) date that must stay selectable when editing.
export const expenseDateRange = (keepDate = null, now = new Date()) => {
  const today = todayIST(now);
  const [y, m] = today.split('-').map(Number);
  let min = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const max = shiftDays(today, 89);
  if (keepDate && keepDate < min) min = keepDate;
  return { min, max };
};

// null when the date is allowed, else a message. unchanged: an edit that
// keeps the stored date is always fine.
export const checkExpenseDate = (value, { unchangedFrom = null } = {}) => {
  if (unchangedFrom && value === unchangedFrom) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return 'Pick a date';
  const { min, max } = expenseDateRange();
  if (value < min) return 'Date can be from the 1st of last month only';
  if (value > max) return 'Date can be at most 90 days ahead';
  return null;
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Spent date as "16 Dec 2026". Read from the YYYY-MM-DD text, so no timezone
// can move it to another day.
export const formatSpentDate = (value) => {
  if (!value) return '';
  const ymd = toDateInput(value);
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return String(value);
  return `${d} ${MONTH_SHORT[m - 1]} ${y}`;
};
