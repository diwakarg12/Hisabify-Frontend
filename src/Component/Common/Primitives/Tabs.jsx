import React, { useId, useRef } from 'react';

// Segmented tabs (#11). items: [{ value, label, count? }]. Arrow keys move between tabs.
// Panels: give each panel id={tabPanelId(idBase, value)} and aria-labelledby={tabId(idBase, value)}
// (helpers in ./tabIds.js).
import { tabId, tabPanelId } from './tabIds';

export const Tabs = ({ items, value, onChange, idBase, className = '', ariaLabel }) => {
  const fallbackId = useId();
  const base = idBase || fallbackId;
  const refs = useRef({});

  const onKeyDown = (e) => {
    const i = items.findIndex((t) => t.value === value);
    let next = null;
    if (e.key === 'ArrowRight') next = items[(i + 1) % items.length];
    else if (e.key === 'ArrowLeft') next = items[(i - 1 + items.length) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    if (!next) return;
    e.preventDefault();
    onChange(next.value);
    refs.current[next.value]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={`flex w-full p-1 gap-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] ${className}`}
    >
      {items.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            ref={(el) => (refs.current[t.value] = el)}
            type="button"
            role="tab"
            id={tabId(base, t.value)}
            aria-selected={active}
            aria-controls={tabPanelId(base, t.value)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={`flex-1 min-w-0 h-9 px-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
              active
                ? 'bg-[var(--surface-1)] text-[var(--brand)] shadow-sm border border-[var(--border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="truncate">{t.label}</span>
            {t.count !== undefined && (
              <span
                className={`ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full text-[10px] tabular-nums ${
                  active
                    ? 'bg-[var(--brand-light)] text-[var(--brand)]'
                    : 'bg-[var(--surface-1)] text-[var(--text-secondary)]'
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
