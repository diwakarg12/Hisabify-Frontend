import React, { useEffect, useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { getAllGroup } from '../../../redux/groupSlice';
import { getExpenses, selectExpenseList } from '../../../redux/expenseSlice';
import { formatMoney } from '../../../helpers/formatters';
import { categoryInfo } from '../../../helpers/categories';
import { calculatePersonalMonthSpend } from '../../../helpers/balanceCalculator';
import { isLegacyLendBorrow, summarizeContacts } from '../../../helpers/lendBorrow';
import { fetchLendBorrow } from '../../../redux/lendBorrowSlice';
import { useSignal } from '../../../realtime/signals';
import { userKey } from '../../../helpers/expenseParties';
import { fetchBalanceSummary, toMonthKey } from '../../../redux/balanceSlice';
import GroupCard from '../../Common/Balances/GroupCard';
import Card from '../../Common/Primitives/Card';
import Button from '../../Common/Primitives/Button';
import Avatar from '../../Common/Primitives/Avatar';
import ExpenseFilterDialog from '../ExpenseListPage/ExpenseFilterDialog';
import EmptyState from '../../Common/Primitives/EmptyState';
// Dialogs load the first time they are opened (#9).
import { AddExpenseModal, AddLendBorrowModal, SettleUpModal } from '../../Common/Lazy/LazyModals';
import {
  FaPlus,
  FaHandHoldingUsd,
  FaReceipt,
  FaWallet,
  FaArrowUp,
  FaArrowDown,
  FaUsers,
  FaFilter,
} from 'react-icons/fa';

const MONTHS = [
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
const YEARS = [2024, 2025, 2026, 2027];
const CLOSED_SETTLE = { isOpen: false, groupId: null, fromKey: null, toKey: null };
// .tactile-btn sets min-height and padding outside Tailwind's layers, hence "!" (#15).
const TOOL_BTN = 'h-9! min-h-9!';
// Literal class names, so Tailwind sees them.
const TONES = {
  positive: { chip: 'bg-[var(--positive-bg)] text-[var(--positive)]', text: 'text-[var(--positive)]' },
  negative: { chip: 'bg-[var(--negative-bg)] text-[var(--negative)]', text: 'text-[var(--negative)]' },
  brand: { chip: 'bg-[var(--brand-light)] text-[var(--brand)]', text: 'text-[var(--text-primary)]' },
};

// One figure of a compact totals strip (#17): icon chip, label, amount, hint.
const StatCell = ({ as = 'div', icon, tone, label, hint, value, className = '', ...props }) =>
  React.createElement(
    as,
    { className: `min-w-0 flex items-center gap-2.5 px-3 py-2.5 sm:px-4 sm:py-3 ${className}`, ...props },
    <span
      className={`hidden min-[360px]:flex w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl items-center justify-center ${tone.chip}`}
    >
      {icon}
    </span>,
    <span className="min-w-0">
      <span className="block text-[11px] font-semibold text-[var(--text-secondary)] truncate">{label}</span>
      <span className={`block text-lg sm:text-xl font-black tabular-nums leading-tight truncate ${tone.text}`}>
        {value}
      </span>
      {hint && <span className="block text-[10px] leading-snug text-[var(--text-muted)]">{hint}</span>}
    </span>,
  );

export const Dashboard = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { user } = useSelector((state) => state.auth);
  const { groups = [], groupLoading } = useSelector((state) => state.group);
  const expenseLoading = useSelector((state) => state.expense.expenseLoading);
  const summary = useSelector((state) => state.balance.summary);

  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isLendBorrowOpen, setIsLendBorrowOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [settleModalData, setSettleModalData] = useState(CLOSED_SETTLE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Server balances per group (all-time), keyed by group id.
  const balanceByGroup = useMemo(() => {
    const map = {};
    (summary.data?.groups || []).forEach((g) => {
      map[g.groupId] = g;
    });
    return map;
  }, [summary.data]);

  // Open Settle Up with someone: if a suggested payment says they pay me,
  // they are "From"; otherwise I pay them.
  const openSettleWith = (groupId, otherKey) => {
    const myKey = userKey(user?._id);
    if (!otherKey || !myKey || otherKey === myKey) {
      setSettleModalData({ isOpen: true, groupId, fromKey: null, toKey: null });
      return;
    }
    const owedToMe = balanceByGroup[groupId]?.me?.owed || [];
    const theyPayMe = owedToMe.some((t) => t.from === otherKey);
    setSettleModalData({
      isOpen: true,
      groupId,
      fromKey: theyPayMe ? otherKey : myKey,
      toKey: theyPayMe ? myKey : otherKey,
    });
  };

  // Month & Year Selector state (defaulting to current month/year)
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  // All-time balances for every group plus group spending for the selected
  // month, in one request. Later month changes reload quietly.
  const monthKey = toMonthKey(selectedMonth, selectedYear);

  // My personal expenses of the selected month only (#9). totalCount (all
  // months) tells whether I have any at all.
  const personalEntry = useSelector((state) => selectExpenseList(state, null, monthKey));
  const personalExpenses = personalEntry.items;
  useEffect(() => {
    dispatch(getAllGroup());
    dispatch(getExpenses({ month: monthKey, isBackground: personalEntry.status === 'loaded' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);
  // Another month, or the shown month went stale after a change: load it.
  const personalNeedsLoad = personalEntry.status === 'idle' || personalEntry.stale;
  useEffect(() => {
    if (!personalNeedsLoad) return;
    dispatch(getExpenses({ month: monthKey, isBackground: personalEntry.items.length > 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, monthKey, personalNeedsLoad]);
  const hasSummary = !!summary.data;
  useEffect(() => {
    dispatch(fetchBalanceSummary({ month: monthKey, isBackground: hasSummary }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, monthKey]);

  // Group figures of the selected month (owner, 2026-12-22), in paise. Per
  // group: paid - share of the month (settlements not counted), the same
  // "will get / has to give" the group cards show; each group netted on its own.
  const toP = (n) => Math.round(Number(n || 0) * 100);
  const groupMonth = { getPaise: 0, givePaise: 0, paidPaise: 0 };
  if (summary.month === monthKey) {
    (summary.data?.groups || []).forEach((g) => {
      if (!g.month) return;
      const paid = toP(g.month.myPaid);
      const net = paid - toP(g.month.myShare);
      groupMonth.paidPaise += paid;
      if (net > 0) groupMonth.getPaise += net;
      else groupMonth.givePaise -= net;
    });
  }
  // Spent (owner, 2026-12-22, for now): personal + what I paid in groups this
  // month, not my share. The owner may change this after talking to the team.
  const personalMonthSpent = calculatePersonalMonthSpend(personalExpenses, selectedMonth, selectedYear);
  const monthlySpent = (toP(personalMonthSpent) + groupMonth.paidPaise) / 100;

  // Top-3 category breakdown for personal spending in selected month
  const getPersonalCategoryBreakdown = () => {
    const categoryTotals = {};
    let totalPersonalAmount = 0;

    personalExpenses.forEach((exp) => {
      if (!exp.date || exp.isDeleted || isLegacyLendBorrow(exp)) return;

      const d = new Date(exp.date);
      if (d.getMonth() === selectedMonth && d.getFullYear() === selectedYear) {
        // One bucket per category, however it was stored ("foodDining", "Food & Dining", …).
        const cat = categoryInfo(exp.category).key;
        const amt = Number(exp.amount || 0);
        if (!categoryTotals[cat]) categoryTotals[cat] = { info: categoryInfo(exp.category), amount: 0 };
        categoryTotals[cat].amount += amt;
        totalPersonalAmount += amt;
      }
    });

    if (totalPersonalAmount === 0) return [];

    const sorted = Object.entries(categoryTotals)
      .map(([category, { info, amount }]) => ({
        category,
        info,
        amount,
        percentage: Math.round((amount / totalPersonalAmount) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);

    return sorted;
  };

  // Lend & Borrow records (shared, private and old ones), from my side.
  const lendBorrowRecords = useSelector((state) => state.lendBorrow.records);
  useEffect(() => {
    dispatch(fetchLendBorrow({ isBackground: true }));
  }, [dispatch]);

  // Live updates (#13): group cards, balances and Lend & Borrow refresh quietly.
  useSignal((s) => {
    if (s.t === 'group' || s.t === 'resync') {
      dispatch(getAllGroup({ isBackground: true }));
      dispatch(fetchBalanceSummary({ month: monthKey, isBackground: true }));
    }
    if (s.t === 'lb' || s.t === 'group' || s.t === 'resync') dispatch(fetchLendBorrow({ isBackground: true }));
  });

  // Top 2-3 people by pending amount, plus overall totals.
  const { topLendBorrowContacts, totalReceivable, totalPayable, totalContactsCount, lendBorrowCounts } = useMemo(() => {
    const { list, totalYouWillGet, totalYouWillGive } = summarizeContacts(lendBorrowRecords);
    const contacts = list.map((c) => ({ ...c, entriesCount: c.transactions.length }));

    // Unsettled balances first, by highest absolute amount pending
    const unsettledContacts = contacts
      .filter((c) => c.netBalance !== 0)
      .sort((a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance));

    // Fall back to top volume if everything is settled
    const topContacts =
      unsettledContacts.length > 0
        ? unsettledContacts.slice(0, 3)
        : [...contacts].sort((a, b) => b.lentTotal + b.borrowedTotal - (a.lentTotal + a.borrowedTotal)).slice(0, 3);

    return {
      lendBorrowCounts: {
        get: contacts.filter((c) => c.netBalance > 0).length,
        give: contacts.filter((c) => c.netBalance < 0).length,
      },
      topLendBorrowContacts: topContacts,
      totalReceivable: totalYouWillGet,
      totalPayable: totalYouWillGive,
      totalContactsCount: contacts.length,
    };
  }, [lendBorrowRecords]);

  // You'll get / give (owner, 2026-12-22): this month's groups + everything
  // still open in Lend & Borrow (a loan doesn't reset each month).
  const youAreOwedTotal = (groupMonth.getPaise + toP(totalReceivable)) / 100;
  const youOweTotal = (groupMonth.givePaise + toP(totalPayable)) / 100;

  // Personal categories of the month (#17): the top 3 plus "Other", for one bar and its rows.
  const categoryBreakdown = getPersonalCategoryBreakdown();
  const categoryTotal = categoryBreakdown.reduce((t, c) => t + c.amount, 0);
  const categorySlices = categoryBreakdown.slice(0, 3).map((c) => ({
    key: c.category,
    label: c.info.label,
    color: c.info.color,
    amount: c.amount,
    percentage: c.percentage,
    share: (c.amount / categoryTotal) * 100,
  }));
  const otherAmount = categoryBreakdown.slice(3).reduce((t, c) => t + c.amount, 0);
  if (otherAmount > 0) {
    categorySlices.push({
      key: 'other',
      label: 'Other',
      color: 'var(--text-muted)',
      amount: otherAmount,
      percentage: Math.round((otherAmount / categoryTotal) * 100),
      share: (otherAmount / categoryTotal) * 100,
    });
  }
  const hasAnyData = groups.length > 0 || personalExpenses.length > 0 || personalEntry.totalCount > 0;
  const isLoading = groupLoading || expenseLoading;

  if (isLoading && !hasAnyData) {
    return (
      <div className="space-y-6 animate-pulse p-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-28 bg-[var(--surface-2)] rounded-2xl" />
          <div className="h-28 bg-[var(--surface-2)] rounded-2xl" />
          <div className="h-28 bg-[var(--surface-2)] rounded-2xl" />
        </div>
        <div className="h-64 bg-[var(--surface-2)] rounded-2xl" />
      </div>
    );
  }

  const now = new Date();
  const isThisMonth = selectedMonth === now.getMonth() && selectedYear === now.getFullYear();
  const monthLabel = `${MONTHS[selectedMonth]} ${selectedYear}`;

  return (
    <div className="@container space-y-5">
      {/* Header + toolbar (#17): Filters · Lend / Borrow · Add expense. Side by side
          only when the page (not the screen) is wide enough: at 768 px the sidebar
          leaves about 450 px. */}
      <div className="flex flex-col @xl:flex-row @xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] leading-tight">Dashboard</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate" data-testid="dash-month">
            {monthLabel} · balances & spending
          </p>
        </div>

        <div className="flex items-center gap-2 w-full @xl:w-auto" data-testid="dash-toolbar">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setFiltersOpen(true)}
            icon={FaFilter}
            ariaLabel={`Filters${isThisMonth ? '' : ` (${monthLabel})`}`}
            className={`${TOOL_BTN} relative shrink-0 w-9 px-0! sm:w-auto sm:px-3!`}
            data-testid="filters-button"
          >
            <span className="hidden sm:inline">Filters</span>
            {!isThisMonth && (
              <span className="absolute -top-1.5 -right-1.5 sm:static min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand)] text-white text-[10px] font-bold leading-[18px] text-center">
                1
              </span>
            )}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setIsLendBorrowOpen(true)}
            icon={FaHandHoldingUsd}
            className={`${TOOL_BTN} flex-1 @xl:flex-none min-w-0 whitespace-nowrap px-3!`}
            data-testid="lend-borrow-button"
          >
            Lend / Borrow
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setSelectedGroupId(null);
              setIsAddExpenseOpen(true);
            }}
            icon={FaPlus}
            ariaLabel="Add expense"
            className={`${TOOL_BTN} shrink-0 whitespace-nowrap px-3!`}
            data-testid="add-expense"
          >
            <span className="sm:hidden">Expense</span>
            <span className="hidden sm:inline">Add expense</span>
          </Button>
        </div>
      </div>

      {/* Top figures (#17): one compact strip. Phones: get · give, then spent below. */}
      <div
        className="grid grid-cols-2 @xl:grid-cols-3 rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] shadow-[var(--shadow-3d)] overflow-hidden"
        data-testid="dash-totals"
      >
        <StatCell
          icon={<FaArrowDown className="w-3.5 h-3.5" />}
          tone={TONES.positive}
          label="You'll get"
          hint={`${MONTHS[selectedMonth].slice(0, 3)} groups + L&B`}
          value={formatMoney(youAreOwedTotal)}
        />
        <StatCell
          icon={<FaArrowUp className="w-3.5 h-3.5" />}
          tone={TONES.negative}
          label="You'll give"
          hint={`${MONTHS[selectedMonth].slice(0, 3)} groups + L&B`}
          value={formatMoney(youOweTotal)}
          className="border-l border-[var(--border)]"
        />
        <StatCell
          icon={<FaWallet className="w-3.5 h-3.5" />}
          tone={TONES.brand}
          label={`Spent in ${MONTHS[selectedMonth]}`}
          hint="personal + paid in groups"
          value={formatMoney(monthlySpent)}
          className="col-span-2 @xl:col-span-1 border-t @xl:border-t-0 @xl:border-l border-[var(--border)]"
        />
      </div>

      {/* Empty State for New User */}
      {!hasAnyData ? (
        <EmptyState
          title="Track your first expense"
          description="Add personal expenses or create a group to start splitting bills with friends."
          actionLabel="Add expense"
          onAction={() => setIsAddExpenseOpen(true)}
          icon={FaReceipt}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: groups, the same card as the Groups page (#17) */}
          <div className="xl:col-span-7 space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-base md:text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <FaUsers className="text-[var(--brand)]" /> Your groups
              </h3>
              <Button size="sm" variant="ghost" onClick={() => navigate('/teamlist')} className="text-xs">
                View all ({groups.length})
              </Button>
            </div>

            {groups.length === 0 ? (
              <Card className="text-center py-8">
                <p className="text-sm text-[var(--text-secondary)] mb-4">No groups created yet.</p>
                <Button size="sm" variant="secondary" onClick={() => navigate('/teamlist')}>
                  Create a group
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
                {groups.map((group) => (
                  <GroupCard
                    key={group._id}
                    group={group}
                    gData={balanceByGroup[group._id]}
                    monthReady={summary.month === monthKey}
                    monthName={MONTHS[selectedMonth]}
                    year={selectedYear}
                    onOpen={() => navigate(`/group-expense/${group._id}`)}
                    onSettle={(key) => openSettleWith(group._id, key)}
                    onAddExpense={() => {
                      setSelectedGroupId(group._id);
                      setIsAddExpenseOpen(true);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Right: personal spending and Lend & Borrow */}
          <div className="xl:col-span-5 space-y-6">
            {/* Personal spending (#17): total, one category bar, top categories */}
            <section className="space-y-3" data-testid="dash-personal">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-base md:text-lg font-semibold text-[var(--text-primary)]">Personal spending</h3>
                <Button size="sm" variant="ghost" onClick={() => navigate('/myexpense')} className="text-xs">
                  View all →
                </Button>
              </div>
              <Card className="p-4! sm:p-5! shadow-[var(--shadow-3d)]">
                <div className="space-y-3.5">
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                        Spent in {monthLabel}
                      </span>
                      <span className="text-2xl font-black tabular-nums text-[var(--text-primary)] leading-tight">
                        {formatMoney(personalMonthSpent)}
                      </span>
                    </div>
                    {categoryBreakdown.length > 0 && (
                      <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap pb-1">
                        {categoryBreakdown.length} categor{categoryBreakdown.length === 1 ? 'y' : 'ies'}
                      </span>
                    )}
                  </div>

                  {categoryBreakdown.length === 0 ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] px-3 py-2.5">
                      <span className="text-xs text-[var(--text-muted)]">
                        No personal expenses in {MONTHS[selectedMonth]}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={FaPlus}
                        onClick={() => {
                          setSelectedGroupId(null);
                          setIsAddExpenseOpen(true);
                        }}
                        className={`${TOOL_BTN} shrink-0 px-3!`}
                      >
                        Add
                      </Button>
                    </div>
                  ) : (
                    <>
                      {/* One bar: top 3 categories + Other */}
                      <div
                        className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]"
                        role="img"
                        aria-label={categorySlices.map((c) => `${c.label} ${c.percentage}%`).join(', ')}
                      >
                        {categorySlices.map((c) => (
                          <span
                            key={c.key}
                            className="h-full"
                            style={{ width: `${c.share}%`, backgroundColor: c.color }}
                          />
                        ))}
                      </div>
                      <ul className="space-y-2" data-testid="dash-categories">
                        {categorySlices.map((c) => (
                          <li key={c.key} className="flex items-center gap-2.5 text-xs min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                            <span className="flex-1 min-w-0 truncate font-semibold text-[var(--text-primary)]">
                              {c.label}
                            </span>
                            <span className="tabular-nums font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {formatMoney(c.amount)}
                            </span>
                            <span className="w-9 text-right tabular-nums text-[var(--text-muted)]">
                              {c.percentage}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </Card>
            </section>

            {/* Lend & Borrow (#17): the same totals strip as its page; tapping opens it filtered */}
            <section className="space-y-3" data-testid="dash-lb">
              <div className="flex items-center justify-between px-0.5 gap-2">
                <h3 className="text-base md:text-lg font-semibold text-[var(--text-primary)]">Lend & Borrow</h3>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setIsLendBorrowOpen(true)}
                    icon={FaPlus}
                    className="text-xs"
                  >
                    Record
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => navigate('/lend-borrow')} className="text-xs">
                    View all →
                  </Button>
                </div>
              </div>

              <Card className="p-0! overflow-hidden shadow-[var(--shadow-3d)]">
                <div className="grid grid-cols-2 border-b border-[var(--border)]">
                  {[
                    {
                      id: 'get',
                      label: "You'll get",
                      amount: totalReceivable,
                      n: `from ${lendBorrowCounts.get}`,
                      icon: <FaArrowDown className="w-3.5 h-3.5" />,
                      tone: TONES.positive,
                    },
                    {
                      id: 'give',
                      label: "You'll give",
                      amount: totalPayable,
                      n: `to ${lendBorrowCounts.give}`,
                      icon: <FaArrowUp className="w-3.5 h-3.5" />,
                      tone: TONES.negative,
                    },
                  ].map((t, i) => (
                    <StatCell
                      key={t.id}
                      as="button"
                      onClick={() => navigate('/lend-borrow', { state: { status: t.id } })}
                      title={`Open Lend & Borrow: ${t.label.toLowerCase()}`}
                      icon={t.icon}
                      tone={t.tone}
                      label={t.label}
                      hint={t.n}
                      value={formatMoney(t.amount)}
                      className={`text-left cursor-pointer hover:bg-[var(--surface-2)] transition-colors ${
                        i ? 'border-l border-[var(--border)]' : ''
                      }`}
                      data-testid={`lb-total-${t.id}`}
                    />
                  ))}
                </div>

                <div className="p-3 sm:p-4">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] mb-2 px-0.5">
                    <span className="uppercase tracking-wider">Top balances</span>
                    {totalContactsCount > 0 && (
                      <span className="text-[var(--text-muted)] font-medium">
                        {topLendBorrowContacts.length} of {totalContactsCount}
                      </span>
                    )}
                  </div>

                  {topLendBorrowContacts.length === 0 ? (
                    <div className="py-4 text-center space-y-3">
                      <p className="text-xs text-[var(--text-muted)]">No lending or borrowing records yet.</p>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setIsLendBorrowOpen(true)}
                        icon={FaPlus}
                        className={`${TOOL_BTN} px-3!`}
                      >
                        Record entry
                      </Button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {topLendBorrowContacts.map((contact) => {
                        const isGet = contact.netBalance > 0;
                        const isGive = contact.netBalance < 0;
                        const tone = isGet
                          ? 'text-[var(--positive)]'
                          : isGive
                            ? 'text-[var(--negative)]'
                            : 'text-[var(--text-muted)]';
                        return (
                          <li key={contact.key}>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/lend-borrow?contact=${encodeURIComponent(contact.key)}`, {
                                  state: { selectedContactKey: contact.key },
                                })
                              }
                              className="w-full flex items-center gap-3 py-2.5 px-1 text-left rounded-lg hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                            >
                              <Avatar src={contact.photo} name={contact.name} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-sm text-[var(--text-primary)] truncate">
                                  {contact.name}
                                </span>
                                <span className="block text-[11px] text-[var(--text-muted)]">
                                  {contact.entriesCount} {contact.entriesCount === 1 ? 'entry' : 'entries'}
                                </span>
                              </span>
                              <span className="text-right shrink-0">
                                <span className={`block text-sm font-black tabular-nums ${tone}`}>
                                  {isGet ? '+' : isGive ? '-' : ''}
                                  {formatMoney(Math.abs(contact.netBalance))}
                                </span>
                                <span className={`block text-[10px] font-bold uppercase tracking-wider ${tone}`}>
                                  {isGet ? 'You get' : isGive ? 'You give' : 'Settled'}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </Card>
            </section>
          </div>
        </div>
      )}

      {filtersOpen && (
        <ExpenseFilterDialog
          open
          onClose={() => setFiltersOpen(false)}
          value={{ month: selectedMonth, year: selectedYear }}
          defaults={{ month: now.getMonth(), year: now.getFullYear() }}
          onApply={(v) => {
            setSelectedMonth(v.month);
            setSelectedYear(v.year);
          }}
          months={MONTHS}
          years={YEARS}
        />
      )}

      {/* Global Add Expense Modal */}
      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        defaultGroupId={selectedGroupId}
      />

      {/* Dedicated Lend & Borrow Modal */}
      <AddLendBorrowModal isOpen={isLendBorrowOpen} onClose={() => setIsLendBorrowOpen(false)} />

      {/* Settle Up Modal */}
      {settleModalData.isOpen && (
        <SettleUpModal
          isOpen={settleModalData.isOpen}
          onClose={() => setSettleModalData(CLOSED_SETTLE)}
          groupId={settleModalData.groupId}
          defaultFromKey={settleModalData.fromKey || undefined}
          defaultToKey={settleModalData.toKey || undefined}
        />
      )}
    </div>
  );
};

export default Dashboard;
