import { useEffect, useRef } from 'react';

// Runs fn now and then every intervalMs, but only while the tab is visible (#9).
// - Hidden tab (another tab, phone screen off, PWA in the background): the
//   timer stops.
// - Visible again, or back online: fn runs at once if the last run is older
//   than intervalMs, then the timer resumes.
// - A run never starts while the previous one is still going.
// - Stops on unmount and while `enabled` is false.
// fn may return a promise. The latest fn is always used (no restart needed
// when it changes); a change of `resetKey` starts over with an immediate run.
export default function usePolling(fn, intervalMs, { enabled = true, resetKey = null } = {}) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;

    let timer = null;
    let running = false;
    let lastRun = 0;
    let stopped = false;

    const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };

    const schedule = (delay) => {
      clear();
      if (stopped || !isVisible()) return;
      timer = setTimeout(tick, Math.max(0, delay));
    };

    async function tick() {
      timer = null;
      if (stopped || !isVisible()) return;
      if (running) return schedule(intervalMs);
      running = true;
      lastRun = Date.now();
      try {
        await fnRef.current();
      } catch {
        // The caller handles its own errors; polling carries on.
      } finally {
        running = false;
      }
      schedule(intervalMs);
    }

    const resume = () => {
      if (!isVisible()) {
        clear();
        return;
      }
      const since = Date.now() - lastRun;
      schedule(since >= intervalMs ? 0 : intervalMs - since);
    };

    tick();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);

    return () => {
      stopped = true;
      clear();
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [enabled, intervalMs, resetKey]);
}
