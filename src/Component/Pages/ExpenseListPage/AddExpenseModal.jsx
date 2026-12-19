import React, { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addExpense, editExpense } from '../../../redux/expenseSlice';
import {
  formatMoney,
  todayIST,
  toDateInput,
  expenseDateRange,
  checkExpenseDate,
} from '../../../helpers/formatters';
import { parseRupeesToPaise, splitEqually, AMOUNT_ERROR } from '../../../helpers/money';
import {
  userKey,
  memberKey,
  partyPayloadFromKey,
  isSettlement,
  getPayer,
  getPayerKey,
} from '../../../helpers/expenseParties';
import { uploadImage } from '../../../api/upload';
import { cldThumb } from '../../../helpers/cloudinaryUrl';
import Button from '../../Common/Primitives/Button';
import Input from '../../Common/Primitives/Input';
import Modal from '../../Common/Modal/Modal';
import { CATEGORY_OPTIONS } from '../../../helpers/categories';
import { FaTimes, FaCamera, FaUsers, FaTag, FaCalendarAlt, FaUser, FaLock } from 'react-icons/fa';

// Personal expenses store the built-in category id (#11: one shared list).
const CATEGORIES = CATEGORY_OPTIONS.map((c) => ({ id: c.value, label: c.label }));

export const AddExpenseModal = ({ isOpen, onClose, defaultGroupId = null, expenseToEdit = null }) => {
  const dispatch = useDispatch();
  const amountInputRef = useRef(null);

  const { groups = [] } = useSelector((state) => state.group);
  const { user } = useSelector((state) => state.auth);

  // Starting category: for a personal expense the account's default (#12
  // Settings), otherwise the last one used on this device.
  const preferredCategory = user?.settings?.defaultCategory || null;
  const startCategory = React.useCallback(
    () => (!defaultGroupId && preferredCategory) || localStorage.getItem('last_category') || 'foodDining',
    [defaultGroupId, preferredCategory]
  );

  // Form State
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(startCategory);
  const [selectedGroup, setSelectedGroup] = useState(defaultGroupId || '');
  // Payer is stored as a party key ('u:<userId>' | 'd:<dummyId>') so users and guests never collide.
  const [paidBy, setPaidBy] = useState(userKey(user?._id) || '');
  const [date, setDate] = useState(todayIST());
  const [receiptImage, setReceiptImage] = useState('');
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Receipt upload (#7): starts when the photo is picked; Save waits for it.
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState('');
  const [receiptError, setReceiptError] = useState('');
  const uploadRef = useRef(null);

  const isEditMode = Boolean(expenseToEdit);
  // Settlements are edited in SettleUpModal, never here.
  const isEditingSettlement = Boolean(isOpen && expenseToEdit && isSettlement(expenseToEdit));

  useEffect(() => {
    if (isEditingSettlement) onClose?.();
  }, [isEditingSettlement, onClose]);

  // Auto-fill form when editing or reset when opening new
  useEffect(() => {
    if (isOpen) {
      if (expenseToEdit) {
        setAmount(expenseToEdit.amount || '');
        setDescription(expenseToEdit.description || '');
        setCategory(expenseToEdit.category || 'other');
        setSelectedGroup(expenseToEdit.groupId || defaultGroupId || '');
        setPaidBy(getPayerKey(expenseToEdit) || userKey(user?._id) || '');
        setDate(toDateInput(expenseToEdit.date));
        setReceiptImage(expenseToEdit.receiptImage || '');
      } else {
        setAmount('');
        setDescription('');
        setCategory(startCategory());
        setSelectedGroup(defaultGroupId || '');
        if (user?._id) setPaidBy(userKey(user._id));
        setDate(todayIST());
        setReceiptImage('');
        setTimeout(() => {
          if (amountInputRef.current) {
            amountInputRef.current.focus();
          }
        }, 100);
      }
      setErrors({});
      setReceiptError('');
    }
  }, [isOpen, expenseToEdit, defaultGroupId, user, startCategory]);

  // Closing the modal cancels an upload in progress and frees the preview.
  const cancelReceiptUpload = () => {
    uploadRef.current?.abort();
    uploadRef.current = null;
    setReceiptUploading(false);
    setReceiptPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  };

  useEffect(() => {
    if (!isOpen) cancelReceiptUpload();
    return () => uploadRef.current?.abort();
  }, [isOpen]);

  const currentGroupObj = groups.find((g) => String(g._id) === String(selectedGroup));

  const activeCategories = React.useMemo(() => {
    if (currentGroupObj?.categories && currentGroupObj.categories.length > 0) {
      return currentGroupObj.categories.map((c) => ({ id: c, label: c }));
    }
    return CATEGORIES;
  }, [currentGroupObj]);

  if (!isOpen || isEditingSettlement) return null;

  // Determine split participants
  const members = currentGroupObj
    ? [
        ...(currentGroupObj.members || []),
        ...(currentGroupObj.dummyMembers || []).map((d) => ({
          _id: d._id,
          dummyId: d._id,
          firstName: d.name,
          lastName: '(Guest)',
          isDummy: true,
        })),
      ]
    : [];

  // Locked on edit: older records may hold amounts the new rule would reject.
  const amountPaise = isEditMode ? null : parseRupeesToPaise(amount);
  const numericAmount = isEditMode ? Number(expenseToEdit?.amount) || 0 : (amountPaise || 0) / 100;
  const originalDate = isEditMode ? toDateInput(expenseToEdit?.date) : null;
  const dateRange = expenseDateRange(originalDate);

  // Live split preview, computed exactly like the server saves it: equal
  // shares in whole paise, the leftover paise to the payer first, then to the
  // others in list order.
  const calculateEqualSplits = () => {
    if (isEditMode || !amountPaise || members.length === 0) return [];
    const payerIndex = members.findIndex((m) => memberKey(m) === paidBy);
    const order = members.map((_, i) => i);
    if (payerIndex > 0) {
      order.splice(payerIndex, 1);
      order.unshift(payerIndex);
    }
    const parts = splitEqually(amountPaise, members.length);
    const shares = new Array(members.length);
    order.forEach((idx, k) => {
      shares[idx] = parts[k] / 100;
    });
    return members.map((m, i) => ({ member: m, share: shares[i] }));
  };

  // Payer options: real members and guests. In edit mode, keep a payer who has
  // since left the group selectable so the form doesn't silently change it.
  const payerOptions = members.map((m) => {
    const isYou = !m.isDummy && String(m._id) === String(user?._id);
    const name = m.isDummy ? `${m.firstName} (Guest)` : `${m.firstName || ''} ${m.lastName || ''}`.trim();
    return { key: memberKey(m), label: isYou ? `${name} (You)` : name };
  });
  if (isEditMode && paidBy && !payerOptions.some((o) => o.key === paidBy)) {
    const p = getPayer(expenseToEdit);
    if (p?.key === paidBy) {
      payerOptions.push({
        key: p.key,
        label: `${p.name}${p.isGuest ? ' (Guest)' : ''}${p.isFormer ? ' (Former)' : ''}`,
      });
    }
  }

  const calculatedSplits = calculateEqualSplits();

  const validate = () => {
    const errs = {};
    if (!isEditMode && !amountPaise) {
      errs.amount = AMOUNT_ERROR;
    }
    const dateProblem = checkExpenseDate(date, { unchangedFrom: originalDate });
    if (dateProblem) errs.date = dateProblem;
    if (!description.trim()) {
      errs.description = 'Description is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (receiptUploading) return;
    if (!validate()) return;

    setIsSubmitting(true);

    // Save last used category for speed
    localStorage.setItem('last_category', category);

    const payload = {
      amount: numericAmount,
      description: description.trim(),
      category,
      date,
      receiptImage,
      groupId: selectedGroup || null,
    };

    if (!selectedGroup) {
      // Personal expense: unchanged legacy fields.
      payload.createdBy = user?._id;
      payload.createdFor = user?._id;
    } else {
      const splitwith = members.map((m) =>
        m.isDummy ? { dummyId: m.dummyId, name: m.firstName } : { userId: m._id }
      );
      const payerKey = paidBy || userKey(user?._id);

      if (!isEditMode) {
        payload.paidBy = partyPayloadFromKey(payerKey);
        payload.splitwith = splitwith;
      } else {
        // Only send what changed: an unchanged payer who has left the group is
        // rejected by the server, and the split is rebuilt only when sent.
        if (payerKey !== getPayerKey(expenseToEdit)) {
          payload.paidBy = partyPayloadFromKey(payerKey);
        }
        // The split is never re-sent on edit: there is no way to choose who
        // shares yet (enhancement #4), and re-sending current members would
        // silently re-split old expenses when group membership has changed.
      }
    }

    try {
      if (isEditMode) {
        await dispatch(
          editExpense({
            expenseId: expenseToEdit._id,
            data: payload,
            isPersonal: !selectedGroup,
            groupId: selectedGroup || null,
          })
        ).unwrap();
      } else {
        await dispatch(addExpense({ groupId: selectedGroup || null, data: payload })).unwrap();
      }
      // The lists update by themselves: the slice puts the row in its month
      // and the page on screen reloads that month (#9).
      setIsSubmitting(false);
      setErrors({});
      onClose();
    } catch (err) {
      setIsSubmitting(false);
      setErrors({ submit: err?.message || 'Could not save expense. Please retry.' });
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // picking the same file again still fires onChange
    if (!file) return;

    cancelReceiptUpload();
    const controller = new AbortController();
    uploadRef.current = controller;
    setReceiptError('');
    setReceiptUploading(true);
    setReceiptPreview(URL.createObjectURL(file));

    try {
      const url = await uploadImage(file, 'receipt', { signal: controller.signal });
      if (uploadRef.current !== controller) return;
      setReceiptImage(url);
    } catch (err) {
      if (uploadRef.current !== controller || err?.code === 'ABORTED') return;
      setReceiptError(err?.message || 'Upload failed, please try again');
      setReceiptPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    } finally {
      if (uploadRef.current === controller) {
        uploadRef.current = null;
        setReceiptUploading(false);
      }
    }
  };

  const removeReceipt = () => {
    cancelReceiptUpload();
    setReceiptError('');
    setReceiptImage('');
  };

  const receiptThumb = receiptPreview || (receiptImage ? cldThumb(receiptImage, 80) : '');

  return (
    <Modal
      open
      onClose={onClose}
      panel={false}
      labelledBy="add-expense-title"
      closeOnBackdrop={false}
      backdropClassName="items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-[var(--surface-1)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl shadow-[var(--shadow-floating)] overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-2)]/50">
          <h2 id="add-expense-title" className="text-lg font-semibold text-[var(--text-primary)]">
            {isEditMode ? 'Edit expense' : defaultGroupId ? 'Add group expense' : 'Add expense'}
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] transition-colors"
            aria-label="Close modal"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Main Amount Input */}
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
            {errors.amount && (
              <p className="text-xs font-medium text-[var(--negative)] mt-1">{errors.amount}</p>
            )}
          </div>

          {/* Description */}
          <Input
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Dinner at Sagar Ratna"
            error={errors.description}
            required
          />

          {/* Group, Paid by, and Category selects */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                <FaUsers className="text-[var(--text-secondary)]" /> Group
              </label>
              <select
                value={selectedGroup}
                onChange={(e) => {
                  setSelectedGroup(e.target.value);
                  // Guests differ per group; fall back to the current user as payer.
                  setPaidBy(userKey(user?._id) || '');
                }}
                disabled={Boolean(defaultGroupId)}
                className="tactile-input w-full h-11 px-3 text-xs sm:text-sm font-medium"
              >
                <option value="">Personal expense</option>
                {groups.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.groupName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                <FaUser className="text-[var(--text-secondary)]" /> Paid by
              </label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="tactile-input w-full h-11 px-3 text-xs sm:text-sm font-medium"
              >
                {payerOptions.length > 0 ? (
                  payerOptions.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))
                ) : (
                  <option value={userKey(user?._id) || ''}>You ({user?.firstName || 'User'})</option>
                )}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                <FaTag className="text-[var(--text-secondary)]" /> Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="tactile-input w-full h-11 px-3 text-xs sm:text-sm font-medium"
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Split Breakdown Preview */}
          {selectedGroup && calculatedSplits.length > 0 && (
            <div className="p-3.5 bg-[var(--surface-2)] rounded-xl border border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Split equally ({calculatedSplits.length} members)</span>
                <span className="text-[var(--brand)] font-bold">Live share</span>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                {calculatedSplits.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs py-0.5">
                    <span className="text-[var(--text-primary)] font-medium">
                      {item.member.firstName} {item.member.lastName || ''}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatMoney(item.share, 'INR', 'en-IN', true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Date & Receipt */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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
              {errors.date && (
                <p className="text-xs font-medium text-[var(--negative)] mt-1">{errors.date}</p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                <FaCamera className="text-[var(--text-secondary)]" /> Receipt photo
              </label>
              <label
                className={`tactile-input w-full h-11 px-3 text-xs flex items-center justify-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] ${receiptUploading ? 'cursor-wait' : 'cursor-pointer'}`}
              >
                {receiptThumb && (
                  <img src={receiptThumb} alt="" className="w-7 h-7 rounded object-cover shrink-0" />
                )}
                <span>
                  {receiptUploading ? 'Uploading…' : receiptImage ? 'Receipt attached ✓' : 'Upload receipt'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={receiptUploading}
                  className="hidden"
                />
              </label>
              {(receiptImage || receiptUploading) && (
                <button
                  type="button"
                  onClick={removeReceipt}
                  className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--negative)] mt-1"
                >
                  {receiptUploading ? 'Cancel upload' : 'Remove receipt'}
                </button>
              )}
              {receiptError && (
                <p className="text-xs font-medium text-[var(--negative)] mt-1">{receiptError}</p>
              )}
            </div>
          </div>

          {errors.submit && (
            <p className="text-xs text-[var(--negative)] font-medium text-center">{errors.submit}</p>
          )}

          {/* Action Button */}
          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isSubmitting}
              disabled={receiptUploading}
            >
              {receiptUploading ? 'Uploading receipt…' : 'Save expense'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default AddExpenseModal;

