import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Switch from '../../Common/Primitives/Switch';
import { CATEGORY_OPTIONS } from '../../../helpers/categories';
import { setSettingsLocal, updateSettings } from '../../../redux/authSlice';

const DEFAULTS = {
  defaultCategory: null,
  notifications: { groupExpenses: true, settlements: true, lendBorrow: true, groupMembers: true },
};

// Settings saved on the account (#12). A change shows at once and is put back
// if the server refuses it.
const useSettings = () => {
  const dispatch = useDispatch();
  const settings = useSelector((s) => s.auth.user?.settings) || DEFAULTS;
  const change = async (patch, undo) => {
    dispatch(setSettingsLocal(patch));
    try {
      await dispatch(updateSettings(patch)).unwrap();
    } catch {
      dispatch(setSettingsLocal(undo));
    }
  };
  return { settings, change };
};

export const ExpenseSettings = () => {
  const { settings, change } = useSettings();
  const value = settings.defaultCategory || '';
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-[var(--text-primary)]">
        Default category for new personal expenses
      </span>
      <select
        name="defaultCategory"
        value={value}
        onChange={(e) => {
          const next = e.target.value || null;
          change({ defaultCategory: next }, { defaultCategory: settings.defaultCategory ?? null });
        }}
        className="tactile-input w-full h-11 px-3 text-base text-[var(--text-primary)] bg-[var(--surface-1)]"
      >
        <option value="">Last used (on this device)</option>
        {CATEGORY_OPTIONS.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <span className="block text-xs text-[var(--text-secondary)]">
        Group expenses use each group's own categories.
      </span>
    </label>
  );
};

const NOTIFICATION_ROWS = [
  {
    key: 'groupExpenses',
    label: 'Group expenses',
    description: 'Someone adds, edits or deletes an expense in your groups.',
  },
  { key: 'settlements', label: 'Settlements', description: 'Someone records a payment in your groups.' },
  {
    key: 'lendBorrow',
    label: 'Lend & Borrow',
    description: 'Someone adds, edits or deletes a record shared with you.',
  },
  {
    key: 'groupMembers',
    label: 'Members joining or leaving my groups',
    description: 'Someone joins or leaves a group you are in, or the group is deleted.',
  },
];

export const NotificationSettings = () => {
  const { settings, change } = useSettings();
  const notes = { ...DEFAULTS.notifications, ...(settings.notifications || {}) };
  return (
    <div>
      <div className="divide-y divide-[var(--border)]">
        {NOTIFICATION_ROWS.map((row) => (
          <Switch
            key={row.key}
            name={row.key}
            label={row.label}
            description={row.description}
            checked={notes[row.key]}
            onChange={(on) =>
              change({ notifications: { [row.key]: on } }, { notifications: { [row.key]: notes[row.key] } })
            }
          />
        ))}
      </div>
      <p className="text-xs text-[var(--text-muted)] mt-2">
        You are always told when someone changes or deletes an expense you recorded or paid, when you become a group's
        owner, and about invitations you send or receive or being removed from a group.
      </p>
    </div>
  );
};
