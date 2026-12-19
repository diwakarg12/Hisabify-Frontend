import { useEffect, useRef } from 'react';

// Live-update signals (#13). The server sends only a kind and an id:
//   { t: 'notif' }               a notification was made for me
//   { t: 'invite' }              an invitation to me was sent or withdrawn
//   { t: 'group', id }           something in this group changed
//   { t: 'lb' }                  a shared Lend & Borrow record changed
// plus { t: 'resync' }, made here when the connection (re)starts: signals may
// have been missed, so every listener refreshes.
// Listeners fetch the real data from the API themselves.

const listeners = new Set();

export const emitSignal = (signal) => {
  for (const fn of [...listeners]) {
    try {
      fn(signal);
    } catch (error) {
      console.error('Signal listener failed:', error);
    }
  }
};

export const onSignal = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Calls handler(signal) for each signal while the component is mounted.
// The latest handler is always used.
export const useSignal = (handler) => {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => onSignal((s) => ref.current(s)), []);
};
