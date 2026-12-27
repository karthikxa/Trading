'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { registerSymbolLogo } from './TvSymbolIcon';

const CATEGORIES = [
  'All',
  'Stocks',
  'Funds',
  'Futures',
  'Forex',
  'Crypto',
  'Indices',
  'Bonds',
  'Economy',
  'Options',
] as const;

type Category = (typeof CATEGORIES)[number];

interface SymbolEntry {
  symbol: string;
  base?: string;
  desc: string;
  typeBadge: string;
  category: Exclude<Category, 'All'>;
  exchange: string;
  logo?: string;
  exchangeLogo?: string;
  selectableSymbol?: string;
}

const TV_LOGO = (path: string) => `https://s3-symbol-logo.tradingview.com/${path}`;

const SEED_SYMBOLS: SymbolEntry[] = [
  {
    symbol: 'RELIANCE',
    desc: 'Reliance Industries Limited',
    typeBadge: 'STOCK',
    category: 'Stocks',
    exchange: 'NSE',
    logo: TV_LOGO('reliance-industrial-infrastructure.svg'),
    exchangeLogo: TV_LOGO('source/NSE.svg'),
  },
  {
    symbol: 'NQ1!',
    desc: 'E-mini Nasdaq-100 Futures',
    typeBadge: 'FUTURES',
    category: 'Futures',
    exchange: 'CME',
    logo: TV_LOGO('indices/nasdaq-100.svg'),
    exchangeLogo: TV_LOGO('source/CME_MINI.svg'),
  },
  {
    symbol: 'BTCUSDT',
    base: 'BTC',
    desc: 'Bitcoin / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCBTC.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'BTCUSDH2027',
    base: 'BTC',
    desc: 'BTC Futures Contract (Mar 2027)',
    typeBadge: 'FUTURES CRYPTO',
    category: 'Futures',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCBTC.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
    selectableSymbol: 'BTCUSDT',
  },
  {
    symbol: 'BTCUSD',
    base: 'BTC',
    desc: 'Bitcoin',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'CRYPTO',
    logo: TV_LOGO('crypto/XTVCBTC.svg'),
    exchangeLogo: TV_LOGO('source/CRYPTO.svg'),
    selectableSymbol: 'BTCUSDT',
  },
  {
    symbol: 'MCX',
    desc: 'Multi Commodity Exchange of India Limited',
    typeBadge: 'STOCK',
    category: 'Stocks',
    exchange: 'NSE',
    logo: TV_LOGO('multi-commodity-exchange-of-india-limited.svg'),
    exchangeLogo: TV_LOGO('source/NSE.svg'),
  },
  {
    symbol: 'GOLDM1!',
    desc: 'Gold Mini Futures',
    typeBadge: 'FUTURES',
    category: 'Futures',
    exchange: 'MCX',
    logo: TV_LOGO('metal/gold.svg'),
    exchangeLogo: TV_LOGO('source/MCX.svg'),
    selectableSymbol: 'PAXGUSDT',
  },
  {
    symbol: 'IOB',
    desc: 'Indian Overseas Bank',
    typeBadge: 'STOCK',
    category: 'Stocks',
    exchange: 'NSE',
    logo: TV_LOGO('indian-overseas-bank.svg'),
    exchangeLogo: TV_LOGO('source/NSE.svg'),
  },
  {
    symbol: 'ETHUSD',
    base: 'ETH',
    desc: 'Ethereum',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'CRYPTO',
    logo: TV_LOGO('crypto/XTVCETH.svg'),
    exchangeLogo: TV_LOGO('source/CRYPTO.svg'),
    selectableSymbol: 'ETHUSDT',
  },
  {
    symbol: 'EURUSD',
    desc: 'EURO / U.S. DOLLAR',
    typeBadge: 'FOREX',
    category: 'Forex',
    exchange: 'FX_IDC',
    logo: TV_LOGO('country/EU.svg'),
    exchangeLogo: TV_LOGO('source/FX_IDC.svg'),
  },
  {
    symbol: 'PAXGUSDT',
    base: 'PAXG',
    desc: 'Gold / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('metal/gold.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'ETHUSDT',
    base: 'ETH',
    desc: 'Ethereum / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCETH.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'SOLUSDT',
    base: 'SOL',
    desc: 'Solana / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCSOL.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'BNBUSDT',
    base: 'BNB',
    desc: 'BNB / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCBNB.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'XRPUSDT',
    base: 'XRP',
    desc: 'XRP / TetherUS',
    typeBadge: 'SPOT CRYPTO',
    category: 'Crypto',
    exchange: 'BINANCE',
    logo: TV_LOGO('crypto/XTVCXRP.svg'),
    exchangeLogo: TV_LOGO('source/BINANCE.svg'),
  },
  {
    symbol: 'NIFTY',
    desc: 'NIFTY 50 Index',
    typeBadge: 'INDEX',
    category: 'Indices',
    exchange: 'NSE',
    logo: TV_LOGO('indices/nifty-50.svg'),
    exchangeLogo: TV_LOGO('source/NSE.svg'),
  },
  {
    symbol: 'SPX',
    desc: 'S&P 500 Index',
    typeBadge: 'INDEX',
    category: 'Indices',
    exchange: 'SP',
    logo: TV_LOGO('indices/s-and-p-500.svg'),
    exchangeLogo: TV_LOGO('source/SP.svg'),
  },
  {
    symbol: 'SPY',
    desc: 'SPDR S&P 500 ETF Trust',
    typeBadge: 'FUND',
    category: 'Funds',
    exchange: 'AMEX',
    logo: TV_LOGO('spdr-sandp500-etf-tr.svg'),
    exchangeLogo: TV_LOGO('source/AMEX.svg'),
  },
  {
    symbol: 'US10Y',
    desc: 'United States 10-Year Yield',
    typeBadge: 'BOND',
    category: 'Bonds',
    exchange: 'TVC',
    logo: TV_LOGO('country/US.svg'),
    exchangeLogo: TV_LOGO('source/TVC.svg'),
  },
  {
    symbol: 'USGDP',
    desc: 'United States GDP',
    typeBadge: 'ECONOMY',
    category: 'Economy',
    exchange: 'ECONOMICS',
    logo: TV_LOGO('country/US.svg'),
  },
  {
    symbol: 'NIFTY25C',
    desc: 'NIFTY 50 Call Option',
    typeBadge: 'OPTION',
    category: 'Options',
    exchange: 'NSE',
    logo: TV_LOGO('indices/nifty-50.svg'),
    exchangeLogo: TV_LOGO('source/NSE.svg'),
  },
  // Added directly from tv-all-symbols.json
  { symbol: 'HDFCBANK', desc: 'HDFC Bank Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('hdfc-bank.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'NVDA', desc: 'NVIDIA Corporation', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NASDAQ', logo: TV_LOGO('nvidia.svg'), exchangeLogo: TV_LOGO('source/NASDAQ.svg') },
  { symbol: 'ICICIBANK', desc: 'ICICI Bank Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('icici-bank.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'SBIN', desc: 'State Bank of India', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('state-bank.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'TCS', desc: 'Tata Consultancy Services Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('tata.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'BSE', desc: 'BSE Ltd.', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('bse.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'AXISBANK', desc: 'Axis Bank Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('axis-bank.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'LAURUSLABS', desc: 'Laurus Labs Ltd.', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('laurus-labs.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'ETERNAL', desc: 'Eternal Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('zomato.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'KOTAKBANK', desc: 'Kotak Mahindra Bank Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('kotak-mahindra-ast.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'COFORGE', desc: 'Coforge Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('coforge-limited.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'DIVISLAB', desc: "Divi's Laboratories Limited", typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('divis.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'YESBANK', desc: 'Yes Bank Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('yes-bank.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'JUBLINGREA', desc: 'Jubilant Ingrevia Ltd.', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('jubilant-ingrevia-ltd.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'ZYDUSLIFE', desc: 'Zydus Lifesciences Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('cadila-healthcare.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'WIPRO', desc: 'Wipro Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('wipro.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'PAYTM', desc: 'One 97 Communications Ltd.', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('one-97-communications.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'GLENMARK', desc: 'Glenmark Pharmaceuticals Limited', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('glenmark.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'FINEORG', desc: 'Fine Organic Industries Ltd.', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('fine-organic-ind.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'CENTRALBK', desc: 'Central Bank of India', typeBadge: 'STOCK', category: 'Stocks', exchange: 'NSE', logo: TV_LOGO('central-bank-of-india.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'XAUUSD', desc: 'GOLD / U.S. DOLLAR', typeBadge: 'COMMODITY CFD', category: 'Forex', exchange: 'FX_IDC', logo: TV_LOGO('metal/gold.svg'), exchangeLogo: TV_LOGO('provider/ice.svg') },
  { symbol: 'USDINR', desc: 'U.S. DOLLAR / INDIAN RUPEE', typeBadge: 'FOREX', category: 'Forex', exchange: 'FX_IDC', logo: TV_LOGO('country/IN.svg'), exchangeLogo: TV_LOGO('country/US.svg') },
  { symbol: 'AUDUSD', desc: 'AUSTRALIAN DOLLAR / U.S. DOLLAR', typeBadge: 'FOREX', category: 'Forex', exchange: 'FX_IDC', logo: TV_LOGO('country/US.svg'), exchangeLogo: TV_LOGO('country/AU.svg') },
  { symbol: 'TOP100CASE', desc: 'Zerodha CASE Nifty 100 ETF', typeBadge: 'FUND ETF', category: 'Funds', exchange: 'NSE', logo: TV_LOGO('zerodha-mutual-fd.svg'), exchangeLogo: TV_LOGO('source/NSE.svg') },
  { symbol: 'DXY', desc: 'U.S. Dollar Currency Index', typeBadge: 'INDEX CFD', category: 'Indices', exchange: 'TVC', logo: TV_LOGO('indices/u-s-dollar-index.svg'), exchangeLogo: TV_LOGO('provider/tvc.svg') },
];

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

function FallbackAvatar({ text, size = 34 }: { text: string; size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-[#131722] text-[13px] font-semibold text-white"
    >
      {text.slice(0, 1).toUpperCase()}
    </span>
  );
}

function SymbolLogo({ src, symbol, size = 36 }: { src?: string; symbol: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <FallbackAvatar text={symbol} size={size} />;
  return (
    <img
      src={src}
      alt={symbol}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover"
    />
  );
}

export interface TvSymbolSearchModalProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelect: (symbol: string) => void;
}

export default function TvSymbolSearchModal({
  open,
  initialQuery = '',
  onClose,
  onSelect,
}: TvSymbolSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Category>('All');
  const [catalog, setCatalog] = useState<SymbolEntry[]>(SEED_SYMBOLS);
  const [remoteResults, setRemoteResults] = useState<SymbolEntry[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setActiveIdx(0);
    }
  }, [open, initialQuery]);

  // Hydrate live Binance Spot & Perpetual futures pairs
  useEffect(() => {
    if (!open || catalog.length > SEED_SYMBOLS.length) return;
    let active = true;
    const spotReq = fetch('https://api.binance.com/api/v3/exchangeInfo?permissions=SPOT')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const futReq = fetch('https://fapi.binance.com/fapi/v1/exchangeInfo')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    Promise.all([spotReq, futReq]).then(([spotData, futData]) => {
      if (!active) return;
      const seen = new Set(SEED_SYMBOLS.map((s) => s.symbol));
      const extras: SymbolEntry[] = [];
      if (Array.isArray(spotData?.symbols)) {
        for (const s of spotData.symbols as { status?: string; quoteAsset?: string; symbol: string; baseAsset: string }[]) {
          if (s.status !== 'TRADING' || !['USDT', 'USDC'].includes(s.quoteAsset || '')) continue;
          if (seen.has(s.symbol)) continue;
          seen.add(s.symbol);
          extras.push({
            symbol: s.symbol,
            base: s.baseAsset,
            desc: `${s.baseAsset} / ${s.quoteAsset || 'USDT'}`,
            typeBadge: 'SPOT CRYPTO',
            category: 'Crypto',
            exchange: 'BINANCE',
            logo: TV_LOGO(`crypto/XTVC${s.baseAsset}.svg`),
            exchangeLogo: TV_LOGO('source/BINANCE.svg'),
          });
        }
      }
      if (Array.isArray(futData?.symbols)) {
        for (const s of futData.symbols as { status?: string; contractType?: string; quoteAsset?: string; symbol: string; baseAsset: string }[]) {
          if (s.status !== 'TRADING' || s.contractType !== 'PERPETUAL') continue;
          const id = `${s.symbol}.P`;
          if (seen.has(id)) continue;
          seen.add(id);
          extras.push({
            symbol: id,
            base: s.baseAsset,
            desc: `${s.baseAsset} / ${s.quoteAsset || 'USDT'} Perpetual`,
            typeBadge: 'FUTURES CRYPTO',
            category: 'Futures',
            exchange: 'BINANCE',
            logo: TV_LOGO(`crypto/XTVC${s.baseAsset}.svg`),
            exchangeLogo: TV_LOGO('source/BINANCE.svg'),
            selectableSymbol: s.symbol,
          });
        }
      }
      if (extras.length) setCatalog([...SEED_SYMBOLS, ...extras]);
    });
    return () => {
      active = false;
    };
  }, [open, catalog.length]);

  // Live search across ALL Indian NSE/BSE stocks, options, futures, forex, crypto, indices, funds, bonds & economy
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    const tvTypeMap: Record<Category, string> = {
      All: '',
      Stocks: 'stock',
      Funds: 'fund',
      Futures: 'futures',
      Forex: 'forex',
      Crypto: 'crypto',
      Indices: 'index',
      Bonds: 'bond',
      Economy: 'economic',
      Options: 'option',
    };
    const searchType = tvTypeMap[filter];
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const tvPromise = fetch(
          `/api/tradingview/search?text=${encodeURIComponent(q)}&search_type=${encodeURIComponent(searchType)}`,
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        const wantIndia = ['All', 'Stocks', 'Funds', 'Indices', 'Futures', 'Options'].includes(filter);
        const indiaCatMap: Partial<Record<Category, string>> = {
          All: 'All',
          Stocks: 'Stocks',
          Funds: 'Funds',
          Indices: 'Indices',
          Futures: 'Futures',
          Options: 'Options',
        };
        const indiaPromise = wantIndia
          ? fetch(
              `/api/markets/symbols?q=${encodeURIComponent(q)}&category=${encodeURIComponent(indiaCatMap[filter] || 'All')}`,
            )
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null);

        const [tvData, indiaData] = await Promise.all([tvPromise, indiaPromise]);
        if (cancelled) return;

        const mapTvCategory = (t: string): Exclude<Category, 'All'> => {
          const lt = t.toLowerCase();
          if (lt.includes('crypto')) return 'Crypto';
          if (lt.includes('forex') || lt.includes('cfd')) return 'Forex';
          if (lt.includes('future')) return 'Futures';
          if (lt.includes('option')) return 'Options';
          if (lt.includes('index')) return 'Indices';
          if (lt.includes('fund') || lt.includes('etf') || lt.includes('trust')) return 'Funds';
          if (lt.includes('bond')) return 'Bonds';
          if (lt.includes('econom')) return 'Economy';
          return 'Stocks';
        };

        const out: SymbolEntry[] = [];
        const seen = new Set<string>();
        const pushEntry = (e: SymbolEntry) => {
          const key = `${e.exchange.toUpperCase()}:${e.symbol.toUpperCase()}`;
          if (seen.has(key)) return;
          seen.add(key);
          out.push(e);
        };

        if (Array.isArray(tvData?.symbols)) {
          for (const item of tvData.symbols as Array<{
            symbol?: string;
            description?: string;
            type?: string;
            typespecs?: string[];
            exchange?: string;
            prefix?: string;
            country?: string;
            logoid?: string;
            baseCurrencyLogoid?: string;
            currencyLogoid?: string;
          }>) {
            const sym = String(item.symbol || '').trim();
            if (!sym) continue;
            const exch = String(item.exchange || item.prefix || '').toUpperCase() || 'GLOBAL';
            const rawType = String(item.type || 'stock');
            const cat = mapTvCategory(rawType);
            const specBadge = Array.isArray(item.typespecs) && item.typespecs.length > 0
              ? item.typespecs.slice(0, 2).join(' ').toUpperCase()
              : rawType.toUpperCase();
            const logoPath = item.logoid || item.baseCurrencyLogoid || item.currencyLogoid;
            pushEntry({
              symbol: sym,
              desc: String(item.description || sym),
              typeBadge: specBadge,
              category: cat,
              exchange: exch,
              logo: logoPath ? TV_LOGO(`${logoPath}.svg`) : undefined,
              exchangeLogo:
                exch && exch !== 'GLOBAL' ? TV_LOGO(`source/${exch}.svg`) : undefined,
              selectableSymbol:
                exch === 'BINANCE' && !sym.endsWith('.P') ? sym : `${exch}:${sym}`,
            });
          }
        }

        if (Array.isArray(indiaData)) {
          for (const item of indiaData as Array<{
            symbol?: string;
            name?: string;
            category?: string;
            exchange?: string;
            logoid?: string;
          }>) {
            const sym = String(item.symbol || '').trim();
            if (!sym) continue;
            const exch = String(item.exchange || 'NSE').toUpperCase();
            const cat = mapTvCategory(String(item.category || 'stock'));
            pushEntry({
              symbol: sym,
              desc: String(item.name || sym),
              typeBadge: String(item.category || 'STOCK').toUpperCase(),
              category: cat,
              exchange: exch,
              logo: item.logoid ? TV_LOGO(`${item.logoid}.svg`) : undefined,
              exchangeLogo: TV_LOGO(`source/${exch}.svg`),
              selectableSymbol: sym,
            });
          }
        }

        setRemoteResults(out);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, filter]);

  const results = useMemo(() => {
    const q = query.trim().toUpperCase();
    const localMatches = catalog
      .filter((s) => (filter === 'All' ? true : s.category === filter))
      .filter(
        (s) =>
          !q ||
          s.symbol.toUpperCase().includes(q) ||
          s.desc.toUpperCase().includes(q) ||
          s.exchange.toUpperCase().includes(q),
      );
    const merged: SymbolEntry[] = [];
    const seen = new Set<string>();
    for (const entry of [...remoteResults, ...localMatches]) {
      const key = `${entry.exchange.toUpperCase()}:${entry.symbol.toUpperCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(entry);
    }
    return merged.slice(0, 120);
  }, [catalog, remoteResults, filter, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, filter]);

  if (!open) return null;

  const pick = (item: SymbolEntry) => {
    const target = item.selectableSymbol || item.symbol;
    if (item.logo) {
      registerSymbolLogo(target, item.logo);
      registerSymbolLogo(item.symbol, item.logo);
    }
    onSelect(target);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-transparent p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Symbol Search"
        style={{
          ...TV_TEXT_STYLE,
          boxShadow: '0 12px 48px rgba(19, 23, 34, 0.16), 0 0 0 1px rgba(0, 0, 0, 0.04)',
        }}
        className="flex h-[680px] max-h-[90vh] w-[840px] max-w-[96vw] flex-col overflow-hidden rounded-[20px] bg-white text-[#131722] select-none"
      >
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-6 pt-5 pb-3.5">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="shrink-0 text-[#787b86]">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              }
              if (e.key === 'Enter' && results[activeIdx]) {
                pick(results[activeIdx]);
              }
            }}
            placeholder="Symbol, ISIN, or CUSIP"
            style={TV_TEXT_STYLE}
            className="flex-1 bg-transparent text-[16px] font-normal leading-[24px] text-[#000000] outline-none placeholder:text-[#9ea2ae]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[13px] text-[#787b86] hover:text-[#131722] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            title="Formula mode"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#e0e3eb] text-[#131722] hover:bg-[#f2f2f2] cursor-pointer"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <rect x="4" y="3" width="16" height="18" rx="2" />
              <path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* 10 TradingView Pill Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-6 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CATEGORIES.map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={cn(
                  'inline-flex h-[28px] shrink-0 items-center rounded-[14px] px-3.5 text-[14px] font-normal transition-colors cursor-pointer',
                  active ? 'bg-[#222222] text-white' : 'bg-[#f2f2f2] text-[#131722] hover:bg-[#e5e5e5]',
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Symbol Rows (58px each matching TradingView) */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {results.map((item, idx) => (
            <button
              key={`${item.exchange}:${item.symbol}:${idx}`}
              type="button"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => pick(item)}
              className={cn(
                'flex h-[58px] w-full items-center justify-between rounded-[10px] px-3 text-left transition-colors cursor-pointer',
                activeIdx === idx ? 'bg-[#f0f3fa]' : 'hover:bg-[#f0f3fa]',
              )}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <SymbolLogo src={item.logo} symbol={item.symbol} size={36} />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium leading-[18px] text-[#000000]">
                    {item.symbol}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[12.5px] leading-[16px] text-[#787b86]">
                    <span className="truncate">{item.desc}</span>
                    <span className="shrink-0 rounded-[4px] bg-[#f2f2f2] px-1.5 py-[1px] text-[9.5px] font-medium uppercase tracking-[0.03em] text-[#5d606b]">
                      {item.typeBadge}
                    </span>
                  </div>
                </div>
              </div>
              <div className="ml-4 flex shrink-0 items-center gap-2.5">
                <span className="text-[12.5px] font-normal uppercase tracking-[0.02em] text-[#131722]">
                  {item.exchange}
                </span>
                <SymbolLogo src={item.exchangeLogo} symbol={item.exchange} size={22} />
              </div>
            </button>
          ))}
          {results.length === 0 && (
            <div className="flex h-full items-center justify-center text-[14px] text-[#787b86]">
              {searching ? 'Searching markets…' : 'No symbols match your criteria'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
