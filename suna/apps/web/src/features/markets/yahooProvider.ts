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
    return data?.ok && Array.isArray(data.bars) ? data.bars : [];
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
        if (last && !stopped) onBar(last);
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

export function routeVelaSymbol(raw: string): string {
  const s = raw.trim().toUpperCase();
  if (s.includes(':')) return s;
  if (s.endsWith('USDT') || s.endsWith('USDC') || s.endsWith('.P')) {
    return `binance:${s}`;
  }
  return `yahoo:${s}`;
}
