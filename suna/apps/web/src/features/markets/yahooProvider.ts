import type { DataProvider, BarRange, OHLCV, ProviderInfo, SymbolInfo, Unsubscribe } from '@luxalgo/vela';

/**
 * Vela DataProvider backed by `/api/markets/yahoo` (`range=max` full history).
 * Serves stocks (NSE/BSE), indices, forex, futures, bonds, and gold without CORS issues.
 */
export class YahooProvider implements DataProvider {
  info(): ProviderInfo {
    return {
      id: 'yahoo',
      name: 'Yahoo Finance',
      exchange: 'YAHOO',
      capabilities: {
        live: true,
        historical: true,
        symbolSearch: false,
      },
    } as ProviderInfo;
  }

  async getBars(ticker: string, timeframe: string, _range: BarRange): Promise<OHLCV[]> {
    const clean = ticker.replace(/^yahoo:/i, '').trim();
    const res = await fetch(
      `/api/markets/yahoo?symbol=${encodeURIComponent(clean)}&interval=${encodeURIComponent(timeframe)}&range=max`,
      { cache: 'no-store' },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { ok?: boolean; bars?: OHLCV[] };
    const bars = data?.ok && Array.isArray(data.bars) ? data.bars : [];
    const last = bars[bars.length - 1];
    if (last && typeof window !== 'undefined' && Number.isFinite(last.close)) {
      const win = window as unknown as { __tvLastBars?: Array<{ t: number }>; __tvLastBarStepMs?: number };
      win.__tvLastBars = bars.slice(-200).map((b) => ({ t: b.time }));
      if (bars.length >= 2) {
        const dt = bars[bars.length - 1].time - bars[bars.length - 2].time;
        if (Number.isFinite(dt) && dt > 0) win.__tvLastBarStepMs = dt;
      }
      window.dispatchEvent(
        new CustomEvent('tv-paper-price', {
          detail: { symbol: clean.replace(/^.*:/, '').toUpperCase(), price: last.close },
        }),
      );
    }
    return bars;
  }

  async getSymbolInfo(ticker: string): Promise<SymbolInfo | undefined> {
    const clean = ticker.replace(/^yahoo:/i, '').trim().toUpperCase();
    return {
      ticker: clean,
      name: clean,
      description: clean,
      exchange: 'YAHOO',
      type: 'stock',
      pricescale: clean.includes('EUR') || clean.includes('USD=X') ? 100000 : 100,
      minmov: 1,
      session: '24x7',
      timezone: 'Asia/Kolkata',
    } as unknown as SymbolInfo;
  }

  subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void): Unsubscribe {
    const clean = ticker.replace(/^yahoo:/i, '').trim();
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const res = await fetch(
          `/api/markets/yahoo?symbol=${encodeURIComponent(clean)}&interval=${encodeURIComponent(timeframe)}&range=1d`,
          { cache: 'no-store' },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; bars?: OHLCV[] };
        const last = data?.bars?.[data.bars.length - 1];
        if (last && !stopped) {
          onBar(last);
          window.dispatchEvent(
            new CustomEvent('tv-paper-price', {
              detail: { symbol: clean.replace(/^.*:/, '').toUpperCase(), price: last.close },
            }),
          );
        }
      } catch {
        // Ignore transient network errors
      }
    };
    const id = window.setInterval(poll, 15000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }
}

const INDEX_YAHOO: Record<string, string> = {
  NIFTY: '^NSEI',
  NIFTY50: '^NSEI',
  BANKNIFTY: '^NSEBANK',
  SENSEX: '^BSESN',
  CNXIT: '^CNXIT',
  CNX500: '^CRSLDX',
  INDIAVIX: '^INDIAVIX',
  SPX: '^GSPC',
  NDX: '^NDX',
  DJI: '^DJI',
  DXY: 'DX-Y.NYB',
  US10Y: '^TNX',
  XAUUSD: 'GC=F',
  XAGUSD: 'SI=F',
  'GOLDM1!': 'GC=F',
  'NQ1!': 'NQ=F',
  'ES1!': 'ES=F',
  'CL1!': 'CL=F',
  ETERNAL: 'ZOMATO.NS',
};

/**
 * Converts any UI / TradingView symbol into a single-colon Vela `provider:ticker` ID.
 * (Vela splits on the first `:`, so Yahoo tickers MUST avoid a second colon.)
 */
export function routeVelaSymbol(raw: string): string {
  const s = raw.trim().toUpperCase();
  if (s.startsWith('BINANCE:')) return `binance:${s.slice(8)}`;
  if (s.startsWith('YAHOO:')) return `yahoo:${s.slice(6).replace(/^.*:/, '')}`;
  if (s.endsWith('USDT') || s.endsWith('USDC') || s.endsWith('.P')) {
    return `binance:${s.replace(/\.P$/, '')}`;
  }
  const hasExch = s.includes(':');
  const exch = hasExch ? s.split(':')[0] : '';
  const sym = hasExch ? s.slice(s.indexOf(':') + 1) : s;
  if (INDEX_YAHOO[sym]) return `yahoo:${INDEX_YAHOO[sym]}`;
  if (exch === 'NSE') return `yahoo:${sym}.NS`;
  if (exch === 'BSE') return `yahoo:${sym}.BO`;
  if (['FX', 'FX_IDC', 'OANDA', 'FOREXCOM', 'PEPPERSTONE', 'SAXO'].includes(exch) && /^[A-Z]{6}$/.test(sym)) {
    return `yahoo:${sym}=X`;
  }
  if (['CRYPTO', 'COINBASE', 'BYBIT', 'OKX'].includes(exch)) {
    return `yahoo:${sym.replace(/(USDT|USDC|USD)$/, '')}-USD`;
  }
  return `yahoo:${sym}`;
}
