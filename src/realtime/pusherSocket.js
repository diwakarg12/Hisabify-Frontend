// A small Pusher Channels client (#13), protocol 7, on the browser's WebSocket.
// No SDK (npm install is blocked by the proxy). It subscribes to one private
// channel and hands every 'signal' event to onSignal. If anything goes wrong
// it reconnects with backoff; the app's polling keeps data correct meanwhile.
//
// createPusherSocket({ url, channel, authorize, onSignal, onState }) → { close() }
//   authorize(socketId, channel) → Promise<auth string>
//   onState('connected' | 'disconnected')

const PONG_TIMEOUT_MS = 30000;
const MIN_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

export const pusherUrl = ({ key, cluster, wsUrl }) =>
  `${wsUrl || `wss://ws-${cluster}.pusher.com:443`}/app/${encodeURIComponent(key)}?protocol=7&client=hisabify&version=1.0&flash=false`;

const parseData = (data) => {
  if (typeof data !== 'string') return data || {};
  try {
    return JSON.parse(data);
  } catch {
    return {};
  }
};

export const createPusherSocket = ({ url, channel, authorize, onSignal, onState }) => {
  let ws = null;
  let closed = false;
  let connected = false;
  let attempt = 0;
  let reconnectTimer = null;
  let activityTimer = null;
  let pongTimer = null;
  let activityTimeoutMs = 120000;

  const setConnected = (value) => {
    if (connected === value) return;
    connected = value;
    onState?.(value ? 'connected' : 'disconnected');
  };

  const clearTimers = () => {
    clearTimeout(activityTimer);
    clearTimeout(pongTimer);
    activityTimer = null;
    pongTimer = null;
  };

  const send = (event, data = {}) => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event, data }));
  };

  // After a quiet period, ping; no pong in time means the link is dead.
  const resetActivity = () => {
    clearTimers();
    activityTimer = setTimeout(() => {
      send('pusher:ping');
      pongTimer = setTimeout(() => ws?.close(4201, 'pong timeout'), PONG_TIMEOUT_MS);
    }, activityTimeoutMs);
  };

  const scheduleReconnect = (immediate = false) => {
    if (closed || reconnectTimer) return;
    const base = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt);
    const delay = immediate ? 0 : base / 2 + Math.random() * (base / 2);
    attempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      open();
    }, delay);
  };

  const subscribe = async (socketId) => {
    try {
      const auth = await authorize(socketId, channel);
      if (closed) return;
      send('pusher:subscribe', { channel, auth });
    } catch {
      // Not allowed or the API is down: try again later from scratch.
      ws?.close(4100, 'auth failed');
    }
  };

  const handleMessage = (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    resetActivity();
    switch (msg.event) {
      case 'pusher:connection_established': {
        const data = parseData(msg.data);
        if (data.activity_timeout) activityTimeoutMs = Math.min(data.activity_timeout, 120) * 1000;
        resetActivity();
        subscribe(data.socket_id);
        break;
      }
      case 'pusher_internal:subscription_succeeded':
        if (msg.channel === channel) {
          attempt = 0;
          setConnected(true);
        }
        break;
      case 'pusher:ping':
        send('pusher:pong');
        break;
      case 'pusher:error': {
        // 4000–4099: don't retry (wrong key, app disabled …).
        const code = parseData(msg.data)?.code;
        if (code >= 4000 && code < 4100) close();
        break;
      }
      case 'signal':
        if (msg.channel === channel) onSignal?.(parseData(msg.data));
        break;
      default:
        break;
    }
  };

  function open() {
    if (closed) return;
    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }
    ws.onmessage = (e) => handleMessage(e.data);
    ws.onclose = (e) => {
      ws = null;
      clearTimers();
      setConnected(false);
      if (closed) return;
      // 4000–4099: give up; 4200–4299: reconnect at once; anything else: backoff.
      if (e.code >= 4000 && e.code < 4100) return;
      scheduleReconnect(e.code >= 4200 && e.code < 4300);
    };
    ws.onerror = () => {
      // onclose follows and handles it.
    };
  }

  function close() {
    closed = true;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    clearTimers();
    if (ws) {
      ws.onclose = null;
      ws.close(1000, 'bye');
      ws = null;
    }
    setConnected(false);
  }

  open();
  return { close };
};
