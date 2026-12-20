// helpers/lendBorrow.js (#5). isLegacyLendBorrow mirrors the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLegacyLendBorrow,
  summarizeContacts,
  normalizePhone,
  whatsappUrl,
  contactKeyFromParam,
  looksLikeEmail,
} from '../src/helpers/lendBorrow.js';

test('isLegacyLendBorrow: category or whole word "Lent"/"Borrowed" at the start', () => {
  assert.equal(isLegacyLendBorrow({ category: 'lentMoney', description: 'x' }), true);
  assert.equal(isLegacyLendBorrow({ category: 'borrowedMoney' }), true);
  assert.equal(isLegacyLendBorrow({ description: 'Lent to Rahul' }), true);
  assert.equal(isLegacyLendBorrow({ description: '  borrowed from Mom' }), true);
  assert.equal(isLegacyLendBorrow({ description: 'Talent show' }), false);
  assert.equal(isLegacyLendBorrow({ description: 'Lentils' }), false);
  assert.equal(isLegacyLendBorrow({ description: 'Lent' }), false);
  assert.equal(isLegacyLendBorrow({ description: 'Lent to Rahul', groupId: 'g1' }), false);
  assert.equal(isLegacyLendBorrow({ description: 'Lent to Rahul', isPersonal: false }), false);
  assert.equal(isLegacyLendBorrow(null), false);
});

test('summarizeContacts: per-person totals in paise, running balance, latest name and phone', () => {
  const s = summarizeContacts([
    { direction: 'lent', amount: 100, date: '2026-12-01', counterparty: { key: 'n:ravi', name: 'Ravi' } },
    {
      direction: 'borrowed',
      amountPaise: 2550,
      date: '2026-12-02',
      counterparty: { key: 'n:ravi', name: 'Ravi K', phone: '919876543210' },
    },
    {
      direction: 'borrowed',
      amount: 10,
      date: '2026-11-01',
      counterparty: { key: 'u:1', name: 'Mom', userId: '1', hasAccount: true },
    },
  ]);
  assert.equal(s.totalYouWillGet, 74.5);
  assert.equal(s.totalYouWillGive, 10);
  const [ravi, mom] = s.list;
  assert.deepEqual([ravi.key, ravi.name, ravi.phone, ravi.netBalance], ['n:ravi', 'Ravi K', '919876543210', 74.5]);
  assert.deepEqual(
    ravi.transactions.map((t) => t.runningBalanceText),
    ['₹100 Due', '₹74.50 Due'],
  );
  assert.deepEqual(
    [mom.key, mom.hasAccount, mom.netBalance, mom.transactions[0].runningBalanceText],
    ['u:1', true, -10, '₹10 Advance'],
  );
  assert.deepEqual(summarizeContacts([]).list, []);
});

test('phones and links', () => {
  assert.equal(normalizePhone('98765 43210'), '919876543210');
  assert.equal(normalizePhone('09876543210'), '919876543210');
  assert.equal(normalizePhone('+44 7700 900123'), '447700900123');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone(''), null);
  assert.equal(whatsappUrl('9876543210', 'Hi ₹5'), 'https://wa.me/919876543210?text=Hi%20%E2%82%B95');
  assert.equal(whatsappUrl(null, 'Hi'), 'https://wa.me/?text=Hi');
  assert.equal(contactKeyFromParam('u:abc'), 'u:abc');
  assert.equal(contactKeyFromParam('n: Ravi '), 'n:ravi');
  assert.equal(contactKeyFromParam('Ravi'), 'n:ravi');
  assert.equal(looksLikeEmail('a@b.co'), true);
  assert.equal(looksLikeEmail('9876543210'), false);
});
