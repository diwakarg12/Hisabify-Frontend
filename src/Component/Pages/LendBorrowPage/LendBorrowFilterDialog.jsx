import React, { useState } from 'react';
import Modal from '../../Common/Modal/Modal';
import Button from '../../Common/Primitives/Button';
import { LB_STATUS_OPTIONS as STATUS_OPTIONS } from '../../../helpers/lendBorrow';

// Lend & Borrow filter (#16): which contacts to list, by balance.
// Changes apply only on Apply; Reset shows everyone and applies at once.
// The caller mounts the dialog when it opens, so each opening starts from `value`.

const LendBorrowFilterDialog = ({ open, onClose, value, counts, onApply }) => {
  const [draft, setDraft] = useState(value);

  const footer = (
    <div className="flex w-full items-center justify-between gap-2">
      <Button
        variant="ghost"
        size="md"
        onClick={() => {
          onApply('all');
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
      <fieldset>
        <legend className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-2">
          Show
        </legend>
        <div className="space-y-2">
          {STATUS_OPTIONS.map((o) => {
            const on = draft === o.id;
            return (
              <label
                key={o.id}
                className={`flex items-center gap-3 min-h-11 px-3 rounded-xl border cursor-pointer transition-colors ${
                  on
                    ? 'border-[var(--brand)] bg-[var(--brand-light)]'
                    : 'border-[var(--border)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <input
                  type="radio"
                  name="lb-status"
                  value={o.id}
                  checked={on}
                  onChange={() => setDraft(o.id)}
                  className="w-4 h-4 accent-[var(--brand)]"
                  data-testid={`filter-status-${o.id}`}
                />
                <span className="flex-1 text-sm font-semibold text-[var(--text-primary)]">{o.label}</span>
                <span className="text-xs font-bold tabular-nums text-[var(--text-secondary)]">{counts[o.id] ?? 0}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Modal>
  );
};

export default LendBorrowFilterDialog;
