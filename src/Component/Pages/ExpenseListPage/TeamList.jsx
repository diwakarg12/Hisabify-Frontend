import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { getAllGroup, deleteGroup } from '../../../redux/groupSlice';
import { fetchBalanceSummary, toMonthKey } from '../../../redux/balanceSlice';
import { useSignal } from '../../../realtime/signals';
import { userKey } from '../../../helpers/expenseParties';
import GroupCard from '../../Common/Balances/GroupCard';
import Button from '../../Common/Primitives/Button';
import EmptyState from '../../Common/Primitives/EmptyState';
import AddTeam from '../../Common/AddTeam/AddTeam';
import Invite from '../../Common/Invite/Invite';
import { AddExpenseModal, SettleUpModal } from '../../Common/Lazy/LazyModals';
import { useConfirm } from '../../Common/Modal/useConfirm';
import LeaveGroupDialog from '../../Common/Account/LeaveGroupDialog';
import {
  FaPlus,
  FaUsers,
  FaUserPlus,
  FaEllipsisV,
  FaTrashAlt,
  FaPen,
  FaCalendarAlt,
  FaSignOutAlt,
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

export const TeamList = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const confirm = useConfirm();

  const { user } = useSelector((state) => state.auth);
  const { groups = [], groupLoading } = useSelector((state) => state.group);
  const summary = useSelector((state) => state.balance.summary);

  const [openAddGroup, setOpenAddGroup] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  // Id only: the Invite modal reads the live group from Redux.
  const [openInviteGroupId, setOpenInviteGroupId] = useState(null);
  const closeInvite = useCallback(() => setOpenInviteGroupId(null), []);
  const [openAddExpenseGroup, setOpenAddExpenseGroup] = useState(null);
  // { groupId, fromKey, toKey } or null
  const [openSettle, setOpenSettle] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  // Group being left (#12), or null.
  const [leavingGroup, setLeavingGroup] = useState(null);

  // Month & Year Selector state (defaulting to current month/year)
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  useEffect(() => {
    dispatch(getAllGroup());
  }, [dispatch]);

  // All-time balances and the selected month's spending for every group, in
  // one request. Later month changes reload quietly.
  const monthKey = toMonthKey(selectedMonth, selectedYear);
  const hasSummary = !!summary.data;
  useEffect(() => {
    dispatch(fetchBalanceSummary({ month: monthKey, isBackground: hasSummary }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, monthKey]);

  // Live updates (#13): the group list and balances refresh quietly.
  useSignal((s) => {
    if (s.t === 'group' || s.t === 'resync') {
      dispatch(getAllGroup({ isBackground: true }));
      dispatch(fetchBalanceSummary({ month: monthKey, isBackground: true }));
    }
  });

  const balanceByGroup = useMemo(() => {
    const map = {};
    (summary.data?.groups || []).forEach((g) => {
      map[g.groupId] = g;
    });
    return map;
  }, [summary.data]);
  const monthReady = summary.month === monthKey;

  // Open Settle Up with someone: if a suggested payment says they pay me,
  // they are "From"; otherwise I pay them.
  const openSettleWith = (groupId, otherKey) => {
    const myKey = userKey(user?._id);
    if (!otherKey || !myKey || otherKey === myKey) {
      setOpenSettle({ groupId, fromKey: null, toKey: null });
      return;
    }
    const owedToMe = balanceByGroup[groupId]?.me?.owed || [];
    const theyPayMe = owedToMe.some((t) => t.from === otherKey);
    setOpenSettle({
      groupId,
      fromKey: theyPayMe ? otherKey : myKey,
      toKey: theyPayMe ? myKey : otherKey,
    });
  };

  const handleDelete = async (group) => {
    const isOwner = String(group.createdBy?._id || group.createdBy) === String(user?._id);
    if (!isOwner) {
      return;
    }

    const isConfirmed = await confirm({
      title: 'Delete Group',
      message: `Delete '${group.groupName}'? This action cannot be undone.`,
      confirmText: 'Delete Group',
      cancelText: 'Cancel',
      variant: 'danger',
    });

    if (isConfirmed) {
      try {
        await dispatch(deleteGroup(group._id)).unwrap();
        dispatch(getAllGroup());
      } catch {
        // error handled by redux toast
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] leading-tight">Groups</h2>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] truncate">
            Manage your shared expenses and team split balances
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Month & Year Selection Bar */}
          <div className="flex items-center gap-1 bg-[var(--surface-2)] p-1 rounded-xl border border-[var(--border)] shadow-sm">
            <FaCalendarAlt className="text-[var(--brand)] w-3.5 h-3.5 ml-2 shrink-0" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-[var(--text-primary)] py-1.5 px-2 focus:outline-none cursor-pointer"
              aria-label="Select month"
            >
              {MONTHS.map((m, idx) => (
                <option key={idx} value={idx}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-[var(--text-primary)] py-1.5 px-2 focus:outline-none cursor-pointer border-l border-[var(--border)]"
              aria-label="Select year"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setOpenAddGroup(true)}
            icon={FaPlus}
            ariaLabel="Create group"
            className="shrink-0 whitespace-nowrap h-10"
          >
            {/* Icon only on the narrowest phones, so the row fits at 320 px. */}
            <span className="hidden min-[360px]:inline">Create group</span>
          </Button>
        </div>
      </div>

      {groups.length === 0 && !groupLoading ? (
        <EmptyState
          title="Track your first group expense"
          description="Create a group for trips, rent, or shared dinners to easily split expenses."
          actionLabel="Create group"
          onAction={() => setOpenAddGroup(true)}
          icon={FaUsers}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {groups.map((group) => {
            const gData = balanceByGroup[group._id];
            const isOwner = String(group.createdBy?._id || group.createdBy) === String(user?._id);

            return (
              <GroupCard
                key={group._id}
                group={group}
                gData={gData}
                monthReady={monthReady}
                monthName={MONTHS[selectedMonth]}
                year={selectedYear}
                onOpen={() => navigate(`/group-expense/${group._id}`)}
                onSettle={(key) => openSettleWith(group._id, key)}
                onAddExpense={() => setOpenAddExpenseGroup(group._id)}
                onInvite={() => setOpenInviteGroupId(group._id)}
                menu={
                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => setOpenMenuId(openMenuId === group._id ? null : group._id)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] transition-colors"
                      aria-label="Group options"
                    >
                      <FaEllipsisV className="w-3.5 h-3.5" />
                    </button>

                    {openMenuId === group._id && (
                      <div className="absolute right-0 mt-1 w-44 bg-[var(--surface-1)] border border-[var(--border)] rounded-xl shadow-lg py-1 z-30">
                        <button
                          onClick={() => {
                            setOpenMenuId(null);
                            setOpenInviteGroupId(group._id);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-2)] flex items-center gap-2"
                        >
                          <FaUserPlus className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
                          <span>Invite member</span>
                        </button>
                        {isOwner && (
                          <button
                            onClick={() => {
                              setOpenMenuId(null);
                              setEditingGroup(group);
                            }}
                            className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-2)] flex items-center gap-2"
                          >
                            <FaPen className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
                            <span>Edit group</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setOpenMenuId(null);
                            setLeavingGroup(group);
                          }}
                          data-testid="leave-group"
                          className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-2)] flex items-center gap-2"
                        >
                          <FaSignOutAlt className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span>Leave group</span>
                        </button>
                        {isOwner && (
                          <button
                            onClick={() => {
                              setOpenMenuId(null);
                              handleDelete(group);
                            }}
                            className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--negative)] hover:bg-[var(--negative-bg)] flex items-center gap-2"
                          >
                            <FaTrashAlt className="w-3.5 h-3.5 shrink-0" />
                            <span>Delete group</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {/* Create Team Modal */}
      {openAddGroup && <AddTeam user={user} onClose={() => setOpenAddGroup(false)} />}

      {/* Edit Team Modal */}
      {editingGroup && <AddTeam user={user} editableData={editingGroup} onClose={() => setEditingGroup(null)} />}

      {/* Invite Modal */}
      {openInviteGroupId && (
        <Invite openInvite={Boolean(openInviteGroupId)} handleClose={closeInvite} groupId={openInviteGroupId} />
      )}

      {/* Add Expense Modal */}
      {openAddExpenseGroup && (
        <AddExpenseModal
          isOpen={Boolean(openAddExpenseGroup)}
          onClose={() => setOpenAddExpenseGroup(null)}
          defaultGroupId={openAddExpenseGroup}
        />
      )}

      {/* Settle Up Modal */}
      {openSettle && (
        <SettleUpModal
          isOpen={Boolean(openSettle)}
          onClose={() => setOpenSettle(null)}
          groupId={openSettle.groupId}
          defaultFromKey={openSettle.fromKey || undefined}
          defaultToKey={openSettle.toKey || undefined}
        />
      )}

      {/* Leave group (#12) */}
      <LeaveGroupDialog
        open={Boolean(leavingGroup)}
        group={leavingGroup}
        userId={user?._id}
        onClose={() => setLeavingGroup(null)}
        onSettle={(groupId) => setOpenSettle({ groupId, fromKey: null, toKey: null })}
      />
    </div>
  );
};

export default TeamList;
