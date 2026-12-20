// helpers/expenseParties.js (#2). Mirrors server/src/utils/expenseParties.js;
// dev-tools/parity-check.mjs compares the two.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPayer,
  getPayerKey,
  getAddedBy,
  getSettlementTo,
  isSettlement,
  partyLabel,
  partyPayloadFromKey,
  canModifyExpense,
  memberKey,
  splitKey,
} from '../src/helpers/expenseParties.js';

const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const C = 'cccccccccccccccccccccccc';
const D = 'dddddddddddddddddddddddd';

test('keys and payloads', () => {
  assert.equal(memberKey({ _id: A }), `u:${A}`);
  assert.equal(memberKey({ isDummy: true, dummyId: D }), `d:${D}`);
  assert.equal(splitKey({ user: { _id: A } }), `u:${A}`);
  assert.equal(splitKey({ dummyId: D }), `d:${D}`);
  assert.deepEqual(partyPayloadFromKey(`u:${A}`), { userId: A });
  assert.deepEqual(partyPayloadFromKey(`d:${D}`), { dummyId: D });
  assert.equal(partyPayloadFromKey(null), null);
});

test('payer: paidBy from the server, else the old createdFor / createdBy', () => {
  const paidBy = { key: `d:${D}`, dummyId: D, name: 'Ravi', isGuest: true };
  assert.equal(getPayer({ paidBy }), paidBy);
  assert.deepEqual(getPayer({ createdFor: { _id: B, firstName: 'Bob', lastName: 'K' }, createdBy: A }), {
    key: `u:${B}`,
    userId: B,
    dummyId: null,
    name: 'Bob K',
    isGuest: false,
    isFormer: false,
  });
  assert.equal(getPayerKey({ createdBy: A }), `u:${A}`);
  assert.equal(getPayer({}), null);
  assert.equal(getAddedBy({ createdBy: { _id: A, firstName: 'Ann' } }).name, 'Ann');
});

test('settlements: type or category; receiver from settlementTo or the one split', () => {
  assert.equal(isSettlement({ type: 'settlement' }), true);
  assert.equal(isSettlement({ category: 'settlement' }), true);
  assert.equal(isSettlement({ type: 'expense' }), false);
  assert.equal(getSettlementTo({ type: 'expense' }), null);
  const legacy = { category: 'settlement', splitInfo: { splits: [{ dummyId: D, name: 'Ravi' }] } };
  assert.deepEqual(getSettlementTo(legacy), {
    key: `d:${D}`,
    userId: null,
    dummyId: D,
    name: 'Ravi',
    isGuest: true,
    isFormer: false,
  });
});

test('labels', () => {
  assert.equal(partyLabel({ userId: A, name: 'Ann' }, A), 'You');
  assert.equal(partyLabel({ name: 'Ravi', isGuest: true }, A), 'Ravi (Guest)');
  assert.equal(partyLabel(null, A), 'Someone');
});

test('who may edit: recorder or payer; the owner only when both have left', () => {
  const group = { createdBy: C, members: [A, B, C] };
  const exp = { groupId: 'g', createdBy: A, paidBy: { key: `u:${B}`, userId: B } };
  assert.equal(canModifyExpense(exp, group, A), true);
  assert.equal(canModifyExpense(exp, group, B), true);
  assert.equal(canModifyExpense(exp, group, C), false);
  assert.equal(canModifyExpense(exp, { createdBy: C, members: [C] }, C), true);
  assert.equal(canModifyExpense(exp, { createdBy: C, members: [B, C] }, C), false);
  assert.equal(canModifyExpense({ createdBy: A }, null, A), true);
  assert.equal(canModifyExpense({ createdBy: A }, null, B), false);
});
