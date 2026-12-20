import { lazy } from 'react';

// Code is split into chunks that load when needed (#9). After a deploy, the
// old chunk files are gone, so a tab opened before the deploy can fail to load
// one. Then the page reloads once to pick up the new version. Guard against a
// reload loop: at most one automatic reload per RELOAD_WINDOW_MS (the time is
// kept in sessionStorage, so it survives the reload). If the chunk still fails
// within that window, the error goes to ChunkErrorBoundary, which shows a
// "Reload" message. The guard is time-based on purpose: another chunk loading
// fine after the reload must not re-arm it.
const RELOAD_FLAG = 'hisabify:chunk-reload';
const RELOAD_WINDOW_MS = 30000;

const readFlag = () => {
  try {
    return sessionStorage.getItem(RELOAD_FLAG);
  } catch {
    return null;
  }
};
const writeFlag = (value) => {
  try {
    if (value === null) sessionStorage.removeItem(RELOAD_FLAG);
    else sessionStorage.setItem(RELOAD_FLAG, value);
  } catch {
    // Storage blocked: then readFlag can't confirm the write, and no
    // automatic reload happens (no loop guard without storage).
  }
};

// The "Reload" button clears the guard, so a later failure may reload again.
export const clearChunkReloadFlag = () => writeFlag(null);

export const loadWithRetry = (load) =>
  load().catch((error) => {
    const last = Number(readFlag()) || 0;
    if (Date.now() - last > RELOAD_WINDOW_MS) {
      const stamp = String(Date.now());
      writeFlag(stamp);
      if (readFlag() === stamp) {
        window.location.reload();
        // Never resolves: the page is reloading.
        return new Promise(() => {});
      }
    }
    throw error;
  });

export const lazyWithRetry = (load) => lazy(() => loadWithRetry(load));

// Fetch a chunk ahead of time while the browser is idle (errors ignored; the
// real load retries).
export const prefetch = (...loaders) => {
  const run = () => loaders.forEach((load) => load().catch(() => {}));
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
};
