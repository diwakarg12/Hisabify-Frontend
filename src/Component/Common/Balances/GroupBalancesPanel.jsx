import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { FaArrowRight, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import { formatMoney } from '../../../helpers/formatters';
import Card from '../Primitives/Card';
import PartyBalanceList from './PartyBalanceList';
import { partyDisplayName } from '../../../helpers/expenseParties';

// Group page panel: everyone's all-time balance and the suggested payments
// (fewest payments that settle the group), each with a Settle button.
// Data: state.balance.byGroup[groupId], loaded by the page.
const GroupBalancesPanel = ({ groupId, onSettle }) => {
  const [open, setOpen] = useState(true);
  const entry = useSelector((state) => state.balance.byGroup[groupId]);
  const view = entry?.data;

  const byKey = {};
  (view?.parties || []).forEach((p) => {
    byKey[p.key] = p;
  });
  const name = (key) => partyDisplayName(byKey[key]);
  const myNet = view?.myNet || 0;

  return (
    <Card className="p-4 sm:p-5 shadow-[var(--shadow-3d)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 text-left"
        aria-expanded={open}
      >
        <div>
          <span className="text-xs sm:text-sm font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
            Balances
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">All-time, everyone in this group</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {view && (
            <span
              className={`text-sm font-bold tabular-nums ${myNet > 0 ? 'text-[var(--positive)]' : myNet < 0 ? 'text-[var(--negative)]' : 'text-[var(--text-muted)]'}`}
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
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {!view ? (
            <span className="text-[var(--text-muted)] md:col-span-2">
              {entry?.status === 'failed' ? 'Could not load balances.' : 'Loading balances…'}
            </span>
          ) : (
            <>
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
                  Suggested payments
                </span>
                {view.simplified.length === 0 ? (
                  <p className="text-[var(--text-muted)] py-1">Everyone is settled up.</p>
                ) : (
                  <div className="space-y-1.5">
                    {view.simplified.map((t) => (
                      <div
                        key={`${t.from}>${t.to}`}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 text-[var(--text-primary)] font-medium">
                          <span className="truncate">{name(t.from)}</span>
                          <FaArrowRight className="w-3 h-3 text-[var(--brand)] shrink-0" />
                          <span className="truncate">{name(t.to)}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="font-bold tabular-nums text-[var(--text-primary)]">
                            {formatMoney(t.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSettle(t.from, t.to)}
                            className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                          >
                            Settle
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {view.unsettleable.length > 0 ? (
                  <p className="text-[10px] text-[var(--text-muted)] mt-2">
                    Balances with former members (
                    {formatMoney(view.unsettleable.reduce((s, p) => s + Math.abs(p.net), 0))}) can't be settled in the
                    app, so the suggested payments leave them out.
                  </p>
                ) : view.residual !== 0 ? (
                  <p className="text-[10px] text-[var(--text-muted)] mt-2">
                    Older records in this group don't add up by {formatMoney(Math.abs(view.residual))}, so the
                    suggestions don't cover that amount.
                  </p>
                ) : null}
              </div>
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
                  Everyone
                </span>
                <div className="space-y-1 bg-[var(--surface-2)] p-3 rounded-xl border border-[var(--border)]">
                  <PartyBalanceList parties={view.parties} limit={6} />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
};

export default GroupBalancesPanel;
