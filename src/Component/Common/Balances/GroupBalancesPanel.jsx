import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { formatMoney } from '../../../helpers/formatters';
import Card from '../Primitives/Card';
import { BalanceText } from './PartyBalanceList';
import { partyDisplayName } from '../../../helpers/expenseParties';

// Group page panel (#15): collapsed by default. Open, it lists everyone with
// what they paid in the selected month and their balance for that month
// (paid - share; settlements not counted), like the group card. Former people
// with nothing in the month are left out. Settle up (all-time amounts) is in
// the page toolbar.
// Data: state.balance.byGroup[groupId], loaded by the page with ?month=.
const GroupBalancesPanel = ({ groupId, monthKey, monthLabel }) => {
  const [open, setOpen] = useState(false);
  const entry = useSelector((state) => state.balance.byGroup[groupId]);
  // Month figures only once the selected month has loaded.
  const view = entry?.data && entry.month === monthKey ? entry.data : null;
  const parties = (view?.parties || []).filter(
    (p) => !p.isFormer || (p.month && (p.month.paid !== 0 || p.month.share !== 0)),
  );
  const myNet = parties.find((p) => p.isMe)?.month?.net || 0;

  return (
    <Card className="p-4 sm:p-5 shadow-[var(--shadow-3d)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 text-left min-h-[36px]"
        aria-expanded={open}
        data-testid="balances-toggle"
      >
        <div className="min-w-0">
          <span className="text-xs sm:text-sm font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
            Balances
          </span>
          <span className="text-[11px] text-[var(--text-muted)] block truncate">
            {monthLabel}: who spent what, who gets or gives
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {view && (
            <span
              className={`text-sm font-bold tabular-nums whitespace-nowrap ${myNet > 0 ? 'text-[var(--positive)]' : myNet < 0 ? 'text-[var(--negative)]' : 'text-[var(--text-muted)]'}`}
            >
              {myNet > 0
                ? `You get ${formatMoney(myNet)}`
                : myNet < 0
                  ? `You give ${formatMoney(Math.abs(myNet))}`
                  : 'All clear'}
            </span>
          )}
          {open ? (
            <FaChevronUp className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          ) : (
            <FaChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          )}
        </div>
      </button>

      {open && (
        <div className="mt-4 text-xs" data-testid="balances-list">
          {!view ? (
            <span className="text-[var(--text-muted)]">
              {entry?.status === 'failed' && entry.month === monthKey
                ? 'Could not load balances.'
                : 'Loading balances…'}
            </span>
          ) : parties.length === 0 ? (
            <span className="text-[var(--text-muted)]">No members yet</span>
          ) : (
            <div className="bg-[var(--surface-2)] rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]/50">
              <div className="hidden lg:grid grid-cols-[minmax(0,1fr)_minmax(6rem,auto)_minmax(9rem,auto)] gap-x-6 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Person</span>
                <span className="text-right">Spent</span>
                <span className="text-right">Balance</span>
              </div>
              {parties.map((p) => (
                <div
                  key={p.key}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(6rem,auto)_minmax(9rem,auto)] items-center gap-x-3 lg:gap-x-6 gap-y-0.5 px-3 py-2 ${p.isFormer ? 'opacity-60' : ''}`}
                >
                  <span className="text-[var(--text-primary)] font-medium truncate">
                    {partyDisplayName(p)}
                    {p.isFormer && !/^Former /.test(p.name) && (
                      <span className="text-[10px] text-[var(--text-muted)] font-normal"> (former)</span>
                    )}
                  </span>
                  <BalanceText net={p.month?.net} isMe={p.isMe} className="lg:order-3" />
                  <span className="col-span-2 lg:col-span-1 lg:order-2 lg:text-right text-[11px] lg:text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                    <span className="lg:hidden">Spent </span>
                    {formatMoney(p.month?.paid || 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

export default GroupBalancesPanel;
