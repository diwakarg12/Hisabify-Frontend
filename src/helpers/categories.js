// The one category config (#11). Every screen reads categories from here.
//
// Stored values are never migrated. Personal expenses store an id ("foodDining").
// Group expenses store one of the group's labels: today's labels, older ones
// ("Rent & Bills", "Travel & Fuel", "Medical", "Trip & Vacation"), or a label
// the user typed. categoryInfo() turns any of these into a single description.
// Matching is exact on a normalised value (lower case, letters and digits only).
// There is no substring guessing, so "Bookshelf" is a custom category, not Education.
import {
  FaShoppingBasket,
  FaUtensils,
  FaCar,
  FaBolt,
  FaHeartbeat,
  FaGamepad,
  FaShoppingBag,
  FaGraduationCap,
  FaHome,
  FaPlane,
  FaTag,
  FaExchangeAlt,
  FaHandHoldingUsd,
} from 'react-icons/fa';

export const CUSTOM_COLOR = '#0D9488';

// Order = order in pickers. `emoji` is used where a text-only chip fits better (group setup).
export const CATEGORIES = [
  {
    id: 'foodDining',
    label: 'Food & Dining',
    icon: FaUtensils,
    emoji: '🍔',
    color: '#D85A30',
    aliases: ['food', 'dining', 'restaurant', 'restaurants'],
  },
  { id: 'groceries', label: 'Groceries', icon: FaShoppingBasket, emoji: '🛒', color: '#1D9E75', aliases: ['grocery'] },
  {
    id: 'transport',
    label: 'Transport',
    icon: FaCar,
    emoji: '🚗',
    color: '#378ADD',
    aliases: ['travel & fuel', 'cab', 'fuel', 'taxi'],
  },
  {
    id: 'rent',
    label: 'Rent',
    icon: FaHome,
    emoji: '🏠',
    color: '#5F5E5A',
    aliases: ['rent & bills', 'rent & stay', 'home', 'stay'],
  },
  {
    id: 'utilities',
    label: 'Utilities',
    icon: FaBolt,
    emoji: '💡',
    color: '#7F77DD',
    aliases: ['utilities & bills', 'bills', 'electricity'],
  },
  { id: 'shopping', label: 'Shopping', icon: FaShoppingBag, emoji: '🛍️', color: '#D4537E', aliases: [] },
  { id: 'entertainment', label: 'Entertainment', icon: FaGamepad, emoji: '🎬', color: '#EF9F27', aliases: [] },
  {
    id: 'health',
    label: 'Health',
    icon: FaHeartbeat,
    emoji: '🏥',
    color: '#97C459',
    aliases: ['medical', 'medical & health', 'health & wellness'],
  },
  {
    id: 'travel',
    label: 'Travel',
    icon: FaPlane,
    emoji: '✈️',
    color: '#0EA5E9',
    aliases: ['trip & vacation', 'trip', 'vacation'],
  },
  { id: 'education', label: 'Education', icon: FaGraduationCap, emoji: '🎓', color: '#185FA5', aliases: [] },
  { id: 'other', label: 'Other', icon: FaTag, emoji: '🏷️', color: '#B4B2A9', aliases: ['miscellaneous', 'misc'] },
];

// Not choosable; only shown for rows that already carry them.
const SPECIAL = [
  { id: 'settlement', label: 'Settlement', icon: FaExchangeAlt, emoji: '🤝', color: '#64748B', aliases: [] },
  { id: 'lentMoney', label: 'Lent', icon: FaHandHoldingUsd, emoji: '🤝', color: '#10B981', aliases: [] },
  { id: 'borrowedMoney', label: 'Borrowed', icon: FaHandHoldingUsd, emoji: '🤝', color: '#EF4444', aliases: [] },
];

/** Built-in choices for a <select>: [{ value, label }]. */
export const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c.id, label: c.label }));

/** Suggested categories for a new group: the labels groups store. */
export const GROUP_CATEGORY_SUGGESTIONS = CATEGORIES.filter((c) => c.id !== 'other').map((c) => ({
  name: c.label,
  icon: c.emoji,
}));
export const DEFAULT_GROUP_CATEGORIES = ['Food & Dining', 'Groceries', 'Transport', 'Rent', 'Utilities', 'Shopping'];

export const normalizeCategory = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const LOOKUP = new Map();
for (const c of [...CATEGORIES, ...SPECIAL]) {
  for (const key of [c.id, c.label, ...c.aliases]) {
    const n = normalizeCategory(key);
    if (n && !LOOKUP.has(n)) LOOKUP.set(n, c);
  }
}

const cache = new Map();

/**
 * Describes any stored category value.
 * Returns { id, key, label, display, icon, color, emoji, custom }.
 * - key: a stable key for filtering/grouping ("foodDining", or "custom:<normalised>")
 * - label: the built-in name ("Rent"); display: what to show for this row. A stored
 *   id-like value ("foodDining", "food") shows the built-in name; a label a group
 *   chose ("Rent & Bills", "Medical") shows as stored, so lists match the group's own list.
 * - an empty value counts as Other
 */
export const categoryInfo = (value) => {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (cache.has(raw)) return cache.get(raw);
  const n = normalizeCategory(raw);
  const found = n ? LOOKUP.get(n) : LOOKUP.get('other');
  const idLike = !raw || /^[a-z][A-Za-z]*$/.test(raw);
  const info = found
    ? {
        id: found.id,
        key: found.id,
        label: found.label,
        display: idLike ? found.label : raw,
        icon: found.icon,
        color: found.color,
        emoji: found.emoji,
        custom: false,
      }
    : {
        id: null,
        key: `custom:${n}`,
        label: raw,
        display: raw,
        icon: FaTag,
        color: CUSTOM_COLOR,
        emoji: '🏷️',
        custom: true,
      };
  if (cache.size < 500) cache.set(raw, info);
  return info;
};

export const categoryLabel = (value) => categoryInfo(value).label;
export const categoryColor = (value) => categoryInfo(value).color;
export const isCustomCategory = (value) => Boolean(value) && categoryInfo(value).custom;

/** True when two stored values mean the same category ("Food & Dining" vs "foodDining"). */
export const sameCategory = (a, b) => categoryInfo(a).key === categoryInfo(b).key;
