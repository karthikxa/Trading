import { dhanMarketFeed } from './dhanMarketFeedWs';

export interface TvBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

const SUPPORTED_RESOLUTIONS = ['1', '5', '15', '30', '60', 'D', 'W'];

const DEFAULT_SECURITY_IDS: Record<string, { securityId: string; segment: string }> = {
  RELIANCE: { securityId: '2885', segment: 'NSE_EQ' },
  HDFCBANK: { securityId: '1333', segment: 'NSE_EQ' },
  TCS: { securityId: '11536', segment: 'NSE_EQ' },
  INFY: { securityId: '1594', segment: 'NSE_EQ' },
  ICICIBANK: { securityId: '4963', segment: 'NSE_EQ' },
  SBIN: { securityId: '3045', segment: 'NSE_EQ' },
  NIFTY: { securityId: '13', segment: 'IDX_I' },
  BANKNIFTY: { securityId: '25', segment: 'IDX_I' },
};

function cleanTicker(raw: string): { exchange: string; symbol: string } {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.includes(':')) {
    const [ex, sym] = trimmed.split(':');
    return { exchange: ex || 'NSE', symbol: (sym || 'RELIANCE').replace(/-(EQ|BE)$/i, '') };
  }
  return { exchange: 'NSE', symbol: trimmed.replace(/-(EQ|BE)$/i, '') || 'RELIANCE' };
}

function resolutionToStepSec(resolution: string): number {
  if (resolution === '1') return 60;
  if (resolution === '5') return 300;
  if (resolution === '15') return 900;
  if (resolution === '30') return 1800;
  if (resolution === '60') return 3600;
  if (resolution === 'W') return 7 * 86400;
  return 86400;
}

function formatIstDateTime(d: Date): string {
  const datePart = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timePart = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${datePart} ${timePart}`;
}

export function createDhanDatafeed() {
  const subscriptions = new Map<string, { cleanup: () => void }>();

  return {
    onReady: (callback: (config: Record<string, unknown>) => void) => {
      setTimeout(() => {
        callback({
          supported_resolutions: SUPPORTED_RESOLUTIONS,
          supports_marks: false,
          supports_timescale_marks: false,
          supports_time: true,
          exchanges: [
            { value: 'NSE', name: 'NSE', desc: 'National Stock Exchange of India' },
            { value: 'BSE', name: 'BSE', desc: 'Bombay Stock Exchange' },
          ],
        });
      }, 0);
    },

    searchSymbols: async (
      userInput: string,
      exchange: string,
      _symbolType: string,
      onResultReadyCallback: (items: Array<Record<string, unknown>>) => void,
    ) => {
      try {
        const res = await fetch(
          `/api/markets/symbols?q=${encodeURIComponent(userInput || '')}`,
          { cache: 'no-store' },
        );
        const json = (await res.json()) as {
          symbols?: Array<{ symbol: string; name: string; exchange: string }>;
        };
        const list = (json?.symbols || [])
          .filter((item) => !exchange || item.exchange?.toUpperCase() === exchange.toUpperCase())
          .slice(0, 30)
          .map((item) => ({
            symbol: item.symbol,
            full_name: `${item.exchange || 'NSE'}:${item.symbol}`,
            description: item.name || item.symbol,
            exchange: item.exchange || 'NSE',
            ticker: `${item.exchange || 'NSE'}:${item.symbol}`,
            type: 'stock',
          }));
        onResultReadyCallback(list);
      } catch {
        onResultReadyCallback([]);
      }
    },

    resolveSymbol: (
      symbolName: string,
      onSymbolResolvedCallback: (info: Record<string, unknown>) => void,
    ) => {
      const { exchange, symbol } = cleanTicker(symbolName);
      const isIndex = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'SENSEX'].includes(symbol);
      setTimeout(() => {
        onSymbolResolvedCallback({
          name: symbol,
          ticker: `${exchange}:${symbol}`,
          description: `${symbol} (${exchange})`,
          type: isIndex ? 'index' : 'stock',
          session: '0915-1530',
          timezone: 'Asia/Kolkata',
          exchange,
          minmov: 1,
          pricescale: 100,
          has_intraday: true,
          has_daily: true,
          has_weekly_and_monthly: true,
          supported_resolutions: SUPPORTED_RESOLUTIONS,
          volume_precision: 0,
          data_status: 'streaming',
        });
      }, 0);
    },

    getBars: async (
      symbolInfo: { ticker?: string; name?: string; exchange?: string },
      resolution: string,
      periodParams: { from: number; to: number; firstDataRequest?: boolean },
      onHistoryCallback: (bars: TvBar[], meta: { noData: boolean }) => void,
      onErrorCallback: (reason: string) => void,
    ) => {
      const { exchange, symbol } = cleanTicker(symbolInfo.ticker || symbolInfo.name || 'RELIANCE');
      const isIntraday = ['1', '5', '15', '30', '60'].includes(resolution);
      const action = isIntraday ? 'intraday_charts' : 'historical_charts';
      const mapped = DEFAULT_SECURITY_IDS[symbol];
      const fromDate = new Date(periodParams.from * 1000);
      const toDate = new Date(periodParams.to * 1000);

      try {
        const body = isIntraday
          ? {
              symbol,
              securityId: mapped?.securityId,
              exchangeSegment: mapped?.segment || (exchange === 'BSE' ? 'BSE_EQ' : 'NSE_EQ'),
              instrument: mapped?.segment === 'IDX_I' ? 'INDEX' : 'EQUITY',
              interval: resolution,
              oi: false,
              fromDate: formatIstDateTime(fromDate),
              toDate: formatIstDateTime(toDate),
            }
          : {
              symbol,
              securityId: mapped?.securityId,
              exchangeSegment: mapped?.segment || (exchange === 'BSE' ? 'BSE_EQ' : 'NSE_EQ'),
              instrument: mapped?.segment === 'IDX_I' ? 'INDEX' : 'EQUITY',
              expiryCode: 0,
              oi: false,
              fromDate: fromDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
              toDate: toDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
            };

        const res = await fetch(`/api/dhan?action=${action}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          onHistoryCallback([], { noData: true });
          return;
        }
        const json = (await res.json()) as {
          data?: {
            open?: number[];
            high?: number[];
            low?: number[];
            close?: number[];
            volume?: number[];
            timestamp?: number[];
          };
        };
        const d = json?.data;
        if (!d || !Array.isArray(d.close) || d.close.length === 0) {
          onHistoryCallback([], { noData: true });
          return;
        }

        const bars: TvBar[] = [];
        const len = Math.min(d.open?.length || 0, d.high?.length || 0, d.low?.length || 0, d.close.length);
        for (let i = 0; i < len; i++) {
          const ts = Array.isArray(d.timestamp) ? Number(d.timestamp[i]) : 0;
          if (!ts) continue;
          bars.push({
            time: ts > 1e12 ? ts : ts * 1000,
            open: Number(d.open![i]),
            high: Number(d.high![i]),
            low: Number(d.low![i]),
            close: Number(d.close[i]),
            volume: Array.isArray(d.volume) ? Number(d.volume[i] || 0) : 0,
          });
        }
        bars.sort((a, b) => a.time - b.time);
        onHistoryCallback(bars, { noData: bars.length === 0 });
      } catch (err) {
        onErrorCallback(err instanceof Error ? err.message : 'Failed to fetch Dhan bars');
      }
    },

    subscribeBars: (
      symbolInfo: { ticker?: string; name?: string; exchange?: string },
      resolution: string,
      onRealtimeCallback: (bar: TvBar) => void,
      subscriberUID: string,
    ) => {
      const { exchange, symbol } = cleanTicker(symbolInfo.ticker || symbolInfo.name || 'RELIANCE');
      const stepMs = resolutionToStepSec(resolution) * 1000;
      const mapped = DEFAULT_SECURITY_IDS[symbol];
      let active = true;
      let wsActive = false;
      let lastBar: TvBar | null = null;

      const emitTick = (ltp: number, tickMs: number, volume?: number) => {
        if (!active || !ltp || !Number.isFinite(ltp)) return;
        const bucketMs = Math.floor(tickMs / stepMs) * stepMs;
        if (lastBar && lastBar.time === bucketMs) {
          lastBar = {
            ...lastBar,
            high: Math.max(lastBar.high, ltp),
            low: Math.min(lastBar.low, ltp),
            close: ltp,
          };
        } else {
          lastBar = {
            time: bucketMs,
            open: ltp,
            high: ltp,
            low: ltp,
            close: ltp,
            volume: volume || 0,
          };
        }
        onRealtimeCallback(lastBar);
      };

      let unsubWs: (() => void) | undefined;
      if (mapped?.securityId) {
        const secIdNum = Number(mapped.securityId);
        void dhanMarketFeed.connect().then((ok) => {
          if (!ok || !active) return;
          dhanMarketFeed.subscribe([{ ExchangeSegment: mapped.segment, SecurityId: mapped.securityId }]);
        });
        unsubWs = dhanMarketFeed.onTick(secIdNum, (tick) => {
          if (!active || !tick?.ltp) return;
          wsActive = true;
          emitTick(tick.ltp, tick.ltt ? tick.ltt * 1000 : Date.now(), tick.volume);
        });
      }

      const timer = window.setInterval(async () => {
        if (!active || wsActive) return;
        try {
          const res = await fetch(
            `/api/markets/live-quote?symbol=${encodeURIComponent(symbol)}&exchange=${encodeURIComponent(exchange)}`,
            { cache: 'no-store' },
          );
          const q = (await res.json()) as { ok?: boolean; ltp?: number; volume?: number; timestamp?: number };
          if (q?.ok && q.ltp && q.ltp > 0) {
            emitTick(q.ltp, q.timestamp || Date.now(), q.volume);
          }
        } catch {}
      }, 3000);

      subscriptions.set(subscriberUID, {
        cleanup: () => {
          active = false;
          window.clearInterval(timer);
          unsubWs?.();
        },
      });
    },

    unsubscribeBars: (subscriberUID: string) => {
      const sub = subscriptions.get(subscriberUID);
      if (sub) {
        sub.cleanup();
        subscriptions.delete(subscriberUID);
      }
    },
  };
}
