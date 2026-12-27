'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const BADGE_COLORS = [
  '#f0b90b',
  '#2962ff',
  '#089981',
  '#8b5cf6',
  '#f23645',
  '#0ea5e9',
  '#f97316',
  '#14b8a6',
];

const LOGO_CACHE = new Map<string, string>();

export function registerSymbolLogo(symbol: string, logoUrl?: string): void {
  if (!symbol || !logoUrl) return;
  const full = symbol.trim().toUpperCase();
  const bare = full.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '');
  LOGO_CACHE.set(full, logoUrl);
  LOGO_CACHE.set(bare, logoUrl);
}

function extractBase(symbol: string): string {
  const clean = symbol.trim().toUpperCase().replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '').replace(/=X$/, '');
  for (const q of ['USDT', 'USDC', 'FDUSD', 'BUSD', 'USD']) {
    if (clean.endsWith(q) && clean.length > q.length) {
      return clean.slice(0, -q.length);
    }
  }
  return clean;
}

function hashColor(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return BADGE_COLORS[Math.abs(h) % BADGE_COLORS.length];
}

export interface TvSymbolIconProps {
  symbol: string;
  size?: number;
  rounded?: 'full' | 'square';
  className?: string;
}

export default function TvSymbolIcon({
  symbol,
  size = 20,
  rounded = 'full',
  className,
}: TvSymbolIconProps) {
  const base = extractBase(symbol);
  const fullKey = symbol.trim().toUpperCase();
  const bareKey = fullKey.replace(/^.*:/, '').replace(/\.(NS|BO|P)$/, '');
  const isCrypto =
    fullKey.endsWith('USDT') ||
    fullKey.endsWith('USDC') ||
    fullKey.startsWith('BINANCE:') ||
    fullKey.startsWith('CRYPTO:');
  const [resolvedLogo, setResolvedLogo] = useState<string | null>(null);
  const cachedLogo = LOGO_CACHE.get(fullKey) || LOGO_CACHE.get(bareKey) || resolvedLogo;
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [prevSym, setPrevSym] = useState(fullKey);
  if (prevSym !== fullKey) {
    setPrevSym(fullKey);
    setStage(0);
    setResolvedLogo(null);
  }

  useEffect(() => {
    if (isCrypto || LOGO_CACHE.get(fullKey) || LOGO_CACHE.get(bareKey)) return;
    let active = true;
    fetch(`/api/markets/symbol-logo?symbol=${encodeURIComponent(bareKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { logoid?: string } | null) => {
        if (!active || !d?.logoid) return;
        const url = `https://s3-symbol-logo.tradingview.com/${d.logoid}.svg`;
        registerSymbolLogo(fullKey, url);
        setResolvedLogo(url);
        setStage(0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fullKey, bareKey, isCrypto]);

  const radiusClass = rounded === 'square' ? 'rounded-[7px]' : 'rounded-full';

  if (base === 'PAXG' || base === 'XAUT' || base === 'XAU') {
    return (
      <span
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.45)) }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-[#f0b90b] text-[#131722] font-bold select-none',
          radiusClass,
          className,
        )}
      >
        <svg width={Math.round(size * 0.62)} height={Math.round(size * 0.62)} viewBox="0 0 24 24" fill="currentColor">
          <path d="M5 18h14l-2-5H7l-2 5zm3.5-7h7L14 6h-4l-1.5 5z" />
        </svg>
      </span>
    );
  }

  const src =
    stage === 0 && cachedLogo
      ? cachedLogo
      : stage <= 1 && isCrypto
        ? `https://assets.coincap.io/assets/icons/${base.toLowerCase()}@2x.png`
        : null;

  if (!src || stage === 2) {
    return (
      <span
        style={{
          width: size,
          height: size,
          backgroundColor: hashColor(base),
          fontSize: Math.max(9, Math.round(size * 0.48)),
        }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center font-bold text-white select-none',
          radiusClass,
          className,
        )}
      >
        {base.slice(0, 1)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={base}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setStage((s) => (s === 0 && cachedLogo ? 1 : 2))}
      style={{ width: size, height: size }}
      className={cn('shrink-0 object-cover bg-[#f0f3fa] dark:bg-[#2a2e39]', radiusClass, className)}
    />
  );
}
