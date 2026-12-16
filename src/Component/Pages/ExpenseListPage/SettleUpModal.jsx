import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addExpense, editExpense, getExpenses } from '../../../redux/expenseSlice';
import { fetchGroupBalances, selectSummaryGroup } from '../../../redux/balanceSlice';
import { formatMoney, toDateInput, expenseDateRange, checkExpenseDate } from '../../../helpers/formatters';
import { parseRupeesToPaise, AMOUNT_ERROR } from '../../../helpers/money';
import {
  userKey,
  memberKey,
  partyPayloadFromKey,
  getPayer,
  getSettlementTo,
} from '../../../helpers/expenseParties';
import Button from '../../Common/Primitives/Button';
import Input from '../../Common/Primitives/Input';
import { FaArrowRight, FaCheckCircle, FaExchangeAlt, FaTimes } from 'react-icons/fa';

const EMPTY = [];

// India date as YYYY-MM-DD (shared helper; empty → today).
const toLocalDateInput = toDateInput;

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
  const hasGroupList = useSelector((state) => !!state.expense.groupExpenses?.[groupId]);
  const cachedGroup = useSelector((state) => state.balance.byGroup[groupId]);
  const summaryGroup = useSelector((state) => selectSummaryGroup(state, groupId));
  // Server balances for this group: the group's own entry, else the summary's.
  const view = cachedGroup?.data || summaryGroup;

  const group = groups.find((g) => String(g._id) === String(groupId));
  const meKey = userKey(user?._id ? String(user._id) : null);
  const isEdit = !!expenseToEdit;

  // Always load fresh balances for this group when the dialog opens.
  useEffect(() => {
    dispatch(fetchGroupBalances({ groupId, month: cachedGroup?.month || null, isBackground: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, groupId]);

  // Party options: current members + guests (people who can't be settled
  // with in the app are left out), plus any former parties on the edited row.
  const parties = useMemo(() => {
    const unsettleable = new Set((view?.parties || []).filter((p) => !p.settleable).map((p) => p.key));
    const list = [];
    const seen = new Set();
    const push = (key, label, force = false) => {
      if (!key || seen.has(key) || (!force && unsettleable.has(key))) return;
      seen.add(key);
      list.push({ key, label });
    };
    for (const m of group?.members || []) {
      if (!m) continue;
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
        push(p.key, p.isFormer ? `${base} (former)` : base, true);
      }
    }
    return list;
  }, [group, meKey, expenseToEdit, view]);

  const labelFor = (key) => parties.find((p) => p.key === key)?.label || 'Someone';

  // Suggested payments from the server (fewest payments that settle the group).
  const simplified = view?.simplified || EMPTY;
  const suggestedFor = (from, to) => simplified.find((t) => t.from === from && t.to === to)?.amount || 0;

  // Initial direction.
  const initial = useMemo(() => {
    if (expenseToEdit) {
      return { from: getPayer(expenseToEdit)?.key || '', to: getSettlementTo(expenseToEdit)?.key || '' };
    }
    const others = parties.filter((p) => p.key !== meKey);
    if (defaultFromKey && defaultToKey) return { from: defaultFromKey, to: defaultToKey };
    // With one side given, pair it with me if possible, else with its
    // suggested counterpart.
    const counterpart = (key, side) => {
      if (key !== meKey) return meKey;
      const t = simplified.find((x) => x[side] === key);
      return t ? t[side === 'from' ? 'to' : 'from'] : others[0]?.key || '';
    };
    if (defaultFromKey) return { from: defaultFromKey, to: counterpart(defaultFromKey, 'from') || '' };
    if (defaultToKey) return { from: counterpart(defaultToKey, 'to') || '', to: defaultToKey };
    // The largest suggested payment involving me, else the first suggestion,
    // else I pay the first other person.
    const mine = simplified
      .filter((t) => t.from === meKey || t.to === meKey)
      .sort((a, b) => b.amount - a.amount)[0];
    const pick = mine || simplified[0];
    if (pick) return { from: pick.from, to: pick.to };
    return { from: meKey || '', to: others[0]?.key || '' };
  }, [expenseToEdit, parties, meKey, simplified, defaultFromKey, defaultToKey]);

  const [fromKey, setFromKey] = useState(initial.from);
  const [toKey, setToKey] = useState(initial.to);
  // Until the user picks people themselves, follow the computed default, so a
  // modal opened before the balances loaded still gets the right direction
  // once they arrive.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    setFromKey(initial.from);
    setToKey(initial.to);
  }, [initial, touched]);
  const [typedAmount, setTypedAmount] = useState(null); // null = not typed, follow suggestion
  const [note, setNote] = useState(expenseToEdit?.description || '');
  const [date, setDate] = useState(toLocalDateInput(expenseToEdit?.date));
  const dateLimits = expenseDateRange(isEdit ? toLocalDateInput(expenseToEdit.date) : null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  // "Move to Lend & Borrow" (#5): ticked by default for a new settlement; on
  // edit it shows whether this settlement already has a linked record.
  const initialMove = isEdit ? !!expenseToEdit.lendBorrowId : true;
  const [moveToLendBorrow, setMoveToLendBorrow] = useState(initialMove);
  const [error, setError] = useState('');

  const sameParty = !!fromKey && fromKey === toKey;
  const suggestion = fromKey && toKey && !sameParty ? suggestedFor(fromKey, toKey) : 0;

  const amount = isEdit
    ? String(expenseToEdit.amount ?? '')
    : typedAmount !== null
      ? typedAmount
      : suggestion > 0
        ? String(suggestion)
        : '';

  // Hint for the chosen pair: the suggested amount, or that none is suggested.
  const pairLine = (() => {
    if (isEdit || !fromKey || !toKey || sameParty || !view) return '';
    if (suggestion > 0) {
      const verb = fromKey === meKey ? "pay" : "pays";
      return `Suggested: ${labelFor(fromKey)} ${verb} ${labelFor(toKey)} ${money(suggestion)}`;
    }
    return 'No suggested payment between them';
  })();

  // My position in this group, from the suggested payments.
  const myLine = (() => {
    if (!view) return '';
    const owes = view.me?.owes || EMPTY;
    const owed = view.me?.owed || EMPTY;
    if (!owes.length && !owed.length) return "You're all settled in this group";
    const parts = [
      ...owes.map((t) => `you pay ${labelFor(t.to)} ${money(t.amount)}`),
      ...owed.map((t) => `${labelFor(t.from)} pays you ${money(t.amount)}`),
    ];
    const text = parts.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  })();

  // The side that isn't me (for the quick toggles).
  const otherKey = fromKey === meKey ? toKey : toKey === meKey ? fromKey : toKey || fromKey;
  const canToggle = !!meKey && !!otherKey && otherKey !== meKey;
  const iPaid = fromKey === meKey && toKey === otherKey;
  const theyPaid = toKey === meKey && fromKey === otherKey;

  // Two guests can't have a Lend & Borrow record (neither has an account).
  const isGuestKey = (key) => String(key || '').startsWith('d:');
  const bothGuests = isGuestKey(fromKey) && isGuestKey(toKey);
  const moveEffective = moveToLendBorrow && !bothGuests;
  const moveHint = (() => {
    if (!fromKey || !toKey || sameParty || bothGuests) return '';
    const amt = amount && Number(amount) > 0 ? money(amount) : 'the amount';
    const clean = (k) => labelFor(k).replace(/ \(Guest\)$/, '').replace(/ \(former\)$/, '');
    const payer = clean(fromKey);
    const receiver = clean(toKey);
    let record;
    if (toKey === meKey) record = `You lent ${payer} ${amt}`;
    else if (fromKey === meKey) record = `You borrowed ${amt} from ${receiver}`;
    else record = `${receiver} lent ${payer} ${amt}`;
    const who = fromKey === meKey ? "You won't pay now" : `${payer} won't pay now`;
    const guest = isGuestKey(fromKey) ? receiver : isGuestKey(toKey) ? payer : null;
    const privacy = guest ? ` (a private record for ${guest === 'You' ? 'you' : guest})` : '';
    return `${who}: ${amt} moves to Lend & Borrow as "${record}"${privacy}. Untick if the money was really paid.`;
  })();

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
    // The amount is locked on edit (older records may not meet the new rule).
    const amountPaise = isEdit ? null : parseRupeesToPaise(amount);
    if (!isEdit && !amountPaise) {
      setError(AMOUNT_ERROR);
      return;
    }
    const numericAmount = isEdit ? Number(expenseToEdit.amount) : amountPaise / 100;
    const dateProblem = checkExpenseDate(date, { unchangedFrom: isEdit ? toLocalDateInput(expenseToEdit.date) : null });
    if (dateProblem) {
      setError(dateProblem);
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
        if (moveEffective !== initialMove) data.moveToLendBorrow = moveEffective;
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
              moveToLendBorrow: moveEffective,
            },
          })
        ).unwrap();
      }
      // Balances refresh by themselves (redux/balanceListeners.js). The group's
      // expense list is refreshed only if it is loaded.
      if (hasGroupList) dispatch(getExpenses({ groupId, isBackground: true }));
      setIsSubmitting(false);
      setSuccess({ from: labelFor(fromKey), to: labelFor(toKey), amount: numericAmount, moved: moveEffective });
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
              {success.moved && (
                <p className="text-xs text-[var(--text-secondary)] mt-1">Moved to Lend &amp; Borrow</p>
              )}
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
                {pairLine && <p className="text-xs text-[var(--text-secondary)]">{pairLine}</p>}
              </div>
            )}

            {!isEdit && myLine && (
              <p className="text-xs text-[var(--text-secondary)] text-center">{myLine}</p>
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

            <Input
              label="Date"
              type="date"
              value={date}
              min={dateLimits.min}
              max={dateLimits.max}
              onChange={(e) => setDate(e.target.value)}
              required
            />

            {/* Move to Lend & Borrow */}
            {!bothGuests && (
              <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] space-y-1.5">
                <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={moveToLendBorrow}
                    onChange={(e) => setMoveToLendBorrow(e.target.checked)}
                    className="w-4 h-4 accent-[var(--brand)]"
                  />
                  Move to Lend &amp; Borrow
                </label>
                {moveToLendBorrow && moveHint && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed" data-testid="move-hint">{moveHint}</p>
                )}
              </div>
            )}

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
