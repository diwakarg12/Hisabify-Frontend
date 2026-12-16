import { useEffect, useState } from 'react';
import { FaSyncAlt } from 'react-icons/fa';
import { applyUpdate, subscribeUpdate } from '../../../pwa/registerSW';

// "A new version is ready" bar (#10). Shown when a new service worker waits.
// Reload applies it; Later hides the bar for this page session (the new
// version then starts the next time the app is fully closed and opened).
const UpdatePrompt = () => {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => subscribeUpdate(setReady), []);

  if (!ready || dismissed) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-[60] animate-slideUp"
    >
      <div className="bg-[var(--surface-1)] border border-[var(--border)] rounded-2xl p-4 shadow-[var(--shadow-floating)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--brand-light)] text-[var(--brand)] flex items-center justify-center shrink-0">
            <FaSyncAlt className="w-4 h-4" />
          </div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            A new version of Hisabify is ready.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={applying}
            onClick={() => {
              setApplying(true);
              applyUpdate();
            }}
            className="px-3 py-1.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm transition-all"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-2)] text-xs font-semibold rounded-xl transition-colors"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
};

export default UpdatePrompt;
