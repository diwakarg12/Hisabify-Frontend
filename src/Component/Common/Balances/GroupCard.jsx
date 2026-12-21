import React from 'react';
import { formatMoney } from '../../../helpers/formatters';
import PartyBalanceList from './PartyBalanceList';
import Card from '../Primitives/Card';
import Button from '../Primitives/Button';
import { FaPlus, FaUserPlus } from 'react-icons/fa';

// One group card (#15 layout), shared by the Groups page and the Dashboard (#17):
// the selected month's spending, my all-time spend, and member balances for
// the month. `gData` is the group's entry from the balance summary; `monthReady`
// says whether its month figures are for the selected month yet.
// Optional: `menu` (a node shown top right) and `onInvite` (adds an Invite button).
const GroupCard = ({
  group,
  gData,
  monthReady,
  monthName,
  year,
  onOpen,
  onSettle,
  onAddExpense,
  onInvite = null,
  menu = null,
}) => {
  const month = monthReady ? gData?.month : null;
  const monthFigure = (v) => (month ? formatMoney(v) : '…');

  const figures = [
    { label: 'Group spend', value: month?.totalSpend, align: '', tone: 'text-[var(--text-primary)]' },
    { label: 'You paid', value: month?.myPaid, align: 'text-center', tone: 'text-[var(--brand)]' },
    { label: 'Your share', value: month?.myShare, align: 'text-right', tone: 'text-[var(--text-primary)]' },
  ];

  return (
    <Card
      interactive
      onClick={onOpen}
      className="flex flex-col justify-between p-5 md:p-6 shadow-[var(--shadow-3d)]"
      data-testid="group-card"
    >
      <div>
        <div className="flex items-start justify-between gap-2 pb-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--brand)] transition-colors truncate">
              {group.groupName}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-1">
              {group.description || 'No description'}
            </p>
          </div>
          {menu}
        </div>

        <div className="my-2 p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] space-y-2.5 shadow-sm">
          {/* The selected month's spending */}
          <div className="grid grid-cols-3 gap-2 pb-2 border-b border-[var(--border)]/60 text-xs">
            {figures.map((f) => (
              <div key={f.label} className={f.align}>
                <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)] tracking-wider block">
                  {f.label}
                </span>
                <span className={`text-[13px] min-[360px]:text-sm font-bold whitespace-nowrap ${f.tone}`}>
                  {monthFigure(f.value)}
                </span>
              </div>
            ))}
            <span className="col-span-3 text-[10px] text-[var(--text-muted)]">
              In {monthName} {year}
            </span>
          </div>

          {/* What I have paid in this group since it started (#15) */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider min-w-0">
              Your total spend{' '}
              <span className="normal-case font-normal text-[10px] text-[var(--text-muted)]">(all-time)</span>
            </span>
            <span
              className="text-sm font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]"
              data-testid="all-time-spend"
            >
              {gData?.allTime ? formatMoney(gData.allTime.myPaid) : '…'}
            </span>
          </div>
        </div>

        {/* Member balances for the selected month */}
        <div className="mt-4 pt-1 space-y-2 text-xs">
          <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
            Member balances{' '}
            <span className="normal-case font-normal text-[10px] text-[var(--text-muted)]">
              ({monthName} {year})
            </span>
          </span>
          {!gData ? (
            <span className="text-[var(--text-muted)] italic block py-1">Loading balances…</span>
          ) : (
            <div className="space-y-1.5">
              <PartyBalanceList
                parties={month ? gData.parties : gData.parties.map((p) => ({ ...p, month: undefined }))}
                period="month"
                monthLabel={month ? monthName : null}
                onSettle={onSettle}
                limit={Infinity}
              />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2 pt-4 mt-3 border-t border-[var(--border)]" onClick={(e) => e.stopPropagation()}>
        {onInvite ? (
          <>
            <div className="grid grid-cols-2 gap-2 w-full">
              <Button size="sm" variant="secondary" fullWidth onClick={onInvite} icon={FaUserPlus}>
                Invite
              </Button>
              <Button size="sm" variant="secondary" fullWidth onClick={() => onSettle(null)}>
                Settle up
              </Button>
            </div>
            <Button size="sm" variant="primary" fullWidth onClick={onAddExpense} icon={FaPlus}>
              Add expense
            </Button>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2 w-full">
            <Button size="sm" variant="secondary" fullWidth onClick={() => onSettle(null)}>
              Settle up
            </Button>
            <Button size="sm" variant="primary" fullWidth onClick={onAddExpense} icon={FaPlus}>
              Add expense
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};

export default GroupCard;
