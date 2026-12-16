import { useState, useEffect } from 'react';
import { FaDownload, FaTimes, FaShareSquare } from 'react-icons/fa';
import { subscribeUpdate } from '../../../pwa/registerSW';

// Install card (#10):
// - shown after 30 s on the site or after the first tap/key, not on first paint;
// - "dismiss" is remembered for 30 days (localStorage; blocked storage → the
//   card simply shows again next time);
// - hidden when running installed, after `appinstalled`, and while the
//   "new version" bar is on screen (the two never stack);
// - iOS (iPadOS included) gets the "Add to Home Screen" hint only in Safari,
//   the browser that can do it.
const DISMISS_KEY = 'hisabify:install-dismissed';
const DISMISS_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const SHOW_AFTER_MS = 30 * 1000;

const dismissedRecently = () => {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY)) || 0;
    return Date.now() - at < DISMISS_FOR_MS;
  } catch {
    return false;
  }
};

const rememberDismiss = () => {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage blocked */ }
};

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const isIOSSafari = () => {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
};

export const PWAInstallPrompt = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [eligible, setEligible] = useState(false);
  const [ready, setReady] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [isIOS] = useState(isIOSSafari);

  useEffect(() => subscribeUpdate(setUpdateReady), []);

  useEffect(() => {
    if (isStandalone() || dismissedRecently()) return undefined;
    if (isIOS) setEligible(true);

    const onBeforeInstall = (e) => {
      e.preventDefault(); // no automatic browser banner; our card instead
      setDeferredPrompt(e);
      setEligible(true);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setEligible(false);
    };

    // Show after a while or after the first interaction, whichever comes first.
    const timer = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    const onAction = () => setReady(true);
    window.addEventListener('pointerdown', onAction, { once: true });
    window.addEventListener('keydown', onAction, { once: true });
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', onAction);
      window.removeEventListener('keydown', onAction);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [isIOS]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') setEligible(false);
    setDeferredPrompt(null);
  };

  const dismiss = () => {
    rememberDismiss();
    setEligible(false);
  };

  if (!eligible || !ready || updateReady) return null;
  if (!isIOS && !deferredPrompt) return null;

  return (
    <div className="fixed bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 animate-slideUp">
      <div className="bg-[var(--surface-1)] border border-[var(--border)] rounded-2xl p-4 shadow-[var(--shadow-floating)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="w-10 h-10 rounded-xl shrink-0 shadow-md" />
          <div>
            <h4 className="text-xs font-bold text-[var(--text-primary)]">Install HisabiFY App</h4>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {isIOS
                ? "Tap Share ↗ and 'Add to Home Screen'"
                : 'Get quick access from your home screen'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isIOS && deferredPrompt && (
            <button
              onClick={handleInstallClick}
              className="px-3 py-1.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
            >
              <FaDownload className="w-3 h-3" /> Install
            </button>
          )}
          {isIOS && (
            <span className="px-2.5 py-1 bg-[var(--brand-light)] text-[var(--brand)] text-[11px] font-bold rounded-lg flex items-center gap-1">
              <FaShareSquare className="w-3 h-3" /> Share
            </span>
          )}
          <button
            onClick={dismiss}
            className="w-7 h-7 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)] flex items-center justify-center transition-colors"
            aria-label="Dismiss"
          >
            <FaTimes className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default PWAInstallPrompt;
