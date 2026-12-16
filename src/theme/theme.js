// App theme (#11): 'system' | 'light' | 'dark', remembered on this device.
// index.html has a tiny copy of applyTheme that runs before the first paint, so
// keep the storage key and the class/attribute names in step with it.

export const THEME_KEY = 'hisabify-theme';
export const THEME_CHOICES = ['system', 'light', 'dark'];
const THEME_COLORS = { light: '#1F7A6C', dark: '#0F1115' };

const listeners = new Set();
const media = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;

export const getThemePref = () => {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return THEME_CHOICES.includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
};

/** The theme actually shown: 'light' or 'dark'. */
export const resolveTheme = (pref = getThemePref()) =>
  pref === 'system' ? (media?.matches ? 'dark' : 'light') : pref;

export const applyTheme = (pref = getThemePref()) => {
  const theme = resolveTheme(pref);
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  listeners.forEach((fn) => fn({ pref, theme }));
  return theme;
};

export const setThemePref = (pref) => {
  const next = THEME_CHOICES.includes(pref) ? pref : 'system';
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    // private mode etc.: still applied for this page
  }
  return applyTheme(next);
};

/** Calls fn({pref, theme}) whenever the theme changes. Returns an unsubscribe. */
export const subscribeTheme = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

let started = false;
/** Applies the saved theme and follows OS changes while the choice is 'system'. */
export const initTheme = () => {
  if (started) return;
  started = true;
  applyTheme();
  const onOsChange = () => {
    if (getThemePref() === 'system') applyTheme('system');
  };
  if (media?.addEventListener) media.addEventListener('change', onOsChange);
  else if (media?.addListener) media.addListener(onOsChange);
  // Another tab changed the choice.
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY || e.key === null) applyTheme();
  });
};
