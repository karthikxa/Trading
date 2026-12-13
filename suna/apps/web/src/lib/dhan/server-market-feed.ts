import type { DhanSession } from './session';
import { getCachedSession } from './autologin';
import { saveDhanDashboardSnapshot } from './db';

const DHAN_FEED_URL = 'wss://api-feed.dhan.co';
const DHAN_API_URL = 'https://api.dhan.co/v2';

type Position = Record<string, any>;
type FeedGlobal = {
  __dhanServerFeedStarted?: boolean;
  __dhanServerFeedSession?: DhanSession | null;
  __dhanServerFeedSocket?: WebSocket | null;
};

const g = globalThis as unknown as FeedGlobal;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let funds: Record<string, unknown> | null = null;
let positions: Position[] = [];

function headers(session: DhanSession): Record<string, string> {
  return {
    'client-id': session.clientId,
    'access-token': session.accessToken,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

async function fetchJson(session: DhanSession, path: string): Promise<any> {
  const response = await fetch(`${DHAN_API_URL}${path}`, { headers: headers(session), cache: 'no-store' });
  if (!response.ok) throw new Error(`Dhan ${path} failed (${response.status})`);
  return response.json().catch(() => null);
}

function summary() {
  const realizedProfit = positions.reduce((sum, position) => sum + (Number(position.realizedProfit) || 0), 0);
  const unrealizedProfit = positions.reduce((sum, position) => sum + (Number(position.unrealizedProfit) || 0), 0);
  return {
    realizedProfit: Number(realizedProfit.toFixed(2)),
    unrealizedProfit: Number(unrealizedProfit.toFixed(2)),
    totalDayPnl: Number((realizedProfit + unrealizedProfit).toFixed(2)),
    positionsCount: positions.length,
    openPositionsCount: positions.filter((position) => Number(position.netQty || 0) !== 0).length,
    lastUpdated: new Date().toISOString(),
  };
}

function persistSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const s = g.__dhanServerFeedSession;
    void saveDhanDashboardSnapshot(
      {
        projectId: s?.projectId || 'trading',
        userId: s?.userId,
        connectionId: s?.connectionId,
      },
      { funds, positions, summary: summary() },
    );
  }, 2000);
}

function applyTick(securityId: number, ltp: number) {
  let changed = false;
  positions = positions.map((position) => {
    if (String(position.securityId) !== String(securityId)) return position;
    changed = true;
    const netQty = Number(position.netQty || 0);
    const buyAvg = Number(position.buyAvg || position.costPrice || 0);
    const sellAvg = Number(position.sellAvg || 0);
    const unrealizedProfit = netQty >= 0
      ? (ltp - buyAvg) * netQty
      : (sellAvg - ltp) * Math.abs(netQty);
    return { ...position, lastTradedPrice: ltp, unrealizedProfit: Number(unrealizedProfit.toFixed(2)) };
  });
  if (changed) persistSoon();
}

function parseTick(data: ArrayBuffer) {
  if (data.byteLength < 16) return;
  const view = new DataView(data);
  // Dhan v2: response code at 0, segment at 3, security id at 4..7.
  if (view.getUint8(0) !== 2) return;
  const securityId = view.getInt32(4, true);
  const ltp = view.getFloat32(8, true);
  if (Number.isFinite(ltp)) applyTick(securityId, ltp);
}

async function connect(session: DhanSession): Promise<void> {
  const existing = g.__dhanServerFeedSocket;
  if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) return;
  try {
    const [fundsResponse, positionsResponse] = await Promise.all([
      fetchJson(session, '/fundlimit'),
      fetchJson(session, '/positions'),
    ]);
    funds = fundsResponse?.data && !Array.isArray(fundsResponse.data) ? fundsResponse.data : funds;
    positions = Array.isArray(positionsResponse?.data) ? positionsResponse.data : positions;
    persistSoon();

    const socket = new WebSocket(
      `${DHAN_FEED_URL}?version=2&token=${encodeURIComponent(session.accessToken)}&clientId=${encodeURIComponent(session.clientId)}&authType=2`,
    );
    g.__dhanServerFeedSocket = socket;
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      const instruments = positions
        .filter((position) => position.securityId)
        .map((position) => ({
          ExchangeSegment: position.exchangeSegment || 'NSE_EQ',
          SecurityId: String(position.securityId),
        }));
      for (let index = 0; index < instruments.length; index += 100) {
        const batch = instruments.slice(index, index + 100);
        socket.send(JSON.stringify({ RequestCode: 15, InstrumentCount: batch.length, InstrumentList: batch }));
      }
      console.info(`[DhanServerFeed] connected; streaming ${instruments.length} positions without REST polling`);
    };
    socket.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) parseTick(event.data);
    };
    socket.onerror = () => socket.close();
    socket.onclose = () => {
      if (g.__dhanServerFeedSocket === socket) g.__dhanServerFeedSocket = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        const latest = g.__dhanServerFeedSession || getCachedSession(session.scopeKey);
        if (latest) void connect(latest);
      }, 5000);
    };
  } catch (error) {
    console.warn('[DhanServerFeed] connection attempt failed:', error instanceof Error ? error.message : error);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      const latest = g.__dhanServerFeedSession || getCachedSession(session.scopeKey);
      if (latest) void connect(latest);
    }, 5000);
  }
}

export function startDhanServerFeed(session?: DhanSession): void {
  if (session) g.__dhanServerFeedSession = session;
  if (g.__dhanServerFeedStarted) {
    if (session) void connect(session);
    return;
  }
  g.__dhanServerFeedStarted = true;
  const active = session || g.__dhanServerFeedSession || getCachedSession();
  if (active && typeof WebSocket !== 'undefined') void connect(active);
}
