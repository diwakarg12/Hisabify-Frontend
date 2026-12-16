import { useSyncExternalStore } from 'react';
import { getThemePref, resolveTheme, setThemePref, subscribeTheme } from './theme';

// { pref: 'system'|'light'|'dark', theme: 'light'|'dark', setPref } (#11)
const snapshot = () => `${getThemePref()}|${resolveTheme()}`;

export const useTheme = () => {
  const snap = useSyncExternalStore(subscribeTheme, snapshot, () => 'system|light');
  const [pref, theme] = snap.split('|');
  return { pref, theme, setPref: setThemePref };
};

export default useTheme;
