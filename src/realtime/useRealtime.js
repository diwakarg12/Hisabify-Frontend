import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { api } from '../api/client';
import { createPusherSocket, pusherUrl } from './pusherSocket';
import { emitSignal, onSignal } from './signals';
import { setLive, fetchNotificationCounts } from '../redux/notificationSlice';

// Live updates for the logged-in user (#13). Mounted once (RoutesConfig).
// - Asks the API whether live updates are set up; if not, nothing happens and
//   the app keeps polling as before.
// - Opens the Pusher connection, closes it on logout / session end, and after
//   the tab has been hidden for 5 minutes (reopened when shown again).
// - Every signal goes to the signal bus; the badges refresh here.
const HIDDEN_CLOSE_MS = 5 * 60 * 1000;

export default function useRealtime() {
  const dispatch = useDispatch();
  const userId = useSelector((state) => (state.auth.isAuthenticated ? state.auth.user?._id : null));

  // Badges follow notif / invite signals, and a fresh connection (resync).
  useEffect(() => {
    if (!userId) return undefined;
    return onSignal((s) => {
      if (s.t === 'notif' || s.t === 'invite' || s.t === 'resync') dispatch(fetchNotificationCounts());
    });
  }, [dispatch, userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let stopped = false;
    let socket = null;
    let config = null;
    let hiddenTimer = null;

    const channel = `private-user-${userId}`;
    const start = () => {
      if (stopped || socket || !config || document.visibilityState === 'hidden') return;
      socket = createPusherSocket({
        url: pusherUrl(config),
        channel,
        authorize: async (socketId, channelName) => {
          const res = await api.post(
            '/realtime/auth',
            { socket_id: socketId, channel_name: channelName },
            { background: true },
          );
          return res.auth;
        },
        onSignal: (s) => {
          if (s && typeof s.t === 'string') emitSignal(s);
        },
        onState: (state) => {
          const up = state === 'connected';
          dispatch(setLive(up));
          // Signals may have been missed while not connected.
          if (up) emitSignal({ t: 'resync' });
        },
      });
    };
    const stop = () => {
      socket?.close();
      socket = null;
      dispatch(setLive(false));
    };

    const onVisibility = () => {
      clearTimeout(hiddenTimer);
      if (document.visibilityState === 'hidden') {
        hiddenTimer = setTimeout(stop, HIDDEN_CLOSE_MS);
      } else {
        start();
      }
    };

    (async () => {
      try {
        const cfg = await api.get('/realtime/config', { background: true });
        if (stopped || !cfg?.enabled || !cfg.key) return;
        config = cfg;
        start();
      } catch {
        // No live updates this session; polling carries on.
      }
    })();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      clearTimeout(hiddenTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [dispatch, userId]);
}
