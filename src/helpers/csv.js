// Export helpers (#12). No React or icon imports, so dev-tools/csv-check.mjs
// can test this file with plain node.

export const KIND_LABELS = { expense: 'Expense', settlement: 'Settlement', lendBorrow: 'Lend & Borrow' };

export const HEADERS = [
  'Date',
  'Type',
  'Group',
  'Description',
  'Category',
  'Amount (INR)',
  'Paid by',
  'Paid to',
  'Lent / Borrowed',
  'Person',
  'Your share (INR)',
  'Note',
];

export const rupees = (paise) => (Number.isFinite(paise) ? (paise / 100).toFixed(2) : '');

// One export row from the API → the cells of one CSV line.
// categoryLabel: value → text (the app passes categoryInfo(v).display).
export const rowCells = (r, categoryLabel = (v) => v || '') => [
  r.date || '',
  KIND_LABELS[r.kind] || r.kind || '',
  r.group || '',
  r.description || '',
  r.kind === 'settlement' ? 'Settlement' : r.kind === 'lendBorrow' ? '' : categoryLabel(r.category),
  rupees(r.amountPaise),
  r.paidBy || '',
  r.paidTo || '',
  r.direction === 'lent' ? 'Lent' : r.direction === 'borrowed' ? 'Borrowed' : '',
  r.counterparty || '',
  r.yourSharePaise === null || r.yourSharePaise === undefined ? '' : rupees(r.yourSharePaise),
  r.note || '',
];

// A text cell that a spreadsheet would run as a formula gets a leading
// apostrophe (CSV injection). Plain numbers like "12.50" are left alone.
const FORMULA_START = /^[=+\-@\t\r]/;
const NUMBER = /^-?\d+(\.\d+)?$/;

export const csvCell = (value) => {
  let s = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(s) && !NUMBER.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s) || /^\s|\s$/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
};

// UTF-8 with a BOM so Excel shows ₹ and other characters correctly; CRLF.
export const toCsv = (rows, categoryLabel) => {
  const lines = [HEADERS, ...rows.map((r) => rowCells(r, categoryLabel))].map((cells) => cells.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
};

export const exportFileName = (scopeTitle, from, to) => {
  const slug =
    String(scopeTitle || 'export')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'export';
  return `hisabify-${slug}-${from}${to && to !== from ? `-to-${to}` : ''}.csv`;
};

// Totals for the print page: spending (expenses only), my share, lent, borrowed.
export const totals = (rows) => {
  const t = { count: rows.length, spentPaise: 0, mySharePaise: 0, lentPaise: 0, borrowedPaise: 0, settledPaise: 0 };
  for (const r of rows) {
    if (r.kind === 'expense') {
      t.spentPaise += r.amountPaise || 0;
      t.mySharePaise += r.yourSharePaise || 0;
    } else if (r.kind === 'settlement') {
      t.settledPaise += r.amountPaise || 0;
    } else if (r.kind === 'lendBorrow') {
      if (r.direction === 'lent') t.lentPaise += r.amountPaise || 0;
      else if (r.direction === 'borrowed') t.borrowedPaise += r.amountPaise || 0;
    }
  }
  return t;
};

// "YYYY-MM" for a Date (local time).
export const monthKeyOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const monthsBetween = (a, b) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + 1;
