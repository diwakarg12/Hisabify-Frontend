// Shared helpers for "who paid", "who added" and settlements on group expenses.
//
// The server enriches every group expense with:
//   type:         'expense' | 'settlement'
//   paidBy:       Party   (the payer; for a settlement, the person paying)
//   settlementTo: Party | null   (settlement only: the person receiving)
//   addedBy:      Party   (who recorded it)
// where Party = { key: 'u:<userId>' | 'd:<dummyId>', userId, dummyId, name, isGuest, isFormer }.
//
// Freshly added rows from older code paths may lack these, so every helper
// falls back to the legacy fields (createdFor / createdBy).

const idOf = (v) => (v ? String(v._id || v) : null);

export const userKey = (userId) => (userId ? `u:${userId}` : null);
export const guestKey = (dummyId) => (dummyId ? `d:${dummyId}` : null);

// Key for a member object as built in the UI ({ _id, isDummy, dummyId }).
export const memberKey = (m) => (m?.isDummy ? guestKey(idOf(m.dummyId || m._id)) : userKey(idOf(m)));

// Key for a split entry from splitInfo.splits.
export const splitKey = (s) => (s?.user ? userKey(idOf(s.user)) : s?.dummyId ? guestKey(idOf(s.dummyId)) : null);

// Payload shape the server expects for a party: { userId } or { dummyId }.
export const partyPayloadFromKey = (key) => {
  if (!key) return null;
  const [kind, id] = [key.slice(0, 1), key.slice(2)];
  return kind === 'd' ? { dummyId: id } : { userId: id };
};

export const isSettlement = (expense) =>
  expense?.type === 'settlement' || expense?.category === 'settlement';

export const getPayer = (expense) => {
  if (expense?.paidBy?.key) return expense.paidBy;
  const legacy = expense?.createdFor || expense?.createdBy;
  const id = idOf(legacy);
  if (!id) return null;
  const name = legacy?.firstName ? `${legacy.firstName} ${legacy.lastName || ''}`.trim() : 'Member';
  return { key: userKey(id), userId: id, dummyId: null, name, isGuest: false, isFormer: false };
};

export const getPayerKey = (expense) => getPayer(expense)?.key || null;

export const getAddedBy = (expense) => {
  if (expense?.addedBy?.key) return expense.addedBy;
  const id = idOf(expense?.createdBy);
  if (!id) return null;
  const c = expense.createdBy;
  const name = c?.firstName ? `${c.firstName} ${c.lastName || ''}`.trim() : 'Member';
  return { key: userKey(id), userId: id, dummyId: null, name, isGuest: false, isFormer: false };
};

export const getSettlementTo = (expense) => {
  if (!isSettlement(expense)) return null;
  if (expense?.settlementTo?.key) return expense.settlementTo;
  const only = expense?.splitInfo?.splits?.[0];
  if (!only) return null;
  const key = splitKey(only);
  const name = only.user?.firstName ? `${only.user.firstName} ${only.user.lastName || ''}`.trim() : only.name || 'Member';
  return { key, userId: only.user ? idOf(only.user) : null, dummyId: only.dummyId ? idOf(only.dummyId) : null, name, isGuest: !!only.dummyId, isFormer: false };
};

// Display label for a party, e.g. "Bob", "Guesty (Guest)", "You".
export const partyLabel = (party, currentUserId) => {
  if (!party) return 'Someone';
  if (party.userId && String(party.userId) === String(currentUserId)) return 'You';
  return party.isGuest ? `${party.name} (Guest)` : party.name;
};

// Who may edit/delete (mirrors the server rule): the person who added it or
// the person who paid. The group owner only when neither is still in the group.
export const canModifyExpense = (expense, group, currentUserId) => {
  const me = String(currentUserId || '');
  if (!me || !expense) return false;
  if (!expense.groupId) return idOf(expense.createdBy) === me;
  const added = getAddedBy(expense);
  const payer = getPayer(expense);
  if (added?.userId === me || payer?.userId === me) return true;
  const memberIds = new Set((group?.members || []).map((m) => idOf(m)));
  const addedActive = added?.userId && memberIds.has(added.userId);
  const payerActive = payer?.userId && memberIds.has(payer.userId);
  return idOf(group?.createdBy) === me && !addedActive && !payerActive;
};

// All-time net balance per party from a group's expenses (settlements included).
// Positive = the group owes them; negative = they owe. Returns Map<key, number>.
export const computeAllTimeNet = (expenses = []) => {
  const net = new Map();
  const add = (key, amt) => key && net.set(key, (net.get(key) || 0) + amt);
  for (const e of expenses) {
    if (!e || e.isDeleted) continue;
    const splits = e.splitInfo?.splits || [];
    if (!splits.length) continue; // incomplete row: skip rather than guess
    add(getPayerKey(e), Number(e.amount) || 0);
    for (const s of splits) add(splitKey(s), -(Number(s.splittedAmount) || 0));
  }
  return net;
};

// All-time amount `fromKey` owes `toKey` directly (pairwise, from expenses each
// paid for the other plus settlements between them). Positive = from owes to.
export const pairwiseOwed = (expenses = [], fromKey, toKey) => {
  let owed = 0;
  for (const e of expenses) {
    if (!e || e.isDeleted) continue;
    const payer = getPayerKey(e);
    for (const s of e.splitInfo?.splits || []) {
      const k = splitKey(s);
      const amt = Number(s.splittedAmount) || 0;
      if (payer === toKey && k === fromKey) owed += amt; // to paid for from
      if (payer === fromKey && k === toKey) owed -= amt; // from paid for to
    }
  }
  return Math.round(owed * 100) / 100;
};
