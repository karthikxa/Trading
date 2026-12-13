import { NextRequest, NextResponse } from 'next/server';
import { DHAN_CONN_ID_COOKIE, resolveDhanCallerScope } from '@/lib/auth/caller';
import { clearSession, getSession } from '@/lib/dhan/session';
import {
  autoLogin,
  getAutoLoginState,
  getCachedSession,
  setCachedSession,
} from '@/lib/dhan/autologin';

const DHAN_BASE_URL = 'https://api.dhan.co/v2';
const MAX_CACHE_ENTRIES = 256;

// ── In-Memory Smart Cache & Quota Guard ──────────────────────────────────────
interface CacheEntry {
  data: any;
  summary?: any;
  status: number;
  ok: boolean;
  timestamp: number;
}

const serverDhanCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<{ data: any; summary?: any; status: number; ok: boolean }>>();

function setServerDhanCache(key: string, entry: CacheEntry): void {
  if (serverDhanCache.has(key)) {
    serverDhanCache.delete(key);
  }
  while (serverDhanCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = serverDhanCache.keys().next().value;
    if (oldest === undefined) break;
    serverDhanCache.delete(oldest);
  }
  serverDhanCache.set(key, entry);
}

// Sliding window rate-limit tracker to protect daily Dhan API quota
let callTimestamps: number[] = [];
const MAX_CALLS_PER_MINUTE = 180; // Dhan safe ceiling (under 250/min limit)
const MAX_DAILY_CALLS = 24500; // Daily quota safety ceiling (under Dhan's 25,000 limit)

let dailyCallCount = 0;
let dailyCallDate = new Date().toISOString().slice(0, 10);

function isQuotaSafe(): boolean {
  const now = Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);
  if (todayStr !== dailyCallDate) {
    dailyCallDate = todayStr;
    dailyCallCount = 0;
  }
  if (dailyCallCount >= MAX_DAILY_CALLS) {
    return false;
  }
  callTimestamps = callTimestamps.filter((t) => now - t < 60000);
  return callTimestamps.length < MAX_CALLS_PER_MINUTE;
}

function recordDhanCall(): void {
  const todayStr = new Date().toISOString().slice(0, 10);
  if (todayStr !== dailyCallDate) {
    dailyCallDate = todayStr;
    dailyCallCount = 0;
  }
  dailyCallCount++;
  callTimestamps.push(Date.now());
}

// Micro-TTL per endpoint: balances 0ms speed with real-time freshness & quota protection
const CACHE_TTL_MS: Record<string, number> = {
  positions: 600,
  funds: 2500,
  fundlimit: 2500,
  orders: 1500,
  trades: 4000,
  all_trades: 180000,
  past_trades: 180000,
  holdings: 60000,
  profile: 300000,
};

const ACTION_ALLOWLIST = new Set([
  'funds',
  'fundlimit',
  'profile',
  'positions',
  'holdings',
  'orders',
  'trades',
  'all_trades',
  'past_trades',
]);

function buildDhanHeaders(clientId: string, accessToken: string) {
  return {
    'client-id': clientId,
    'access-token': accessToken,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export async function GET(req: NextRequest) {
  const startTime = Date.now();
  try {
    const { searchParams } = new URL(req.url);
    const rawAction = searchParams.get('path') || searchParams.get('action') || 'funds';
    const action = rawAction === 'fundlimit' ? 'funds' : rawAction;
    if (!ACTION_ALLOWLIST.has(rawAction)) {
      return NextResponse.json({ ok: false, error: 'path not allowed' }, { status: 400 });
    }

    const forceFresh = searchParams.get('force') === 'true';

    const scope = await resolveDhanCallerScope(req, { mintIfMissing: true });
    const session =
      (await getSession(scope)) ??
      getCachedSession(scope.scopeKey) ??
      (await autoLogin({ scope, req }));
    if (!session) {
      const autoState = getAutoLoginState(scope.scopeKey);
      return NextResponse.json(
        {
          ok: false,
          error: 'not connected',
          status: 401,
          detail: autoState.lastError,
          retryInSeconds: autoState.cooldownSecondsLeft,
        },
        { status: 401 }
      );
    }

    const cacheKey = `${scope.scopeKey}_${session.clientId}_${action}_${searchParams.get('from') || ''}_${searchParams.get('to') || ''}_${searchParams.get('page') || ''}`;
    const cached = serverDhanCache.get(cacheKey);
    const ttl = CACHE_TTL_MS[action] || 10000;

    if (cached && !forceFresh && (Date.now() - cached.timestamp < ttl || !isQuotaSafe())) {
      setServerDhanCache(cacheKey, cached);
      return NextResponse.json(
        {
          ok: cached.ok,
          action,
          status: cached.status,
          data: cached.data,
          summary: cached.summary,
          cached: true,
          latencyMs: Date.now() - startTime,
          quotaRemaining: Math.max(0, MAX_CALLS_PER_MINUTE - callTimestamps.length),
        },
        {
          headers: {
            'X-Dhan-Cache': 'HIT',
            'X-Dhan-Latency': `${Date.now() - startTime}ms`,
          },
        }
      );
    }

    if (inFlightRequests.has(cacheKey)) {
      const inFlight = await inFlightRequests.get(cacheKey)!;
      return NextResponse.json(
        {
          ok: inFlight.ok,
          action,
          status: inFlight.status,
          data: inFlight.data,
          summary: inFlight.summary,
          cached: true,
          latencyMs: Date.now() - startTime,
        },
        { status: inFlight.status === 401 ? 401 : 200 }
      );
    }

    const fetchPromise = (async () => {
      const headers = buildDhanHeaders(session.clientId, session.accessToken);
      let endpoint = `${DHAN_BASE_URL}/fundlimit`;

      if (action === 'profile') {
        endpoint = `${DHAN_BASE_URL}/profile`;
      } else if (action === 'positions') {
        endpoint = `${DHAN_BASE_URL}/positions`;
      } else if (action === 'holdings') {
        endpoint = `${DHAN_BASE_URL}/holdings`;
      } else if (action === 'orders') {
        endpoint = `${DHAN_BASE_URL}/orders`;
      } else if (action === 'trades' || action === 'all_trades' || action === 'past_trades') {
        const fromDate = searchParams.get('from') || searchParams.get('fromDate') || '2026-01-01';
        const toDate = searchParams.get('to') || searchParams.get('toDate') || new Date().toISOString().split('T')[0];
        const page = searchParams.get('page');

        if (action === 'all_trades' || action === 'past_trades') {
          recordDhanCall();
          const allExecutions: any[] = [];
          const seen = new Set<string>();

          try {
            const todayRes = await fetch(`${DHAN_BASE_URL}/trades`, { headers, cache: 'no-store' });
            if (todayRes.status === 401) {
              return { ok: false, status: 401, data: { errorCode: 'DH-901', errorMessage: 'Session expired' }, summary: undefined };
            }
            const todayData = await todayRes.json().catch(() => []);
            if (Array.isArray(todayData)) {
              for (const t of todayData) {
                const key = `${t.orderId}_${t.exchangeTradeId}_${t.exchangeTime}`;
                if (!seen.has(key)) {
                  seen.add(key);
                  allExecutions.push(t);
                }
              }
            }
          } catch {}

          for (let p = 0; p < 5; p++) {
            if (!isQuotaSafe()) break;
            try {
              recordDhanCall();
              const pageRes = await fetch(`${DHAN_BASE_URL}/trades/${fromDate}/${toDate}/${p}`, {
                headers,
                cache: 'no-store',
              });
              const pageData = await pageRes.json().catch(() => []);
              if (!Array.isArray(pageData) || pageData.length === 0) break;

              let addedCount = 0;
              for (const t of pageData) {
                const key = `${t.orderId}_${t.exchangeTradeId}_${t.exchangeTime}`;
                if (!seen.has(key)) {
                  seen.add(key);
                  allExecutions.push(t);
                  addedCount++;
                }
              }
              if (pageData.length < 10 || addedCount === 0) break;
            } catch {
              break;
            }
          }

          return {
            ok: true,
            status: 200,
            data: allExecutions,
            summary: undefined,
          };
        } else if (searchParams.get('from') || searchParams.get('fromDate') || page) {
          endpoint = `${DHAN_BASE_URL}/trades/${fromDate}/${toDate}/${page || '0'}`;
        } else {
          endpoint = `${DHAN_BASE_URL}/trades`;
        }
      }

      recordDhanCall();
      const res = await fetch(endpoint, { headers, cache: 'no-store' });
      const rawText = await res.text().catch(() => '');
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      // Auto-heal once if session token rejected upstream (no loop!)
      if (res.status === 401 || data?.errorCode === 'DH-901') {
        await clearSession(false, scope);
        setCachedSession(null, scope.scopeKey);
        return {
          ok: false,
          status: 401,
          data,
          summary: undefined,
        };
      }

      if (action === 'funds' && data && typeof data === 'object' && !Array.isArray(data)) {
        const cashVal = Number(data.availabelBalance || data.sodLimit || data.availableBalance || 0);
        if (cashVal > 0 && (data.availabelBalance === 0 || data.availabelBalance == null)) {
          data.availabelBalance = cashVal;
        }
      }

      let summary: any = undefined;
      if (action === 'positions' && Array.isArray(data)) {
        const realizedProfit = Number(
          data.reduce((acc, p) => acc + (Number(p.realizedProfit) || 0), 0).toFixed(2)
        );
        const unrealizedProfit = Number(
          data.reduce((acc, p) => acc + (Number(p.unrealizedProfit) || 0), 0).toFixed(2)
        );
        const totalDayPnl = Number((realizedProfit + unrealizedProfit).toFixed(2));
        const openPositionsCount = data.filter((p) => Number(p.netQty || 0) !== 0).length;

        summary = {
          realizedProfit,
          unrealizedProfit,
          totalDayPnl,
          positionsCount: data.length,
          openPositionsCount,
          lastUpdated: new Date().toISOString(),
        };
      }

      return {
        ok: res.ok,
        status: res.status,
        data,
        summary,
      };
    })();

    inFlightRequests.set(cacheKey, fetchPromise);
    let result: { data: any; summary?: any; status: number; ok: boolean };
    try {
      result = await fetchPromise;
    } finally {
      inFlightRequests.delete(cacheKey);
    }

    if (result.status === 401) {
      serverDhanCache.delete(cacheKey);
      return NextResponse.json(
        {
          ok: false,
          action,
          status: 401,
          data: result.data,
          error: 'DhanHQ session expired. Please reconnect.',
        },
        { status: 401 }
      );
    }

    if (result.ok) {
      setServerDhanCache(cacheKey, {
        ...result,
        timestamp: Date.now(),
      });
    }

    const jsonRes = NextResponse.json({
      ok: result.ok,
      action,
      status: result.status,
      data: result.data,
      summary: result.summary,
      cached: false,
      latencyMs: Date.now() - startTime,
      quotaRemaining: Math.max(0, MAX_CALLS_PER_MINUTE - callTimestamps.length),
    });
    if (scope.mintConnId) {
      jsonRes.cookies.set(DHAN_CONN_ID_COOKIE, scope.mintConnId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return jsonRes;
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to fetch Dhan data' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action') || 'orders';
    const body = await req.json().catch(() => ({}));

    const scope = await resolveDhanCallerScope(req, { mintIfMissing: true });
    const session =
      (await getSession(scope)) ??
      getCachedSession(scope.scopeKey) ??
      (await autoLogin({ scope, req }));
    if (!session) {
      const autoState = getAutoLoginState(scope.scopeKey);
      return NextResponse.json(
        {
          ok: false,
          error: 'not connected',
          status: 401,
          detail: autoState.lastError,
          retryInSeconds: autoState.cooldownSecondsLeft,
        },
        { status: 401 }
      );
    }

    const headers = buildDhanHeaders(session.clientId, session.accessToken);
    let endpoint = `${DHAN_BASE_URL}/orders`;

    if (action === 'kill_switch') {
      endpoint = `${DHAN_BASE_URL}/tradercontrols/killswitch`;
    } else if (action === 'cancel_order') {
      const orderId = body.orderId || searchParams.get('orderId');
      endpoint = `${DHAN_BASE_URL}/orders/${orderId}`;
    } else if (action === 'intraday_charts') {
      endpoint = `${DHAN_BASE_URL}/charts/intraday`;
    } else if (action === 'historical_charts') {
      endpoint = `${DHAN_BASE_URL}/charts/historical`;
    }

    recordDhanCall();
    if (serverDhanCache.size > MAX_CACHE_ENTRIES) {
      const now = Date.now();
      for (const [k, v] of serverDhanCache.entries()) {
        if (now - v.timestamp > 300_000) serverDhanCache.delete(k);
      }
      while (serverDhanCache.size > MAX_CACHE_ENTRIES) {
        const oldest = serverDhanCache.keys().next().value;
        if (oldest === undefined) break;
        serverDhanCache.delete(oldest);
      }
    }
    const res = await fetch(endpoint, {
      method: action === 'cancel_order' ? 'DELETE' : 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });

    const data = await res.json().catch(() => ({}));

    if ((action === 'intraday_charts' || action === 'historical_charts') && !res.ok && body?.symbol) {
      const symClean = String(body.symbol)
        .trim()
        .toUpperCase()
        .replace(/^(NSE|BSE|NFO|MCX):/, '')
        .replace(/-(EQ|BE|BL|SM|BZ)$/, '');
      const SYMBOL_ALIASES: Record<string, string> = {
        'CENTRAL BANK OF INDIA': 'CENTRALBK',
        'INDIAN OVERSEAS BANK': 'IOB',
        'VODAFONE IDEA': 'IDEA',
        NIFTY: '^NSEI',
        'NIFTY 50': '^NSEI',
        BANKNIFTY: '^NSEBANK',
        SENSEX: '^BSESN',
      };
      const baseSym = SYMBOL_ALIASES[symClean] ?? symClean;
      const yahooSym = baseSym.startsWith('^') ? baseSym : `${baseSym}.NS`;
      const yfInterval =
        action === 'historical_charts'
          ? '1d'
          : body.interval === '60'
            ? '1h'
            : body.interval === '15'
              ? '15m'
              : '1m';
      const toEpoch = Math.floor(
        (body.toDate ? new Date(String(body.toDate).replace(' ', 'T') + (String(body.toDate).includes('T') || String(body.toDate).includes('+') ? '' : '+05:30')).getTime() : Date.now()) / 1000,
      );
      const fromEpoch = Math.floor(
        (body.fromDate ? new Date(String(body.fromDate).replace(' ', 'T') + (String(body.fromDate).includes('T') || String(body.fromDate).includes('+') ? '' : '+05:30')).getTime() : Date.now() - 7 * 86400_000) / 1000,
      );
      const tryYahoo = async (interval: string, p1: number, p2: number) => {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${interval}&period1=${p1}&period2=${p2}`;
        const yr = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(10_000),
        });
        if (!yr.ok) return null;
        const yj = await yr.json().catch(() => null);
        const r0 = yj?.chart?.result?.[0];
        const q = r0?.indicators?.quote?.[0];
        const ts = r0?.timestamp;
        if (!Array.isArray(ts) || !q || !Array.isArray(q.close)) return null;
        const open: number[] = [];
        const high: number[] = [];
        const low: number[] = [];
        const close: number[] = [];
        const volume: number[] = [];
        const timestamp: number[] = [];
        for (let i = 0; i < ts.length; i++) {
          if (q.open?.[i] == null || q.close?.[i] == null) continue;
          open.push(Number(q.open[i]));
          high.push(Number(q.high?.[i] ?? q.close[i]));
          low.push(Number(q.low?.[i] ?? q.close[i]));
          close.push(Number(q.close[i]));
          volume.push(Number(q.volume?.[i] ?? 0));
          timestamp.push(Number(ts[i]));
        }
        return close.length >= 2 ? { open, high, low, close, volume, timestamp } : null;
      };

      const p1 = Number.isFinite(fromEpoch) ? fromEpoch : Math.floor(Date.now() / 1000) - 7 * 86400;
      const p2 = Number.isFinite(toEpoch) ? toEpoch : Math.floor(Date.now() / 1000);
      const yData =
        (await tryYahoo(yfInterval, p1, p2)) ??
        (yfInterval !== '1d' ? await tryYahoo('1d', p2 - 180 * 86400, p2) : null);

      if (yData) {
        return NextResponse.json({
          ok: true,
          action,
          status: 200,
          source: 'yahoo',
          data: yData,
        });
      }
    }

    if (action !== 'intraday_charts' && action !== 'historical_charts') {
      serverDhanCache.delete(`${scope.scopeKey}_${session.clientId}_orders___`);
      serverDhanCache.delete(`${scope.scopeKey}_${session.clientId}_positions___`);
    }

    return NextResponse.json(
      {
        ok: res.ok,
        action,
        status: res.status,
        data,
      },
      { status: res.status === 401 ? 401 : 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to execute Dhan operation' },
      { status: 500 }
    );
  }
}
