// Lend & Borrow helpers (#5).
// isLegacyLendBorrow mirrors server/src/utils/lendBorrow.js: keep them in sync.
// Records come from GET /lend-borrow already seen from "my" side
// (direction 'lent' | 'borrowed', counterparty { key, userId, name, phone }).
import { formatMoney } from './formatters.js';

const LEGACY_CATEGORIES = ['lentMoney', 'borrowedMoney'];
// Whole word at the start: "Lent to Rahul". Not "Talent show" or "Lentils".
const LEGACY_PREFIX = /^\s*(?:lent|borrowed)\s+\S/i;

// True for an old-style lend/borrow row in the personal expense list. Such
// rows are shown on the Lend & Borrow page, not as spending.
export const isLegacyLendBorrow = (exp) => {
  if (!exp || exp.groupId || exp.isPersonal === false) return false;
  if (LEGACY_CATEGORIES.includes(exp.category)) return true;
  return LEGACY_PREFIX.test(String(exp.description || ''));
};

// Lend & Borrow page filter (#16): which contacts to list, by balance.
export const LB_STATUS_OPTIONS = [
  { id: 'all', label: 'All contacts' },
  { id: 'get', label: 'You get' },
  { id: 'give', label: 'You give' },
  { id: 'settled', label: 'Settled' },
];

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
const paiseOf = (r) => (Number.isSafeInteger(r.amountPaise) ? r.amountPaise : toPaise(r.amount));
const ts = (v) => new Date(v || 0).getTime();

// A ?contact= value: "u:<id>" / "n:<name>", or (older links) a bare name.
export const contactKeyFromParam = (raw) => {
  const t = String(raw || '').trim();
  if (/^[un]:/.test(t)) return t.startsWith('n:') ? `n:${t.slice(2).trim().toLowerCase()}` : t;
  return `n:${t.toLowerCase()}`;
};

const runningText = (paise) => {
  if (paise > 0) return `${formatMoney(paise / 100)} Due`;
  if (paise < 0) return `${formatMoney(Math.abs(paise) / 100)} Advance`;
  return '₹0.00 Settled';
};

// Groups records by contact. Sums are in paise, so totals never drift.
// Returns { byKey, list (latest first), totalYouWillGet, totalYouWillGive }
// in rupees. Each contact: key, name, userId, hasAccount, phone, photo, lentTotal,
// borrowedTotal, netBalance (> 0 = they owe me), lastDate, transactions
// (oldest first, each with isLent, runningBalance, runningBalanceText).
export const summarizeContacts = (records = []) => {
  const byKey = {};
  for (const rec of records) {
    const cp = rec.counterparty || {};
    const key = cp.key || `n:${String(cp.name || '').toLowerCase()}`;
    if (!byKey[key]) {
      byKey[key] = {
        key,
        name: cp.name || 'Someone',
        userId: cp.userId || null,
        hasAccount: !!cp.hasAccount,
        accountDeleted: !!cp.accountDeleted,
        phone: null,
        photo: null,
        lentPaise: 0,
        borrowedPaise: 0,
        lastDate: rec.date || rec.createdAt || null,
        transactions: [],
      };
    }
    const c = byKey[key];
    const p = paiseOf(rec);
    if (rec.direction === 'lent') c.lentPaise += p;
    else c.borrowedPaise += p;
    c.transactions.push({ ...rec, isLent: rec.direction === 'lent' });
    if (ts(rec.date || rec.createdAt) > ts(c.lastDate)) c.lastDate = rec.date || rec.createdAt;
  }

  let getPaise = 0;
  let givePaise = 0;
  for (const c of Object.values(byKey)) {
    c.transactions.sort((a, b) => ts(a.date) - ts(b.date) || ts(a.createdAt) - ts(b.createdAt));
    let run = 0;
    for (const tx of c.transactions) {
      run += tx.isLent ? paiseOf(tx) : -paiseOf(tx);
      tx.runningBalance = run / 100;
      tx.runningBalanceText = runningText(run);
      // The latest name and phone win (a contact may have been renamed).
      if (tx.counterparty?.name) c.name = tx.counterparty.name;
      if (tx.counterparty?.phone) c.phone = tx.counterparty.phone;
      if (tx.counterparty?.photo) c.photo = tx.counterparty.photo;
    }
    const net = c.lentPaise - c.borrowedPaise;
    c.lentTotal = c.lentPaise / 100;
    c.borrowedTotal = c.borrowedPaise / 100;
    c.netBalance = net / 100;
    if (net > 0) getPaise += net;
    else givePaise -= net;
  }

  const list = Object.values(byKey).sort((a, b) => ts(b.lastDate) - ts(a.lastDate));
  return { byKey, list, totalYouWillGet: getPaise / 100, totalYouWillGive: givePaise / 100 };
};

// Digits with country code (10 digits → India), or null if it doesn't look
// like a phone number. Mirrors server normalizePhone.
export const normalizePhone = (raw) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 11 || digits.length > 15) return null;
  return digits;
};

export const looksLikeEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());

// WhatsApp link: to the number when known, else WhatsApp asks whom to send to.
export const whatsappUrl = (phone, text) =>
  `https://wa.me/${phone ? normalizePhone(phone) || '' : ''}?text=${encodeURIComponent(text)}`;

export const formatPhone = (digits) => (digits ? `+${digits}` : '');
