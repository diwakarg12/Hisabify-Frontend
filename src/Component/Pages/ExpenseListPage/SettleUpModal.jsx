import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addExpense, editExpense, getExpenses } from '../../../redux/expenseSlice';
import { formatMoney } from '../../../helpers/formatters';
import {
  userKey,
  memberKey,
  partyPayloadFromKey,
  pairwiseOwed,
  getPayer,
  getSettlementTo,
} from '../../../helpers/expenseParties';
import Button from '../../Common/Primitives/Button';
import Input from '../../Common/Primitives/Input';
import { FaArrowRight, FaCheckCircle, FaExchangeAlt, FaTimes } from 'react-icons/fa';

const EMPTY = [];

// Local calendar date as YYYY-MM-DD (not UTC, so late-evening entries keep today's date).
const toLocalDateInput = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return toLocalDateInput();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const money = (amt) => formatMoney(amt, 'INR', 'en-IN', !Number.isInteger(Number(amt)));

// Outer shell: hooks-free early return; the form mounts fresh on every open,
// so its initial state is always derived from the current props.
export const SettleUpModal = ({ isOpen, onClose, groupId, defaultFromKey, defaultToKey, expenseToEdit }) => {
  if (!isOpen || !groupId) return null;
  return (
    <SettleUpDialog
      key={expenseToEdit?._id || 'new'}
      onClose={onClose}
      groupId={groupId}
      defaultFromKey={defaultFromKey}
      defaultToKey={defaultToKey}
      expenseToEdit={expenseToEdit}
    />
  );
};

const SettleUpDialog = ({ onClose, groupId, defaultFromKey, defaultToKey, expenseToEdit }) => {
  const dispatch = useDispatch();

  const groups = useSelector((state) => state.group.groups) || EMPTY;
  const user = useSelector((state) => state.auth.user);
  const groupExpensesRaw = useSelector((state) => state.expense.groupExpenses?.[groupId]);
  const groupExpenses = groupExpensesRaw || EMPTY;

  const group = groups.find((g) => String(g._id) === String(groupId));
  const meKey = userKey(user?._id ? String(user._id) : null);
  const isEdit = !!expenseToEdit;

  // Party options: members + guests, plus any former parties on the edited row.
  const parties = useMemo(() => {
    const list = [];
    const seen = new Set();
    const push = (key, label) => {
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ key, label });
    };
    for (const m of group?.members || []) {
      const key = memberKey(m);
      const name = `${m.firstName || ''} ${m.lastName || ''}`.trim() || 'Member';
      push(key, key === meKey ? 'You' : name);
    }
    for (const d of group?.dummyMembers || []) {
      push(memberKey({ _id: d._id, dummyId: d._id, isDummy: true }), `${d.name} (Guest)`);
    }
    if (expenseToEdit) {
      for (const p of [getPayer(expenseToEdit), getSettlementTo(expenseToEdit)]) {
        if (!p?.key) continue;
        const base = p.key === meKey ? 'You' : p.isGuest ? `${p.name} (Guest)` : p.name;
        push(p.key, p.isFormer ? `${base} (former)` : base);
      }
    }
    return list;
  }, [group, meKey, expenseToEdit]);

  const labelFor = (key) => parties.find((p) => p.key === key)?.label || 'Someone';

  // Initial direction.
  const initial = useMemo(() => {
    if (expenseToEdit) {
      return { from: getPayer(expenseToEdit)?.key || '', to: getSettlementTo(expenseToEdit)?.key || '' };
    }
    const others = parties.filter((p) => p.key !== meKey);
    // Counterpart with the largest all-time pairwise balance with me.
    const pickCounterpart = () => {
      let best = null;
      for (const p of others) {
        const owedToMe = pairwiseOwed(groupExpenses, p.key, meKey);
        if (!best || Math.abs(owedToMe) > Math.abs(best.owedToMe)) best = { key: p.key, owedToMe };
      }
      return best;
    };
    if (defaultFromKey && defaultToKey) return { from: defaultFromKey, to: defaultToKey };
    if (defaultFromKey) {
      const to = defaultFromKey !== meKey ? meKey : pickCounterpart()?.key;
      return { from: defaultFromKey, to: to || '' };
    }
    if (defaultToKey) {
      const from = defaultToKey !== meKey ? meKey : pickCounterpart()?.key;
      return { from: from || '', to: defaultToKey };
    }
    const best = pickCounterpart();
    if (!best) return { from: meKey || '', to: '' };
    // Whoever owes pays: if they owe me, they are "From".
    return best.owedToMe > 0 ? { from: best.key, to: meKey } : { from: meKey, to: best.key };
  }, [expenseToEdit, parties, meKey, groupExpenses, defaultFromKey, defaultToKey]);

  const [fromKey, setFromKey] = useState(initial.from);
  const [toKey, setToKey] = useState(initial.to);
  // Until the user picks people themselves, follow the computed default, so a
  // modal opened before the group's expenses loaded still gets the right
  // direction once they arrive.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    setFromKey(initial.from);
    setToKey(initial.to);
  }, [initial, touched]);
  const [typedAmount, setTypedAmount] = useState(null); // null = not typed, follow suggestion
  const [note, setNote] = useState(expenseToEdit?.description || '');
  const [date, setDate] = useState(toLocalDateInput(expenseToEdit?.date));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState('');

  // Make sure balances are available for the suggestion.
  useEffect(() => {
    if (!groupExpensesRaw) dispatch(getExpenses({ groupId, isBackground: true }));
  }, [dispatch, groupId, groupExpensesRaw]);

  const sameParty = !!fromKey && fromKey === toKey;
  const owed = fromKey && toKey && !sameParty ? pairwiseOwed(groupExpenses, fromKey, toKey) : 0;
  const suggestion = owed > 0 ? owed : 0;

  const amount = isEdit
    ? String(expenseToEdit.amount ?? '')
    : typedAmount !== null
      ? typedAmount
      : suggestion > 0
        ? String(suggestion)
        : '';

  // "Bob owes you ₹350" / "You owe Bob ₹350" / "All settled between you".
  const balanceLine = (() => {
    if (!fromKey || !toKey || sameParty) return '';
    if (Math.abs(owed) < 0.005) return 'All settled between you';
    const [debtor, creditor] = owed > 0 ? [fromKey, toKey] : [toKey, fromKey];
    const d = labelFor(debtor);
    const c = labelFor(creditor);
    if (debtor === meKey) return `You owe ${c} ${money(Math.abs(owed))}`;
    if (creditor === meKey) return `${d} owes you ${money(Math.abs(owed))}`;
    return `${d} owes ${c} ${money(Math.abs(owed))}`;
  })();

  // The side that isn't me (for the quick toggles).
  const otherKey = fromKey === meKey ? toKey : toKey === meKey ? fromKey : toKey || fromKey;
  const canToggle = !!meKey && !!otherKey && otherKey !== meKey;
  const iPaid = fromKey === meKey && toKey === otherKey;
  const theyPaid = toKey === meKey && fromKey === otherKey;

  const setDirection = (from, to) => {
    setTouched(true);
    setFromKey(from);
    setToKey(to);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fromKey || !toKey) {
      setError('Choose who paid and who received');
      return;
    }
    if (sameParty) {
      setError('Payer and receiver must be different people');
      return;
    }
    const numericAmount = parseFloat(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError('Enter a valid settlement amount');
      return;
    }

    setIsSubmitting(true);
    setError('');
    const trimmedNote = note.trim();

    try {
      if (isEdit) {
        const data = {};
        if (fromKey !== initial.from) data.paidBy = partyPayloadFromKey(fromKey);
        if (toKey !== initial.to) data.settlementTo = partyPayloadFromKey(toKey);
        if (trimmedNote !== (expenseToEdit.description || '')) data.description = trimmedNote;
        if (date !== toLocalDateInput(expenseToEdit.date)) data.date = date;
        if (Object.keys(data).length) {
          await dispatch(editExpense({ expenseId: expenseToEdit._id, data, isPersonal: false, groupId })).unwrap();
        }
      } else {
        await dispatch(
          addExpense({
            groupId,
            data: {
              type: 'settlement',
              amount: numericAmount,
              description: trimmedNote,
              date,
              paidBy: partyPayloadFromKey(fromKey),
              settlementTo: partyPayloadFromKey(toKey),
            },
          })
        ).unwrap();
      }
      // getExpenses has no cache-skip, so this refreshes the group list in the background.
      dispatch(getExpenses({ groupId, isBackground: true }));
      setIsSubmitting(false);
      setSuccess({ from: labelFor(fromKey), to: labelFor(toKey), amount: numericAmount });
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err) {
      setIsSubmitting(false);
      setError(err?.message || (typeof err === 'string' ? err : '') || 'Could not record settlement. Please retry.');
    }
  };

  if (!group) return null;

  const selectClass = 'tactile-input w-full h-11 px-3 text-sm';
  const toggleClass = (active) =>
    `flex-1 h-9 rounded-xl text-xs font-semibold border transition-colors ${
      active
        ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
        : 'bg-[var(--surface-2)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]'
    } disabled:opacity-50 disabled:cursor-not-allowed`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[var(--surface-1)] border border-[var(--border)] rounded-2xl shadow-[var(--shadow-floating)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]">
          <h2 id="settle-title" className="text-lg font-semibold text-[var(--text-primary)]">
            {isEdit ? 'Edit settlement' : 'Settle up'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-1)] transition-colors"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="p-8 text-center space-y-4 animate-scaleUp">
            <div className="w-16 h-16 rounded-full bg-[var(--positive-bg)] text-[var(--positive)] flex items-center justify-center mx-auto shadow-lg animate-bounce">
              <FaCheckCircle className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-[var(--text-primary)]">
                {isEdit ? 'Updated!' : 'Settled!'}
              </h3>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                <span className="font-medium text-[var(--text-primary)]">{success.from}</span> →{' '}
                <span className="font-medium text-[var(--text-primary)]">{success.to}</span>{' '}
                <span className="font-bold text-[var(--positive)]">{money(success.amount)}</span> recorded
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Quick direction toggles */}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!canToggle}
                onClick={() => setDirection(meKey, otherKey)}
                className={toggleClass(iPaid)}
              >
                I paid them
              </button>
              <button
                type="button"
                disabled={!canToggle}
                onClick={() => setDirection(otherKey, meKey)}
                className={toggleClass(theyPaid)}
              >
                They paid me
              </button>
            </div>

            {/* From / To */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <label htmlFor="settle-from" className="text-xs font-semibold text-[var(--text-primary)] mb-1 block">
                  From (who pays)
                </label>
                <select
                  id="settle-from"
                  value={fromKey}
                  onChange={(e) => setDirection(e.target.value, toKey)}
                  className={selectClass}
                >
                  {!fromKey && <option value="">Select</option>}
                  {parties.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setDirection(toKey, fromKey)}
                title="Swap direction"
                aria-label="Swap direction"
                className="h-11 w-9 flex items-center justify-center text-[var(--brand)] rounded-lg hover:bg-[var(--surface-2)]"
              >
                <FaExchangeAlt className="w-4 h-4" />
              </button>
              <div>
                <label htmlFor="settle-to" className="text-xs font-semibold text-[var(--text-primary)] mb-1 block">
                  To (who receives)
                </label>
                <select
                  id="settle-to"
                  value={toKey}
                  onChange={(e) => setDirection(fromKey, e.target.value)}
                  className={selectClass}
                >
                  {!toKey && <option value="">Select</option>}
                  {parties.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {sameParty && (
              <p className="text-xs font-medium text-[var(--negative)]" role="alert">
                Payer and receiver must be different people
              </p>
            )}

            {/* Visual direction + balance */}
            {fromKey && toKey && !sameParty && (
              <div className="p-3 bg-[var(--surface-2)] rounded-xl border border-[var(--border)] text-center space-y-1">
                <div className="flex items-center justify-center gap-3 text-sm font-medium text-[var(--text-primary)]">
                  <span>{labelFor(fromKey)}</span>
                  <FaArrowRight className="text-[var(--brand)] w-4 h-4" />
                  <span>{labelFor(toKey)}</span>
                </div>
                {balanceLine && <p className="text-xs text-[var(--text-secondary)]">{balanceLine}</p>}
              </div>
            )}

            {/* Amount */}
            <Input
              label="Amount (₹)"
              type="number"
              inputMode="decimal"
              placeholder="0"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setTypedAmount(e.target.value)}
              readOnly={isEdit}
              helperText={isEdit ? 'Amount cannot be changed after recording.' : undefined}
              error={error}
              required
              autoFocus={!isEdit}
            />

            <Input
              label="Note (optional)"
              placeholder="e.g. Cash for dinner"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />

            <div className="pt-2">
              <Button type="submit" variant="primary" fullWidth isLoading={isSubmitting} disabled={sameParty}>
                {isEdit ? 'Save changes' : 'Record settlement'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SettleUpModal;
