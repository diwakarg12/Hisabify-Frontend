import { useEffect, useState } from 'react';
import { useStore } from 'react-redux';
import { checkAuth } from '../../../redux/authSlice';

// Thin "You're offline" bar (#10). When the connection returns and the first
// session check had failed (the "Can't reach Hisabify" screen), the check runs
// again by itself instead of waiting for the Retry button.
const OfflineBar = () => {
  const store = useStore();
  const [online, setOnline] = useState(() => navigator.onLine !== false);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      if (store.getState().auth.sessionStatus === 'offline') store.dispatch(checkAuth());
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [store]);

  if (online) return null;

  return (
    <div
      role="status"
      className="fixed top-0 inset-x-0 z-[70] bg-amber-500 text-white text-xs font-semibold text-center px-3 pb-1 shadow"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.25rem)' }}
    >
      You&apos;re offline. Changes can&apos;t be saved until you&apos;re back online.
    </div>
  );
};

export default OfflineBar;
