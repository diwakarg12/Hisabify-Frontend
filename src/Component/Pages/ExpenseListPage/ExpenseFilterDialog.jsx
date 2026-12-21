import React, { useState } from 'react';
import Modal from '../../Common/Modal/Modal';
import Button from '../../Common/Primitives/Button';

// Filters for the expense pages (#15): month, category and (groups) member.
// The Dashboard (#17) uses it for the month only (no category or member list).
// Changes apply only on Apply; Reset goes back to
// `defaults` (this month, everything) and applies at once.
// value / defaults: { month, year, category, member }

const FIELD = 'tactile-input w-full h-11 px-3 text-base sm:text-sm font-medium';
const LABEL = 'text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1.5';

const ExpenseFilterDialog = ({
  open,
  onClose,
  value,
  defaults,
  onApply,
  months,
  years,
  categoryOptions = null,
  memberOptions = null,
}) => {
  // The caller mounts the dialog when it opens, so each opening starts from `value`.
  const [draft, setDraft] = useState(value);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      <Button
        variant="ghost"
        size="md"
        onClick={() => {
          onApply(defaults);
          onClose();
        }}
        data-testid="filters-reset"
      >
        Reset
      </Button>
      <Button
        variant="primary"
        size="md"
        onClick={() => {
          onApply(draft);
          onClose();
        }}
        className="min-w-[7rem]"
        data-testid="filters-apply"
      >
        Apply
      </Button>
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Filters" size="sheet" footer={footer}>
      <div className="space-y-4">
        <div>
          <span className={LABEL}>Month</span>
          <div className="flex items-center gap-2">
            <select
              value={draft.month}
              onChange={(e) => set({ month: Number(e.target.value) })}
              className={`${FIELD} min-w-0 flex-[3]`}
              aria-label="Month"
              data-testid="filter-month"
            >
              {months.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={draft.year}
              onChange={(e) => set({ year: Number(e.target.value) })}
              className={`${FIELD} min-w-0 flex-[2]`}
              aria-label="Year"
              data-testid="filter-year"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {categoryOptions && (
          <label className="block">
            <span className={LABEL}>Category</span>
            <select
              value={draft.category}
              onChange={(e) => set({ category: e.target.value })}
              className={FIELD}
              data-testid="filter-category"
            >
              <option value="all">All categories</option>
              {categoryOptions.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {memberOptions && (
          <label className="block">
            <span className={LABEL}>Member</span>
            <select
              value={draft.member}
              onChange={(e) => set({ member: e.target.value })}
              className={FIELD}
              data-testid="filter-member"
            >
              <option value="all">All members</option>
              {memberOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Modal>
  );
};

export default ExpenseFilterDialog;
