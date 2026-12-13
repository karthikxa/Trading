import type { DhanSession } from './session';
import { getCachedSession } from './autologin';
import { runDhanJournalBackfillNow } from './journal-backfill';

const g = globalThis as unknown as {
  __dhanServerOrderFeedStarted?: boolean;
  __dhanServerOrderFeedSession?: DhanSession | null;
  __dhanServerOrderFeedSocket?: WebSocket | null;
};
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;

function queueJournalSync(session: DhanSession) {
  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void runDhanJournalBackfillNow(session);
  }, 1500);
}

function connect(session: DhanSession) {
  const existing = g.__dhanServerOrderFeedSocket;
  if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) return;
  try {
    const socket = new WebSocket('wss://api-order-update.dhan.co');
    g.__dhanServerOrderFeedSocket = socket;
    socket.onopen = () => {
      socket.send(JSON.stringify({
        LoginReq: { MsgCode: 42, ClientId: String(session.clientId), Token: String(session.accessToken) },
        UserType: 'SELF',
      }));
      console.info('[DhanServerOrderFeed] connected; journal sync is event-driven');
    };
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      try {
        const message = JSON.parse(event.data);
        const payload = message?.Payload;
        if (message?.Type === 'order_alert' && payload?.orderStatus === 'TRADED') {
          queueJournalSync(session);
        }
      } catch {
        // Ignore heartbeat/non-JSON frames.
      }
    };
    socket.onerror = () => socket.close();
    socket.onclose = () => {
      if (g.__dhanServerOrderFeedSocket === socket) g.__dhanServerOrderFeedSocket = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        const latest = g.__dhanServerOrderFeedSession || getCachedSession(session.scopeKey);
        if (latest) connect(latest);
      }, 5000);
    };
  } catch {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => connect(g.__dhanServerOrderFeedSession || session), 5000);
  }
}

export function startDhanServerOrderFeed(session?: DhanSession): void {
  if (session) g.__dhanServerOrderFeedSession = session;
  if (g.__dhanServerOrderFeedStarted) {
    if (session) connect(session);
    return;
  }
  g.__dhanServerOrderFeedStarted = true;
  const active = session || g.__dhanServerOrderFeedSession || getCachedSession();
  if (active && typeof WebSocket !== 'undefined') connect(active);
}
