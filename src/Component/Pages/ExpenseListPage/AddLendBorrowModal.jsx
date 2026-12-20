import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { addLendBorrow, editLendBorrow, findPerson } from '../../../redux/lendBorrowSlice';
import { getAllGroup } from '../../../redux/groupSlice';
import { todayIST, toDateInput, expenseDateRange, checkExpenseDate, formatMoney } from '../../../helpers/formatters';
import { parseRupeesToPaise, AMOUNT_ERROR } from '../../../helpers/money';
import { summarizeContacts, normalizePhone, looksLikeEmail, formatPhone } from '../../../helpers/lendBorrow';
import Button from '../../Common/Primitives/Button';
import Input from '../../Common/Primitives/Input';
import Modal from '../../Common/Modal/Modal';
import {
  FaTimes,
  FaHandHoldingUsd,
  FaCalendarAlt,
  FaUser,
  FaArrowUp,
  FaArrowDown,
  FaCheck,
  FaLock,
  FaTrashAlt,
  FaPhoneAlt,
  FaUserCheck,
  FaUsers,
  FaExchangeAlt,
} from 'react-icons/fa';

// Add or edit a Lend & Borrow record (#5).
//  - A person with a Hisabify account (a group-mate, or found by exact phone
//    or email) makes the record shared: they see it from their side.
//  - Anyone else is a private record with a name and an optional phone.
//  - recordToEdit is a record as GET /lend-borrow returns it (my side).
//  - initialContact: { name, userId, phone } to pre-fill a new record.
const LOOKUP_IDLE = { status: 'idle' };

export const AddLendBorrowModal = ({
  isOpen,
  onClose,
  initialType = 'lent',
  initialContact = null,
  recordToEdit = null,
  onDelete = null,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const amountInputRef = useRef(null);
  const dropdownRef = useRef(null);

  const { user } = useSelector((state) => state.auth);
  const records = useSelector((state) => state.lendBorrow.records);
  const { groups = [] } = useSelector((state) => state.group);

  const [type, setType] = useState(initialType);
  const [personName, setPersonName] = useState('');
  const [contactField, setContactField] = useState(''); // phone or email
  // On edit, a saved phone is looked up only after the user changes it, so
  // editing a note never shares an old private record by surprise.
  const [contactTouched, setContactTouched] = useState(false);
  const [account, setAccount] = useState(null); // { userId, name } when shared
  const [lookup, setLookup] = useState(LOOKUP_IDLE);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIST());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const isEditMode = Boolean(recordToEdit);
  const isShared = !!recordToEdit?.shared;
  const linked = recordToEdit?.linked || null;
  const readOnly = !!linked;
  // The person can change only on a private (or old) record.
  const personLocked = isEditMode && isShared;

  useEffect(() => {
    if (!isOpen) return;
    if (recordToEdit) {
      const cp = recordToEdit.counterparty || {};
      setType(recordToEdit.direction || 'lent');
      setPersonName(cp.name || '');
      setContactField(cp.phone ? formatPhone(cp.phone) : '');
      setAccount(cp.userId ? { userId: cp.userId, name: cp.name } : null);
      setAmount(String(recordToEdit.amount ?? ''));
      setNote(recordToEdit.note || '');
      setDate(toDateInput(recordToEdit.date));
    } else {
      setType(initialType || 'lent');
      setPersonName(initialContact?.name || '');
      setContactField(initialContact?.phone ? formatPhone(initialContact.phone) : '');
      setAccount(initialContact?.userId ? { userId: initialContact.userId, name: initialContact.name } : null);
      setAmount('');
      setNote('');
      setDate(todayIST());
      setTimeout(() => amountInputRef.current?.focus(), 100);
    }
    setLookup(LOOKUP_IDLE);
    setContactTouched(false);
    setErrors({});
    setShowSuggestions(false);
  }, [isOpen, initialType, initialContact, recordToEdit]);

  // Group-mates are suggested as shared contacts: load the group list if
  // this page was opened directly (it is otherwise loaded by the dashboard).
  // Loaded once: a user with no groups isn't refetched on every opening.
  const groupsStatus = useSelector((state) => state.group.groupsStatus);
  useEffect(() => {
    if (isOpen && groupsStatus === 'idle') dispatch(getAllGroup());
  }, [isOpen, groupsStatus, dispatch]);

  // Close the suggestion list on an outside click.
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Exact lookup of a typed phone or email (after a short pause).
  const contactText = contactField.trim();
  const lookupQuery = useMemo(() => {
    if (personLocked || readOnly || !contactText) return null;
    if (isEditMode && !contactTouched) return null;
    if (looksLikeEmail(contactText)) return { email: contactText.toLowerCase() };
    const phone = normalizePhone(contactText);
    return phone ? { phone } : null;
  }, [contactText, personLocked, readOnly, isEditMode, contactTouched]);
  const lookupKey = lookupQuery ? JSON.stringify(lookupQuery) : '';

  useEffect(() => {
    // An account found by an earlier lookup no longer matches what is typed.
    const dropLookedUp = () => setAccount((a) => (a?.viaLookup ? null : a));
    if (!isOpen || !lookupKey) {
      setLookup(LOOKUP_IDLE);
      dropLookedUp();
      return undefined;
    }
    let cancelled = false;
    setLookup({ status: 'checking' });
    const timer = setTimeout(async () => {
      try {
        const res = await findPerson(JSON.parse(lookupKey));
        if (cancelled) return;
        if (res.found) {
          setLookup({ status: 'found', userId: res.userId, name: res.name });
          setAccount({ userId: res.userId, name: res.name, viaLookup: true });
          setPersonName((n) => (n.trim() ? n : res.name));
        } else {
          setLookup({ status: res.self ? 'self' : 'none' });
          dropLookedUp();
        }
      } catch {
        if (!cancelled) {
          setLookup({ status: 'error' });
          dropLookedUp();
        }
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [lookupKey, isOpen]);

  // Suggestions: group-mates (shared), my existing contacts, group guests.
  const suggestions = useMemo(() => {
    const out = [];
    const seen = new Set();
    const push = (s) => {
      const k = s.userId ? `u:${s.userId}` : `n:${s.name.trim().toLowerCase()}`;
      if (!s.name?.trim() || seen.has(k)) return;
      seen.add(k);
      out.push(s);
    };
    for (const c of summarizeContacts(records).list) {
      push({ name: c.name, userId: c.userId, phone: c.phone, hasAccount: c.hasAccount, from: 'contact' });
    }
    for (const g of groups || []) {
      for (const m of g.members || []) {
        if (!m?._id || String(m._id) === String(user?._id)) continue;
        push({
          name: `${m.firstName || ''} ${m.lastName || ''}`.trim(),
          userId: String(m._id),
          hasAccount: true,
          from: 'group',
        });
      }
      for (const d of g.dummyMembers || []) push({ name: d.name, userId: null, hasAccount: false, from: 'guest' });
    }
    return out;
  }, [records, groups, user?._id]);

  const filteredSuggestions = useMemo(() => {
    const q = personName.trim().toLowerCase();
    const list = q ? suggestions.filter((s) => s.name.toLowerCase().includes(q)) : suggestions;
    return list.slice(0, 30);
  }, [suggestions, personName]);

  if (!isOpen) return null;

  const originalDate = isEditMode ? toDateInput(recordToEdit?.date) : null;
  const dateRange = expenseDateRange(originalDate);

  const pickSuggestion = (s) => {
    setPersonName(s.name);
    if (s.userId) {
      setAccount({ userId: s.userId, name: s.name });
      setContactField('');
    } else {
      setAccount(null);
      setContactField(s.phone ? formatPhone(s.phone) : '');
    }
    setContactTouched(true);
    setShowSuggestions(false);
  };

  const onNameChange = (value) => {
    setPersonName(value);
    setShowSuggestions(true);
    // Typing a different name unlinks an account picked from the suggestions
    // (one found by phone/email stays linked while that field matches).
    if (
      account &&
      !account.viaLookup &&
      !personLocked &&
      value.trim().toLowerCase() !== String(account.name || '').toLowerCase()
    ) {
      setAccount(null);
    }
  };

  const validate = () => {
    const errs = {};
    if (!isEditMode && !parseRupeesToPaise(amount)) errs.amount = AMOUNT_ERROR;
    const dateProblem = checkExpenseDate(date, { unchangedFrom: originalDate });
    if (dateProblem) errs.date = dateProblem;
    if (!personLocked && !account && !personName.trim()) errs.personName = 'Person name is required';
    if (!personLocked && contactText && !looksLikeEmail(contactText) && !normalizePhone(contactText)) {
      errs.contact = 'Enter a valid phone number (10 digits) or an email';
    }
    if (note.trim().length > 200) errs.note = 'Note can be at most 200 characters';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // The phone to keep with the record: only a number the user typed.
  const typedPhone = () => (contactText && !looksLikeEmail(contactText) ? normalizePhone(contactText) : null);

  const counterpartyPayload = () => {
    if (account?.userId) {
      const phone = typedPhone();
      return phone ? { userId: account.userId, phone } : { userId: account.userId };
    }
    return { name: personName.trim(), phone: typedPhone() || '' };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (readOnly) return;
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      if (isEditMode) {
        const data = { direction: type, note: note.trim() };
        if (date !== originalDate) data.date = date;
        if (!personLocked) data.counterparty = counterpartyPayload();
        await dispatch(editLendBorrow({ id: recordToEdit.id, data })).unwrap();
      } else {
        await dispatch(
          addLendBorrow({
            direction: type,
            counterparty: counterpartyPayload(),
            amount: parseRupeesToPaise(amount) / 100,
            date,
            note: note.trim(),
          }),
        ).unwrap();
      }
      setIsSubmitting(false);
      onClose();
    } catch (err) {
      setIsSubmitting(false);
      setErrors({
        submit: (typeof err === 'string' ? err : err?.message) || 'Failed to save record. Please try again.',
      });
    }
  };

  const shareNote = (() => {
    if (personLocked) return `Shared with ${recordToEdit.counterparty?.name} on Hisabify. The person can't be changed.`;
    if (account?.userId) return `${account.name} is on Hisabify · this record will be shared with them`;
    return '';
  })();

  const lookupLine = (() => {
    if (lookup.status === 'checking') return 'Checking for a Hisabify account…';
    if (lookup.status === 'self') return "That's your own phone number or email.";
    if (lookup.status === 'error') return "Couldn't check for an account right now · the record will be private.";
    if (lookup.status === 'none') return 'No Hisabify account found · this record stays private to you.';
    return '';
  })();

  const title = readOnly
    ? 'Lend / Borrow record'
    : isEditMode
      ? 'Edit Lend / Borrow Record'
      : 'Record Lend / Borrow Amount';

  return (
    <Modal
      open
      onClose={onClose}
      panel={false}
      labelledBy="lend-borrow-title"
      closeOnBackdrop={false}
      backdropClassName="items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-[var(--surface-1)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl shadow-[var(--shadow-floating)] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]/50">
          <div className="flex items-center gap-2">
            <FaHandHoldingUsd className="text-[var(--brand)] w-5 h-5" />
            <h2 id="lend-borrow-title" className="text-lg font-bold text-[var(--text-primary)]">
              {title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] transition-colors"
            aria-label="Close modal"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {readOnly ? (
          /* Created by "Move to Lend & Borrow" on a group settlement */
          <div className="p-5 space-y-4">
            <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-center space-y-1">
              <div
                className={`text-3xl font-extrabold tabular-nums ${recordToEdit.direction === 'lent' ? 'text-[var(--negative)]' : 'text-[var(--positive)]'}`}
              >
                {formatMoney(recordToEdit.amount)}
              </div>
              <p className="text-sm text-[var(--text-primary)] font-semibold">
                {recordToEdit.direction === 'lent'
                  ? `You lent ${recordToEdit.counterparty?.name}`
                  : `You borrowed from ${recordToEdit.counterparty?.name}`}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">{recordToEdit.note}</p>
            </div>
            <p className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
              <FaExchangeAlt className="w-3.5 h-3.5 mt-0.5 text-[var(--brand)] shrink-0" />
              <span>
                This came from a settlement in{' '}
                <strong className="text-[var(--text-primary)]">{linked.groupName}</strong>. To change or delete it, edit
                the settlement in that group.
              </span>
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={onClose} className="h-11">
                Close
              </Button>
              <Button
                variant="primary"
                fullWidth
                className="h-11"
                onClick={() => {
                  onClose();
                  navigate(`/group-expense/${linked.groupId}`);
                }}
              >
                Open group
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
            {/* Gave / Got */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[var(--surface-2)] rounded-xl border border-[var(--border)]">
              <button
                type="button"
                onClick={() => setType('lent')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  type === 'lent'
                    ? 'bg-[var(--positive-bg)] text-[var(--positive)] border border-[var(--positive)]/30 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FaArrowDown className="w-3.5 h-3.5" />
                <span>I Lent Money (Gave)</span>
              </button>
              <button
                type="button"
                onClick={() => setType('borrowed')}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  type === 'borrowed'
                    ? 'bg-[var(--negative-bg)] text-[var(--negative)] border border-[var(--negative)]/30 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FaArrowUp className="w-3.5 h-3.5" />
                <span>I Borrowed (Took)</span>
              </button>
            </div>

            {/* Amount */}
            <div className="bg-[var(--surface-2)] p-4 rounded-xl border border-[var(--border)] text-center shadow-inner relative">
              <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1">
                Amount {isEditMode && '(Locked)'}
              </label>
              <div className="flex items-center justify-center gap-1">
                <span className="text-2xl font-bold text-[var(--brand)]">₹</span>
                <input
                  ref={amountInputRef}
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  disabled={isEditMode}
                  aria-label="Amount"
                  className={`w-44 text-3xl font-extrabold text-[var(--text-primary)] bg-transparent border-b-2 border-[var(--brand)] text-center focus:outline-none tabular-nums ${
                    isEditMode ? 'opacity-70 cursor-not-allowed border-dashed' : ''
                  }`}
                  required
                />
              </div>
              {isEditMode && (
                <p className="text-[11px] text-[var(--text-muted)] font-medium mt-1.5 flex items-center justify-center gap-1">
                  <FaLock className="w-3 h-3 text-[var(--brand)]" /> Amount cannot be changed after creation
                </p>
              )}
              {errors.amount && <p className="text-xs font-medium text-[var(--negative)] mt-1">{errors.amount}</p>}
            </div>

            {/* Person */}
            <div className="relative" ref={dropdownRef}>
              <Input
                label={type === 'lent' ? 'Lent to' : 'Borrowed from'}
                value={personLocked ? recordToEdit.counterparty?.name || '' : personName}
                onChange={(e) => onNameChange(e.target.value)}
                onFocus={() => !personLocked && setShowSuggestions(true)}
                placeholder={type === 'lent' ? 'e.g. Rahul, Priya' : 'e.g. Landlord, Uncle'}
                error={errors.personName}
                leftIcon={account?.userId ? FaUserCheck : FaUser}
                autoComplete="off"
                disabled={personLocked}
              />

              {showSuggestions && !personLocked && filteredSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 bg-[var(--surface-1)] border border-[var(--border)] rounded-xl shadow-xl max-h-56 overflow-y-auto py-1 animate-fadeIn">
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--border)]/50 bg-[var(--surface-2)]/50">
                    Suggested ({filteredSuggestions.length})
                  </div>
                  {filteredSuggestions.map((s) => (
                    <button
                      key={`${s.userId || 'n'}:${s.name}`}
                      type="button"
                      onClick={() => pickSuggestion(s)}
                      className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--brand-light)] hover:text-[var(--brand)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 truncate">
                        {s.userId ? (
                          <FaUserCheck className="w-3 h-3 text-[var(--positive)] shrink-0" />
                        ) : (
                          <FaUser className="w-3 h-3 text-[var(--brand)] shrink-0" />
                        )}
                        <span className="truncate">{s.name}</span>
                      </span>
                      <span className="text-[10px] font-semibold text-[var(--text-muted)] shrink-0 flex items-center gap-1">
                        {s.userId ? (
                          <>On Hisabify · shared</>
                        ) : s.from === 'guest' ? (
                          <>
                            <FaUsers className="w-2.5 h-2.5" /> Guest
                          </>
                        ) : s.phone ? (
                          formatPhone(s.phone)
                        ) : null}
                        {account?.userId && account.userId === s.userId && (
                          <FaCheck className="w-3 h-3 text-[var(--brand)]" />
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Phone or email: finds a Hisabify account; a phone is kept for WhatsApp reminders */}
            {!personLocked && (
              <div>
                <Input
                  label="Phone or email (optional)"
                  value={contactField}
                  onChange={(e) => {
                    setContactField(e.target.value);
                    setContactTouched(true);
                  }}
                  placeholder="e.g. 98765 43210 or name@mail.com"
                  leftIcon={FaPhoneAlt}
                  autoComplete="off"
                  error={errors.contact}
                />
                {lookupLine && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-1" data-testid="lookup-line">
                    {lookupLine}
                  </p>
                )}
              </div>
            )}

            {shareNote && (
              <p
                className="text-xs font-semibold text-[var(--positive)] bg-[var(--positive-bg)] border border-[var(--positive)]/30 rounded-lg px-3 py-2 flex items-center gap-2"
                data-testid="share-note"
              >
                <FaUserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{shareNote}</span>
              </p>
            )}

            {/* Date & note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                  <FaCalendarAlt className="text-[var(--text-secondary)]" /> Date
                </label>
                <input
                  type="date"
                  value={date}
                  min={dateRange.min}
                  max={dateRange.max}
                  onChange={(e) => setDate(e.target.value)}
                  className="tactile-input w-full h-11 px-3 text-sm font-medium"
                />
                {errors.date && <p className="text-xs font-medium text-[var(--negative)] mt-1">{errors.date}</p>}
              </div>
              <Input
                label="Note (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Lunch cash, Cab fare"
                error={errors.note}
              />
            </div>

            {errors.submit && <p className="text-xs text-[var(--negative)] font-medium text-center">{errors.submit}</p>}

            <div className="pt-2 flex items-center gap-2">
              {isEditMode && onDelete && recordToEdit.canDelete !== false && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    onClose();
                    onDelete(recordToEdit);
                  }}
                  className="h-11 px-4 text-xs font-bold shrink-0"
                >
                  <FaTrashAlt className="w-3.5 h-3.5 mr-1.5" />
                  Delete
                </Button>
              )}
              <Button type="submit" variant="primary" fullWidth isLoading={isSubmitting} className="h-11 font-bold">
                {isEditMode ? 'Update Record' : type === 'lent' ? 'Save Lending Record' : 'Save Borrowing Record'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default AddLendBorrowModal;
