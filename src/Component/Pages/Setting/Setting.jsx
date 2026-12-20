import React, { useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { FaDesktop, FaSun, FaMoon, FaCheck } from 'react-icons/fa';
import Card from '../../Common/Primitives/Card';
import Button from '../../Common/Primitives/Button';
import { useTheme } from '../../../theme/useTheme';
import { ExpenseSettings, NotificationSettings } from './PreferenceSections';
import ExportSection from './ExportSection';
import EmailChangeModal from '../../Common/Account/EmailChangeModal';
import DeleteAccountModal from '../../Common/Account/DeleteAccountModal';

// Settings (#11 Appearance; #12 the rest).
const THEME_OPTIONS = [
  { value: 'system', label: 'System', hint: 'Follow this device', icon: FaDesktop },
  { value: 'light', label: 'Light', hint: 'Always light', icon: FaSun },
  { value: 'dark', label: 'Dark', hint: 'Always dark', icon: FaMoon },
];

const Section = ({ id, title, hint, children, sectionRef }) => (
  <Card>
    <section ref={sectionRef} aria-labelledby={id} className="space-y-4">
      <div>
        <h3 id={id} className="text-base font-bold text-[var(--text-primary)]">
          {title}
        </h3>
        {hint && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  </Card>
);

const Setting = () => {
  const { pref, theme, setPref } = useTheme();
  const email = useSelector((s) => s.auth.user?.email || '');
  const [emailOpen, setEmailOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const exportRef = useRef(null);

  const goToExport = () => {
    setDeleteOpen(false);
    exportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-2xl mx-auto w-full px-3 sm:px-4 py-4 sm:py-8 space-y-4">
      <h2 className="text-xl font-extrabold text-[var(--text-primary)]">Settings</h2>

      <Section
        id="settings-appearance"
        title="Appearance"
        hint={`Saved on this device.${pref === 'system' ? ` Now showing ${theme} mode.` : ''}`}
      >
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
      </Section>

      <Section id="settings-expenses" title="Expenses" hint="Saved on your account.">
        <ExpenseSettings />
      </Section>

      <Section
        id="settings-notifications"
        title="Notifications"
        hint="Saved on your account. Turning one off stops new notifications of that kind."
      >
        <NotificationSettings />
      </Section>

      <Section
        id="settings-export"
        title="Your data"
        hint="Export your expenses as a spreadsheet (CSV) or a printable page."
        sectionRef={exportRef}
      >
        <ExportSection />
      </Section>

      <Section id="settings-account" title="Account">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Email</p>
            <p className="text-sm text-[var(--text-secondary)] truncate" data-testid="settings-email">
              {email}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setEmailOpen(true)} data-testid="change-email">
            Change
          </Button>
        </div>
        <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--negative)]">Delete account</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Removes your account and your own data. Can't be undone.
            </p>
          </div>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)} data-testid="delete-account">
            Delete account
          </Button>
        </div>
      </Section>

      <EmailChangeModal open={emailOpen} onClose={() => setEmailOpen(false)} />
      <DeleteAccountModal open={deleteOpen} onClose={() => setDeleteOpen(false)} onExport={goToExport} />
    </div>
  );
};

export default Setting;
