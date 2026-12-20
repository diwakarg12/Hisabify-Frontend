// helpers/money.js (mirrors server/src/utils/money.js) and formatMoney.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRupeesToPaise, splitEqually, MAX_AMOUNT_PAISE } from '../src/helpers/money.js';
import { formatMoney } from '../src/helpers/formatters.js';

test('parseRupeesToPaise: positive, at most 2 decimals', () => {
  assert.equal(parseRupeesToPaise(45.5), 4550);
  assert.equal(parseRupeesToPaise('45.50'), 4550);
  assert.equal(parseRupeesToPaise(' 12 '), 1200);
  assert.equal(parseRupeesToPaise('0.01'), 1);
  assert.equal(parseRupeesToPaise(MAX_AMOUNT_PAISE / 100), MAX_AMOUNT_PAISE);
  for (const bad of [
    0,
    '0',
    -5,
    '1.234',
    '1e3',
    'abc',
    '',
    null,
    undefined,
    NaN,
    Infinity,
    {},
    MAX_AMOUNT_PAISE / 100 + 1,
  ]) {
    assert.equal(parseRupeesToPaise(bad), null, String(bad));
  }
});

test('splitEqually always adds up; leftover paise go to the first entries', () => {
  assert.deepEqual(splitEqually(1000, 3), [334, 333, 333]);
  assert.deepEqual(splitEqually(1001, 3), [334, 334, 333]);
  assert.deepEqual(splitEqually(5, 1), [5]);
  assert.deepEqual(splitEqually(100, 0), []);
  for (const [total, n] of [
    [1, 7],
    [99999, 13],
    [30000, 3],
  ]) {
    assert.equal(
      splitEqually(total, n).reduce((a, b) => a + b, 0),
      total,
    );
  }
});

test('formatMoney shows paise only when the amount is not whole', () => {
  assert.equal(formatMoney(45.5), '₹45.50');
  assert.equal(formatMoney(1200), '₹1,200');
  assert.equal(formatMoney(1234567), '₹12,34,567');
  assert.equal(formatMoney(0.01), '₹0.01');
  assert.equal(formatMoney(null), '₹0');
  assert.equal(formatMoney(12, 'INR', 'en-IN', true), '₹12.00');
  assert.equal(formatMoney(45.5, 'INR', 'en-IN', { compact: true }), '₹46');
});
