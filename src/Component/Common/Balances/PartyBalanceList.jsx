import React, { useState } from 'react';
import { formatMoney } from '../../../helpers/formatters';
import { partyDisplayName } from '../../../helpers/expenseParties';

// Everyone in a group with a balance (from the server's balance view),
// optionally what they paid in the selected month, and a Settle link.
// period 'all': the all-time balance. period 'month' (#15): the selected
// month's spending only (paid - share, settlements not counted); former people
// with nothing in that month are left out, and '…' shows while it loads.
// Parties arrive sorted: current people first, open balances before settled.
// Shows `limit` rows, then a "+N more" toggle.

const PartyBalanceList = ({ parties: all = [], monthLabel = null, period = 'all', onSettle, limit = 4 }) => {
  const [expanded, setExpanded] = useState(false);
  const byMonth = period === 'month';
  const parties = byMonth
    ? all.filter((p) => !p.isFormer || !p.month || p.month.paid !== 0 || p.month.share !== 0)
    : all;
  if (parties.length === 0) {
    return <span className="text-[var(--text-muted)] block text-center py-1">No members yet</span>;
  }
  const shown = expanded ? parties : parties.slice(0, limit);
  const hidden = parties.length - shown.length;
  const netOf = (p) => (byMonth ? p.month?.net : p.net);

  return (
    <>
      {shown.map((p) => (
        <div
          key={p.key}
          className={`flex justify-between items-center gap-2 py-1 border-b border-[var(--border)]/40 last:border-none ${p.isFormer ? 'opacity-60' : ''}`}
        >
          <div className="min-w-0">
            <span className="text-[var(--text-primary)] font-medium block truncate max-w-[150px] sm:max-w-[200px]">
              {partyDisplayName(p)}
              {p.isFormer && !/^Former /.test(p.name) && (
                <span className="text-[10px] text-[var(--text-muted)] font-normal"> (former)</span>
              )}
            </span>
            {monthLabel && p.month && (
              <span className="text-[10px] text-[var(--text-muted)] block">
                Paid in {monthLabel}: {formatMoney(p.month.paid)}
              </span>
            )}
          </div>
          <div className="flex flex-col items-end shrink-0">
            <BalanceText net={netOf(p)} isMe={p.isMe} />
            {onSettle && !p.isMe && p.settleable && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSettle(p.key);
                }}
                className="text-[10px] font-semibold text-[var(--brand)] hover:underline mt-0.5"
                aria-label={`Settle with ${p.name}`}
              >
                Settle
              </button>
            )}
          </div>
        </div>
      ))}
      {(hidden > 0 || expanded) && parties.length > limit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="w-full text-center text-[11px] font-semibold text-[var(--brand)] hover:underline pt-1"
        >
          {expanded ? 'Show less' : `+${hidden} more`}
        </button>
      )}
    </>
  );
};

// "will get ₹X" / "has to give ₹X" / "All clear"; '…' while net is unknown.
export const BalanceText = ({ net, isMe = false, className = '' }) => {
  if (net === undefined || net === null) {
    return <span className={`font-semibold text-[var(--text-muted)] ${className}`}>…</span>;
  }
  return (
    <span
      className={`font-semibold tabular-nums text-right whitespace-nowrap ${net > 0 ? 'text-[var(--positive)]' : net < 0 ? 'text-[var(--negative)]' : 'text-[var(--text-muted)]'} ${className}`}
    >
      {net > 0
        ? `${isMe ? 'get' : 'will get'} ${formatMoney(net)}`
        : net < 0
          ? `${isMe ? 'give' : 'has to give'} ${formatMoney(Math.abs(net))}`
          : 'All clear'}
    </span>
  );
};

export default PartyBalanceList;
