import React from 'react';
import { FaDesktop, FaSun, FaMoon, FaCheck } from 'react-icons/fa';
import Card from '../../Common/Primitives/Card';
import { useTheme } from '../../../theme/useTheme';

// Settings (#11): Appearance only for now; #12 adds the other sections to this page.
const THEME_OPTIONS = [
  { value: 'system', label: 'System', hint: 'Follow this device', icon: FaDesktop },
  { value: 'light', label: 'Light', hint: 'Always light', icon: FaSun },
  { value: 'dark', label: 'Dark', hint: 'Always dark', icon: FaMoon },
];

const Setting = () => {
  const { pref, theme, setPref } = useTheme();

  return (
    <div className="max-w-2xl mx-auto w-full px-3 sm:px-4 py-4 sm:py-8 space-y-4">
      <h2 className="text-xl font-extrabold text-[var(--text-primary)]">Settings</h2>

      <Card>
        <section aria-labelledby="settings-appearance" className="space-y-4">
          <div>
            <h3 id="settings-appearance" className="text-base font-bold text-[var(--text-primary)]">
              Appearance
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Saved on this device.{pref === 'system' ? ` Now showing ${theme} mode.` : ''}
            </p>
          </div>

          <div role="radiogroup" aria-labelledby="settings-appearance" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {THEME_OPTIONS.map((opt) => {
              const { value, label, hint } = opt;
              const Icon = opt.icon;
              const active = pref === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-theme-choice={value}
                  onClick={() => setPref(value)}
                  className={`relative flex items-center sm:flex-col sm:items-start gap-3 sm:gap-2 p-3 rounded-xl border text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand-light)]'
                      : 'border-[var(--border)] bg-[var(--surface-1)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-[var(--brand)] text-white' : 'bg-[var(--surface-2)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--text-primary)]">{label}</span>
                    <span className="block text-xs text-[var(--text-secondary)]">{hint}</span>
                  </span>
                  {active && <FaCheck className="absolute top-3 right-3 w-3.5 h-3.5 text-[var(--brand)]" />}
                </button>
              );
            })}
          </div>
        </section>
      </Card>

      <p className="text-xs text-[var(--text-muted)] px-1">More settings are coming soon.</p>
    </div>
  );
};

export default Setting;
