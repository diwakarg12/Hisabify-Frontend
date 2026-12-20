// helpers/categories.js (#11). Moved from dev-tools/cat-check.mjs in #14.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/helpers/categories.js';

const id = (v) => C.categoryInfo(v).id;

test('every built-in category is found by its id and its label', () => {
  for (const c of C.CATEGORIES) {
    assert.equal(id(c.id), c.id);
    assert.equal(id(c.label), c.id);
  }
});

test('old labels map to the built-in ids', () => {
  const old = {
    'Food & Dining': 'foodDining',
    'Rent & Bills': 'rent',
    'Travel & Fuel': 'transport',
    Medical: 'health',
    'Trip & Vacation': 'travel',
    'Utilities & Bills': 'utilities',
    'Medical & Health': 'health',
    'Rent & Stay': 'rent',
    'Health & Wellness': 'health',
    Miscellaneous: 'other',
    Restaurants: 'foodDining',
    shopping: 'shopping',
    fooddining: 'foodDining',
    ' Groceries ': 'groceries',
    GROCERIES: 'groceries',
    settlement: 'settlement',
    lentMoney: 'lentMoney',
    borrowedMoney: 'borrowedMoney',
  };
  for (const [k, v] of Object.entries(old)) assert.equal(id(k), v, k);
});

test('empty → Other', () => {
  for (const v of ['', null, undefined, '   ']) assert.equal(id(v), 'other');
});

test('custom labels keep their text (no substring guessing)', () => {
  for (const v of ['Bookshelf', 'Snacks', 'Gym', 'Movie night', 'Foodies club']) {
    const i = C.categoryInfo(v);
    assert.deepEqual(
      [i.custom, i.label, i.color, i.key],
      [true, v, C.CUSTOM_COLOR, `custom:${C.normalizeCategory(v)}`],
    );
  }
  assert.equal(C.isCustomCategory(''), false);
  assert.equal(C.isCustomCategory('Food & Dining'), false);
});

test('sameCategory', () => {
  assert.equal(C.sameCategory('Food & Dining', 'foodDining'), true);
  assert.equal(C.sameCategory('Rent & Bills', 'Rent'), true);
  assert.equal(C.sameCategory('Snacks', 'snacks'), true);
  assert.equal(C.sameCategory('Snacks', 'Gym'), false);
});

test('options and suggestions', () => {
  assert.equal(C.CATEGORY_OPTIONS.length, C.CATEGORIES.length);
  assert.equal(
    C.CATEGORY_OPTIONS.some((o) => o.value === 'settlement'),
    false,
  );
  assert.ok(C.DEFAULT_GROUP_CATEGORIES.every((d) => C.GROUP_CATEGORY_SUGGESTIONS.some((s) => s.name === d)));
});

test('ids, labels and aliases never clash across categories', () => {
  const seen = new Map();
  for (const c of C.CATEGORIES) {
    for (const k of [c.id, c.label, ...c.aliases]) {
      const n = C.normalizeCategory(k);
      if (seen.has(n)) assert.equal(seen.get(n), c.id, `alias clash: ${k}`);
      seen.set(n, c.id);
    }
  }
});

test('display text: ids show the built-in name, group labels show as stored', () => {
  const exp = {
    foodDining: 'Food & Dining',
    food: 'Food & Dining',
    groceries: 'Groceries',
    'Rent & Bills': 'Rent & Bills',
    Medical: 'Medical',
    'Trip & Vacation': 'Trip & Vacation',
    Snacks: 'Snacks',
    '': 'Other',
    lentMoney: 'Lent',
    Entertainment: 'Entertainment',
  };
  for (const [k, v] of Object.entries(exp)) assert.equal(C.categoryInfo(k).display, v, k);
});
