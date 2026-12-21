import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { getExpenses, deleteExpense, checkExpenseStamp, selectExpenseList } from '../../../redux/expenseSlice';
import {
  formatMoney,
  formatSpentDate,
  toDateInput,
  formatAddedOnDate,
  isExpenseUpdated,
} from '../../../helpers/formatters';
import { categoryInfo, sameCategory, CATEGORY_OPTIONS } from '../../../helpers/categories';
import { isLegacyLendBorrow } from '../../../helpers/lendBorrow';
import Card from '../../Common/Primitives/Card';
import Button from '../../Common/Primitives/Button';
import Badge from '../../Common/Primitives/Badge';
import Input from '../../Common/Primitives/Input';
import EmptyState from '../../Common/Primitives/EmptyState';
import { AddExpenseModal, SettleUpModal } from '../../Common/Lazy/LazyModals';
import GroupBalancesPanel from '../../Common/Balances/GroupBalancesPanel';
import { fetchGroupBalances, toMonthKey } from '../../../redux/balanceSlice';
import { getAllGroup } from '../../../redux/groupSlice';
import usePolling from '../../../helpers/usePolling';
import { useSignal } from '../../../realtime/signals';
import { useConfirm } from '../../Common/Modal/useConfirm';
import Modal from '../../Common/Modal/Modal';
import {
  FaSearch,
  FaPlus,
  FaReceipt,
  FaTrashAlt,
  FaEdit,
  FaTimes,
  FaUser,
  FaCalendarAlt,
  FaImage,
  FaTag,
  FaFilter,
  FaExchangeAlt,
  FaArrowRight,
} from 'react-icons/fa';
import {
  memberKey,
  splitKey,
  isSettlement,
  getPayer,
  getPayerKey,
  getAddedBy,
  getSettlementTo,
  partyLabel,
  canModifyExpense,
} from '../../../helpers/expenseParties';
import { cldUrl, cldThumb } from '../../../helpers/cloudinaryUrl';
import ExpenseFilterDialog from './ExpenseFilterDialog';

const EMPTY_LIST = [];
const YEARS = [2024, 2025, 2026, 2027];
// Toolbar buttons (#15): 36 px high. The base .tactile-btn style (outside the
// Tailwind layers) sets min-height 44px and display, so overrides need "!".
const TOOL_BTN = 'h-9! min-h-9!';

export const ExpenseContainer = () => {
  const { groupId } = useParams();
  const dispatch = useDispatch();
  const confirm = useConfirm();

  const { user } = useSelector((state) => state.auth);
  const { groups = [], groupsStatus } = useSelector((state) => state.group);
  // A group page opened directly (link, reload) has no group list yet;
  // Settle up and the category filter need it (#11 leftover, fixed in #12).
  useEffect(() => {
    if (groupId && groupsStatus === 'idle') dispatch(getAllGroup());
  }, [dispatch, groupId, groupsStatus]);
  // Reset target for the Filters dialog: this month, everything (#15).
  const [defaultFilters] = useState(() => ({
    month: new Date().getMonth(),
    year: new Date().getFullYear(),
    category: 'all',
    member: 'all',
  }));
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  // Only the selected month is loaded (#9).
  const monthKey = toMonthKey(selectedMonth, selectedYear);
  const listEntry = useSelector((state) => selectExpenseList(state, groupId || null, monthKey));
  const expenses = listEntry.items || EMPTY_LIST;

  const group = groups.find((g) => String(g._id) === String(groupId));

  const [selectedExpenseId, setSelectedExpenseId] = useState(null);
  // Opened from a notification (#13): show that expense when it is in the list.
  const location = useLocation();
  const linkedExpenseId = location.state?.expenseId || null;
  useEffect(() => {
    if (linkedExpenseId) setSelectedExpenseId(linkedExpenseId);
  }, [linkedExpenseId, location.key]);
  const [expenseToEdit, setExpenseToEdit] = useState(null);
  const [settlementToEdit, setSettlementToEdit] = useState(null);
  const [isMobileDetailOpen, setIsMobileDetailOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isSettleOpen, setIsSettleOpen] = useState(false);
  // Pre-filled From/To when Settle is opened from a suggested payment.
  const [settleDefaults, setSettleDefaults] = useState(null);
  const [fullReceiptUrl, setFullReceiptUrl] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  // Phones only: whether the search box is open (always open from 640 px, and
  // on the personal page, which has no Settle up to share the row with).
  const [searchToggled, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const searchOpen = searchToggled || !groupId;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedMember, setSelectedMember] = useState('all');
  // Opening the page always reloads the shown month (quietly when it is
  // cached), and the group's balances.
  useEffect(() => {
    dispatch(getExpenses({ groupId: groupId || null, month: monthKey, isBackground: listEntry.status === 'loaded' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, groupId]);

  // The group's balances with the selected month's figures (#15): reloaded
  // when the page opens and when the month changes.
  useEffect(() => {
    if (groupId) dispatch(fetchGroupBalances({ groupId, month: monthKey, isBackground: true }));
  }, [dispatch, groupId, monthKey]);

  // Another month, or the shown month went stale (a change by me or, found by
  // the check below, by someone else): load it. A cached, fresh month is shown
  // as it is. A load already running is not repeated (thunk condition).
  const needsLoad = listEntry.status === 'idle' || listEntry.stale;
  useEffect(() => {
    if (!needsLoad) return;
    dispatch(getExpenses({ groupId: groupId || null, month: monthKey, isBackground: listEntry.items.length > 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, groupId, monthKey, needsLoad]);

  // Every 15 s while the tab is visible: ask only whether anything changed.
  // On a change the lists go stale (the effect above reloads the month) and
  // the group's balances are reloaded. My own changes refresh balances
  // through redux/balanceListeners.js.
  const listStatusRef = useRef(listEntry.status);
  listStatusRef.current = listEntry.status;
  // #13: while live updates are connected the check runs at once on a signal
  // for this group, and the timer only every 2 minutes as a safety net.
  const live = useSelector((state) => state.notification.live);
  const checkForChanges = async () => {
    // A month that failed to load is retried here.
    if (listStatusRef.current === 'failed') {
      dispatch(getExpenses({ groupId: groupId || null, month: monthKey, isBackground: true }));
    }
    const result = await dispatch(checkExpenseStamp({ groupId: groupId || null }));
    if (result.payload?.changed && groupId) {
      dispatch(fetchGroupBalances({ groupId, month: monthKey, isBackground: true }));
    }
  };
  usePolling(checkForChanges, live ? 2 * 60 * 1000 : 15000, { resetKey: groupId || 'personal' });
  useSignal((s) => {
    if ((s.t === 'group' && groupId && s.id === String(groupId)) || s.t === 'resync') checkForChanges();
  });

  // Always read the selected expense from the store so the detail pane shows
  // the latest version after an edit and disappears after a delete.
  const selectedExpense = useMemo(
    () =>
      selectedExpenseId
        ? expenses.find((e) => e && !e.isDeleted && String(e._id) === String(selectedExpenseId)) || null
        : null,
    [expenses, selectedExpenseId],
  );

  // Group member list options for filtering
  const memberOptions = useMemo(() => {
    if (!group) return [];
    const real = (group.members || []).map((m) => ({
      id: memberKey(m),
      name: `${m.firstName || ''} ${m.lastName || ''}`.trim() || m.email,
    }));
    const dummy = (group.dummyMembers || []).map((d) => ({
      id: memberKey({ _id: d._id, dummyId: d._id, isDummy: true }),
      name: `${d.name} (Guest)`,
    }));
    return [...real, ...dummy];
  }, [group]);

  // Filtered & sorted expenses: newest spent date first; within a day, the
  // most recently added first.
  const filteredExpenses = useMemo(() => {
    const list = expenses.filter((item) => {
      if (!item || item.isDeleted) return false;

      // Old Lend & Borrow rows are shown on the Lend & Borrow page, not here.
      if (!groupId && isLegacyLendBorrow(item)) return false;

      // Read the month from the YYYY-MM-DD text so no timezone can shift it.
      const ymd = toDateInput(item.date);
      const matchMonth = Number(ymd.slice(5, 7)) === Number(selectedMonth) + 1;
      const matchYear = Number(ymd.slice(0, 4)) === Number(selectedYear);

      const matchSearch =
        !searchQuery.trim() ||
        (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.category &&
          (item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
            categoryInfo(item.category).label.toLowerCase().includes(searchQuery.toLowerCase())));

      const matchCategory = selectedCategory === 'all' || sameCategory(item.category, selectedCategory);

      let matchMember = true;
      if (groupId && selectedMember !== 'all') {
        // selectedMember is a party key ('u:<id>' / 'd:<id>')
        const isPayer = getPayerKey(item) === selectedMember;
        const inSplits = item.splitInfo?.splits?.some((s) => splitKey(s) === selectedMember);
        const isReceiver = getSettlementTo(item)?.key === selectedMember;
        matchMember = isPayer || Boolean(inSplits) || isReceiver;
      }

      return matchMonth && matchYear && matchSearch && matchCategory && matchMember;
    });

    return list.sort((a, b) => {
      const dayA = toDateInput(a.date);
      const dayB = toDateInput(b.date);
      if (dayA !== dayB) return dayA < dayB ? 1 : -1;
      const createdA = new Date(a.createdAt || 0).getTime() || 0;
      const createdB = new Date(b.createdAt || 0).getTime() || 0;
      return createdB - createdA;
    });
  }, [expenses, groupId, selectedMonth, selectedYear, searchQuery, selectedCategory, selectedMember]);

  // The detail pane always shows an expense from the list on screen: when the
  // selected one is not in it (month, year, category, member or search
  // changed, or it was deleted), the top expense of the list is selected.
  useEffect(() => {
    const inList = selectedExpenseId && filteredExpenses.some((e) => String(e._id) === String(selectedExpenseId));
    if (inList) return;
    if (selectedExpenseId) setIsMobileDetailOpen(false);
    const first = filteredExpenses[0];
    setSelectedExpenseId(first ? first._id : null);
  }, [filteredExpenses, selectedExpenseId]);

  // Group by sticky dates (maintains descending order)
  const groupedByDate = useMemo(() => {
    const map = {};
    filteredExpenses.forEach((exp) => {
      const relDate = formatSpentDate(exp.date);
      if (!map[relDate]) map[relDate] = [];
      map[relDate].push(exp);
    });
    return map;
  }, [filteredExpenses]);

  // Settlements move balances but are not spending.
  const totalPeriodSpend = filteredExpenses.reduce(
    (acc, curr) => (isSettlement(curr) ? acc : acc + Number(curr.amount || 0)),
    0,
  );

  const handleDelete = async (expense) => {
    const settlement = isSettlement(expense);
    const isConfirmed = await confirm({
      title: settlement ? 'Delete Settlement' : 'Delete Expense',
      message: `Delete '${expense.description || (settlement ? 'this settlement' : 'this expense')}'? This action cannot be undone.`,
      confirmText: settlement ? 'Delete Settlement' : 'Delete Expense',
      cancelText: 'Cancel',
      variant: 'danger',
    });

    if (isConfirmed) {
      await dispatch(
        deleteExpense({
          expenseId: expense._id,
          isPersonal: expense.isPersonal,
          groupId: groupId || null,
        }),
      ).unwrap();
      // The list updates by itself (the slice removes the row and reloads the month).
      setSelectedExpenseId(null);
      setIsMobileDetailOpen(false);
    }
  };

  // The detail popup is for narrow screens only; widening the window closes it
  // (the side pane shows the expense there), so it can't hold the page's scroll lock.
  useEffect(() => {
    if (!isMobileDetailOpen) return undefined;
    const wide = window.matchMedia('(min-width: 1024px)');
    const onChange = () => wide.matches && setIsMobileDetailOpen(false);
    onChange();
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, [isMobileDetailOpen]);

  const handleExpenseClick = (item) => {
    setSelectedExpenseId(item._id);
    if (window.innerWidth < 1024) {
      setIsMobileDetailOpen(true);
    }
  };

  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  // Filters (#15): applied together from the dialog.
  const filterValue = {
    month: selectedMonth,
    year: selectedYear,
    category: selectedCategory,
    member: selectedMember,
  };
  const applyFilters = (f) => {
    setSelectedMonth(f.month);
    setSelectedYear(f.year);
    setSelectedCategory(f.category);
    setSelectedMember(groupId ? f.member : 'all');
  };
  const categoryOptions =
    group?.categories && group.categories.length > 0
      ? group.categories.map((c) => ({ value: c, label: c }))
      : CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label }));
  const activeFilterCount =
    (selectedMonth !== defaultFilters.month || selectedYear !== defaultFilters.year ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (groupId && selectedMember !== 'all' ? 1 : 0);
  const filterSummary = [
    `${months[selectedMonth]} ${selectedYear}`,
    selectedCategory !== 'all'
      ? categoryOptions.find((c) => c.value === selectedCategory)?.label || selectedCategory
      : null,
    groupId && selectedMember !== 'all'
      ? memberOptions.find((m) => m.id === selectedMember)?.name || 'Former member'
      : null,
    searchQuery.trim() ? `“${searchQuery.trim()}”` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const closeSearch = () => {
    setSearchQuery('');
    setSearchOpen(false);
  };

  // Reusable Expense Detail Content Component
  const DetailContent = ({ expense, onCloseMobile }) => {
    if (!expense) {
      return (
        <Card className="text-center py-10 text-[var(--text-secondary)]">
          Select an expense from the list to view details.
        </Card>
      );
    }

    const currentUserId = String(user?._id || '');
    const settlement = isSettlement(expense);
    const payer = getPayer(expense);
    const addedBy = getAddedBy(expense);
    const receiver = getSettlementTo(expense);
    // Only the person who added it or the person who paid may edit/delete.
    // The group owner may step in only when neither of them is still in the
    // group (approved rule; mirrors the server).
    const canModify = canModifyExpense(expense, group, currentUserId);
    const showAddedBy = groupId && addedBy && payer && addedBy.key !== payer.key;

    return (
      <Card className="space-y-4 shadow-[var(--shadow-3d)]">
        {/* Header with Title & Action Buttons */}
        <div className="flex items-start justify-between pb-3 border-b border-[var(--border)]">
          <div>
            {settlement ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-secondary)]">
                <FaExchangeAlt className="w-2.5 h-2.5" /> Settlement
                {expense.lendBorrowId && (
                  <span className="normal-case tracking-normal font-semibold text-[var(--brand)]">
                    · moved to Lend &amp; Borrow
                  </span>
                )}
              </span>
            ) : (
              <Badge variant="category" categoryName={expense.category} />
            )}
            <h3 className="text-lg font-bold text-[var(--text-primary)] mt-1.5 leading-snug">
              {expense.description || (settlement ? 'Settlement' : '')}
            </h3>
          </div>

          <div className="flex items-center gap-1">
            {canModify && (
              <>
                <button
                  onClick={() => {
                    if (settlement) {
                      setSettlementToEdit(expense);
                      setIsSettleOpen(true);
                    } else {
                      setExpenseToEdit(expense);
                      setIsAddExpenseOpen(true);
                    }
                  }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--brand)] hover:bg-[var(--brand-light)] transition-colors"
                  title={settlement ? 'Edit settlement (amount locked)' : 'Edit expense (price locked)'}
                  aria-label={settlement ? 'Edit settlement' : 'Edit expense'}
                >
                  <FaEdit className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(expense)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--negative)] hover:bg-[var(--negative-bg)] transition-colors"
                  title={settlement ? 'Delete settlement' : 'Delete expense'}
                  aria-label={settlement ? 'Delete settlement' : 'Delete expense'}
                >
                  <FaTrashAlt className="w-4 h-4" />
                </button>
              </>
            )}

            {onCloseMobile && (
              <button
                onClick={onCloseMobile}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] transition-colors"
                aria-label="Close detail modal"
              >
                <FaTimes className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!canModify && groupId && (
          <p className="text-[11px] text-[var(--text-muted)] -mt-2">Only the person who added or paid can edit</p>
        )}

        {/* Amount Banner */}
        <div className="p-4 bg-[var(--surface-2)] rounded-xl border border-[var(--border)] text-center">
          <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase">
            {settlement ? 'Amount settled' : 'Total amount'}
          </span>
          <div
            className={`text-3xl font-extrabold tabular-nums mt-1 ${
              settlement ? 'text-[var(--text-primary)]' : 'text-[var(--brand)]'
            }`}
          >
            {formatMoney(expense.amount, 'INR', 'en-IN', true)}
          </div>
          {settlement && (
            <div className="mt-3 flex items-center justify-center gap-2 text-sm">
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {partyLabel(payer, currentUserId)}
              </span>
              <FaArrowRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {partyLabel(receiver, currentUserId)}
              </span>
            </div>
          )}
        </div>

        {/* Details Breakdown */}
        <div className="space-y-3 text-sm">
          <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
            <span className="text-[var(--text-secondary)]">{settlement ? 'From' : 'Paid by'}</span>
            <span className="font-semibold text-[var(--text-primary)]">{partyLabel(payer, currentUserId)}</span>
          </div>

          {settlement && (
            <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
              <span className="text-[var(--text-secondary)]">To</span>
              <span className="font-semibold text-[var(--text-primary)]">{partyLabel(receiver, currentUserId)}</span>
            </div>
          )}

          {showAddedBy && (
            <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
              <span className="text-[var(--text-secondary)]">Added by</span>
              <span className="font-semibold text-[var(--text-primary)]">{partyLabel(addedBy, currentUserId)}</span>
            </div>
          )}

          <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
            <span className="text-[var(--text-secondary)]">{settlement ? 'Date' : 'Spent Date'}</span>
            <span className="font-semibold text-[var(--text-primary)]">{formatSpentDate(expense.date)}</span>
          </div>

          <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
            <span className="text-[var(--text-secondary)]">Added on</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {formatAddedOnDate(expense.createdAt || expense.date)}
            </span>
          </div>

          {isExpenseUpdated(expense) && (
            <div className="flex justify-between py-1 border-b border-[var(--border)]/50">
              <span className="text-[var(--text-secondary)]">Updated on</span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                {formatAddedOnDate(expense.updatedAt)}
              </span>
            </div>
          )}

          {/* Split Info Breakdown per person */}
          {!settlement && expense.splitInfo?.splits?.length > 0 && (
            <div className="pt-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
                Split breakdown
              </span>
              <div className="bg-[var(--surface-2)] p-3 rounded-lg space-y-1.5 text-xs">
                {expense.splitInfo.splits.map((s, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <span className="text-[var(--text-primary)] font-medium">
                      {s.user
                        ? s.user._id === user?._id
                          ? 'You'
                          : `${s.user.firstName} ${s.user.lastName || ''}`
                        : s.name || 'Guest'}
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatMoney(s.splittedAmount, 'INR', 'en-IN', true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Receipt Photo Preview if present */}
          {expense.receiptImage && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                  Receipt
                </span>
                <span className="text-[11px] text-[var(--brand)] font-medium">Click image to expand</span>
              </div>
              <div
                className="rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-2)] cursor-pointer group relative transition-all hover:border-[var(--brand)]"
                onClick={() => setFullReceiptUrl(expense.receiptImage)}
                title="Click to view full receipt"
              >
                <img
                  src={cldThumb(expense.receiptImage, 800)}
                  alt="Receipt Attachment"
                  className="w-full h-auto max-h-[550px] object-contain mx-auto block transition-transform group-hover:scale-[1.01]"
                />
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-semibold gap-1.5 backdrop-blur-[2px]">
                  <FaImage className="w-4 h-4" /> View Full Attachment
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Title */}
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
          {groupId ? group?.groupName || 'Group expenses' : 'Personal expenses'}
        </h2>
        <p className="text-xs md:text-sm text-[var(--text-secondary)]">
          {groupId ? 'Shared expenses & split details' : 'Track and manage your personal spending'}
        </p>
      </div>

      {/* One toolbar row (#15): Filters (month, category, member, Settle up), search, Add expense */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 w-full" data-testid="expense-toolbar">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setFiltersOpen(true)}
            icon={FaFilter}
            ariaLabel={`Filters${activeFilterCount ? ` (${activeFilterCount} on)` : ''}`}
            className={`${TOOL_BTN} relative shrink-0 w-9 px-0! sm:w-auto sm:px-3!`}
            data-testid="filters-button"
          >
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 sm:static min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand)] text-white text-[10px] font-bold leading-[18px] text-center">
                {activeFilterCount}
              </span>
            )}
          </Button>

          {/* Search: always open from 640 px; on phones an icon that opens it (#15). */}
          <div className={`${searchOpen ? 'flex' : 'hidden sm:flex'} relative flex-1 min-w-0`}>
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--text-secondary)] pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') closeSearch();
              }}
              placeholder="Search"
              aria-label="Search expenses"
              className="tactile-input w-full h-9 pl-9 pr-9 text-base sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              data-testid="search-input"
            />
            {(searchToggled || searchQuery) && (
              <button
                type="button"
                onClick={closeSearch}
                aria-label={searchQuery ? 'Clear search' : 'Close search'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
                data-testid="search-close"
              >
                <FaTimes className="w-3 h-3" />
              </button>
            )}
          </div>
          {!searchOpen && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSearchOpen(true);
                setTimeout(() => searchRef.current?.focus(), 0);
              }}
              ariaLabel="Search expenses"
              className={`${TOOL_BTN} sm:hidden! shrink-0 w-9 px-0!`}
              data-testid="search-button"
            >
              <FaSearch className="w-3.5 h-3.5" />
            </Button>
          )}

          {/* Settle up (groups): in the middle; hidden on phones while search is open. */}
          {groupId && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSettlementToEdit(null);
                setSettleDefaults(null);
                setIsSettleOpen(true);
              }}
              icon={FaExchangeAlt}
              className={`${TOOL_BTN} ${searchOpen ? 'hidden! sm:inline-flex!' : 'flex-1 sm:flex-none'} min-w-0 shrink-0 whitespace-nowrap px-3!`}
              data-testid="settle-button"
            >
              Settle up
            </Button>
          )}

          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setExpenseToEdit(null);
              setIsAddExpenseOpen(true);
            }}
            icon={FaPlus}
            ariaLabel="Add expense"
            className={`${TOOL_BTN} ${groupId ? '' : 'ml-auto'} shrink-0 whitespace-nowrap px-3!`}
          >
            <span className="hidden min-[360px]:inline">Add expense</span>
            <span className="min-[360px]:hidden">Add</span>
          </Button>
        </div>
        <p className="text-[11px] text-[var(--text-muted)] truncate" data-testid="filter-summary">
          {filterSummary}
        </p>
      </div>

      {groupId && (
        <GroupBalancesPanel
          groupId={groupId}
          monthKey={monthKey}
          monthLabel={`${months[selectedMonth]} ${selectedYear}`}
        />
      )}

      {/* Total Period Spend Card */}
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-8 border-l-4 border-l-[var(--brand)] shadow-[var(--shadow-3d)]">
        <div>
          <span className="text-xs sm:text-sm font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
            Total spent in this period
          </span>
          <span className="text-xs font-semibold text-[var(--brand)] mt-0.5 block">
            Duration: {months[selectedMonth]} {selectedYear}
          </span>
        </div>
        <span className="text-2xl md:text-3xl font-black text-[var(--text-primary)] tabular-nums">
          {formatMoney(totalPeriodSpend)}
        </span>
      </Card>

      {/* Main Content Split Pane */}
      {filteredExpenses.length === 0 ? (
        <EmptyState
          title="No expenses found"
          description="No transactions logged for the selected period or filters."
          actionLabel="Add expense"
          onAction={() => {
            setExpenseToEdit(null);
            setIsAddExpenseOpen(true);
          }}
          icon={FaReceipt}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Sticky Date Grouped List */}
          <div className="col-span-1 lg:col-span-7 space-y-4 max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
            {Object.entries(groupedByDate).map(([dateLabel, items]) => (
              <div key={dateLabel} className="space-y-2.5">
                {/* Sticky Date Header */}
                <div className="sticky top-0 z-10 bg-[var(--bg-page)]/95 backdrop-blur-sm py-1.5 font-semibold text-xs text-[var(--text-secondary)] border-b border-[var(--border)] uppercase tracking-wider flex items-center gap-2">
                  <FaCalendarAlt className="w-3.5 h-3.5 text-[var(--brand)]" />
                  <span>{dateLabel}</span>
                </div>

                <div className="space-y-2.5">
                  {items.map((item) => {
                    const isSelected = selectedExpense?._id === item._id;
                    const settlement = isSettlement(item);
                    const payerName = partyLabel(getPayer(item), user?._id);
                    const receiverName = settlement ? partyLabel(getSettlementTo(item), user?._id) : null;

                    const cat = categoryInfo(settlement ? 'settlement' : item.category);
                    const isCustom = !settlement && cat.custom;
                    const CatIcon = cat.icon;
                    const catColor = cat.color;

                    return (
                      <div
                        key={item._id}
                        onClick={() => handleExpenseClick(item)}
                        className={`
                          tactile-card p-3.5 sm:p-4 flex items-center justify-between gap-3.5 cursor-pointer transition-all duration-150 rounded-xl
                          ${isSelected ? 'border-2 border-[var(--brand)] shadow-md bg-[var(--surface-1)] ring-2 ring-[var(--brand)]/15' : 'hover:border-[var(--border-strong)] hover:translate-y-[-1px]'}
                          ${settlement && !isSelected ? 'opacity-80 border-dashed' : ''}
                        `}
                      >
                        {/* Redesigned Category Icon Badge Tile */}
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-inner"
                          style={{
                            backgroundColor: `${catColor}20`,
                            color: catColor,
                            border: `1px solid ${catColor}40`,
                          }}
                        >
                          <CatIcon className="w-5 h-5" />
                        </div>

                        {/* Title & Metadata Details */}
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4
                            className={`font-bold text-sm truncate leading-tight ${
                              settlement ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {settlement ? (
                              <span className="inline-flex items-center gap-1.5 max-w-full">
                                <span className="truncate">{payerName}</span>
                                <FaArrowRight className="w-2.5 h-2.5 shrink-0 text-[var(--text-muted)]" />
                                <span className="truncate">{receiverName}</span>
                              </span>
                            ) : (
                              item.description
                            )}
                          </h4>
                          <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--text-secondary)]">
                            {settlement ? (
                              <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md border border-[var(--border)] text-[10px] flex items-center gap-1">
                                <FaExchangeAlt className="w-2.5 h-2.5" />
                                Settlement{item.lendBorrowId ? ' → Lend & Borrow' : ''}
                              </span>
                            ) : isCustom ? (
                              <span className="capitalize font-bold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-md border border-teal-300 dark:border-teal-700 text-[11px] flex items-center gap-1 shadow-xs">
                                <FaTag className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                                {item.category}
                                <span className="text-[9px] font-black uppercase tracking-wider bg-teal-600 text-white px-1 rounded ml-0.5">
                                  Custom
                                </span>
                              </span>
                            ) : (
                              <span className="font-semibold text-[var(--text-primary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md border border-[var(--border)] text-[11px]">
                                {cat.display}
                              </span>
                            )}
                            {settlement ? (
                              item.description && (
                                <>
                                  <span>•</span>
                                  <span className="truncate max-w-[12rem]">{item.description}</span>
                                </>
                              )
                            ) : (
                              <>
                                <span>•</span>
                                <span>
                                  Paid by{' '}
                                  <strong className="text-[var(--text-primary)] font-semibold">{payerName}</strong>
                                </span>
                              </>
                            )}
                            {item.createdAt && (
                              <>
                                <span>•</span>
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  Added:{' '}
                                  <span className="font-medium text-[var(--text-secondary)]">
                                    {formatAddedOnDate(item.createdAt)}
                                  </span>
                                </span>
                              </>
                            )}
                            {isExpenseUpdated(item) && (
                              <>
                                <span>•</span>
                                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                  Updated: {formatAddedOnDate(item.updatedAt)}
                                </span>
                              </>
                            )}
                            {item.receiptImage && (
                              <span className="text-emerald-500 flex items-center gap-1 text-[11px] font-medium ml-1">
                                <FaImage className="w-3 h-3" /> Receipt
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right-aligned Tabular Monetary Figure */}
                        <div className="text-right shrink-0">
                          <span
                            className={`font-extrabold text-base sm:text-lg tabular-nums block ${
                              settlement ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatMoney(item.amount)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Right Pane Desktop Only: Sticky Detail Card (5 Cols) */}
          <div className="hidden lg:block lg:col-span-5 sticky top-2 self-start">
            <DetailContent expense={selectedExpense} />
          </div>
        </div>
      )}

      {/* Mobile Detail Popup Modal */}
      {isMobileDetailOpen && selectedExpense && (
        <Modal
          open
          onClose={() => setIsMobileDetailOpen(false)}
          panel={false}
          ariaLabel="Expense details"
          backdropClassName="lg:hidden items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            className="w-full max-w-lg max-h-[88vh] my-auto overflow-y-auto rounded-2xl shadow-[var(--shadow-floating)] bg-[var(--surface-1)]"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <DetailContent expense={selectedExpense} onCloseMobile={() => setIsMobileDetailOpen(false)} />
          </div>
        </Modal>
      )}

      {/* Global Add / Edit Expense Modal */}
      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={() => {
          setIsAddExpenseOpen(false);
          setExpenseToEdit(null);
        }}
        defaultGroupId={groupId}
        expenseToEdit={expenseToEdit}
      />

      {/* Filters dialog (#15) */}
      {filtersOpen && (
        <ExpenseFilterDialog
          open
          onClose={() => setFiltersOpen(false)}
          value={filterValue}
          defaults={defaultFilters}
          onApply={applyFilters}
          months={months}
          years={YEARS}
          categoryOptions={categoryOptions}
          memberOptions={groupId ? memberOptions : null}
        />
      )}

      {/* Settle Up Modal */}
      {isSettleOpen && (
        <SettleUpModal
          isOpen={isSettleOpen}
          onClose={() => {
            setIsSettleOpen(false);
            setSettlementToEdit(null);
            setSettleDefaults(null);
          }}
          groupId={groupId}
          defaultFromKey={settleDefaults?.fromKey}
          defaultToKey={settleDefaults?.toKey}
          expenseToEdit={settlementToEdit || undefined}
        />
      )}

      {/* Full-Screen Receipt Preview Modal */}
      {fullReceiptUrl && (
        <Modal
          open
          onClose={() => setFullReceiptUrl(null)}
          panel={false}
          ariaLabel="Receipt image"
          zIndex={60}
          backdropClassName="items-center justify-center p-4 bg-black/80"
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full flex flex-col items-center justify-center pointer-events-none">
            <button
              onClick={() => setFullReceiptUrl(null)}
              className="pointer-events-auto absolute -top-12 right-0 text-white bg-white/20 hover:bg-white/40 p-2 rounded-full backdrop-blur-sm transition-colors"
              aria-label="Close image preview"
            >
              <FaTimes className="w-5 h-5" />
            </button>
            <img
              src={cldUrl(fullReceiptUrl)}
              alt="Full Receipt Attachment"
              className="pointer-events-auto max-w-full max-h-[85vh] w-auto h-auto object-contain rounded-2xl shadow-2xl border border-white/20"
            />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default ExpenseContainer;
