// Service worker registration and the "new version" state (#10).
// - Production only. In dev, any worker left from earlier versions is removed,
//   so it can't serve stale files on localhost.
// - A new worker waits until the user taps "Reload" in the update bar
//   (UpdatePrompt), or until every tab of the app is closed. Never reloads by
//   itself: that could lose a half-filled form.
// - Installed apps stay open for days: check for a new version when the app is
//   shown again (at most every 15 min) and every 60 min while visible.

const RECHECK_ON_SHOW_MS = 15 * 60 * 1000;
const RECHECK_EVERY_MS = 60 * 60 * 1000;

let waitingWorker = null;
let userAccepted = false;
let reloading = false;
const listeners = new Set();

const setWaiting = (worker) => {
  waitingWorker = worker;
  listeners.forEach((fn) => fn(Boolean(worker)));
};

// fn(updateReady: boolean); called at once with the current state.
export const subscribeUpdate = (fn) => {
  listeners.add(fn);
  fn(Boolean(waitingWorker));
  return () => listeners.delete(fn);
};

export const applyUpdate = () => {
  if (!waitingWorker) {
    window.location.reload();
    return;
  }
  userAccepted = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
};

const watchRegistration = (registration) => {
  // Only an update if a worker already controls the page (not the first install).
  const offer = (worker) => {
    if (navigator.serviceWorker.controller) setWaiting(worker);
  };
  if (registration.waiting) offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.waiting === worker) offer(worker);
      if (worker.state === 'redundant' && waitingWorker === worker) setWaiting(null);
    });
  });

  let lastCheck = Date.now();
  const check = () => {
    lastCheck = Date.now();
    registration.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > RECHECK_ON_SHOW_MS) check();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') check();
  }, RECHECK_EVERY_MS);
};

export const registerSW = () => {
  if (!('serviceWorker' in navigator)) return;

  if (!import.meta.env.PROD) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => registrations.forEach((r) => r.unregister()))
      .catch(() => {});
    return;
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A new worker took over: after "Reload", load the new version once. If it
    // came from elsewhere (another tab, or the one-time switch from the old
    // worker), just drop the bar; this tab keeps running until it reloads.
    if (userAccepted && !reloading) {
      reloading = true;
      window.location.reload();
      return;
    }
    setWaiting(null);
  });

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then(watchRegistration)
      .catch(() => {});
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
};
