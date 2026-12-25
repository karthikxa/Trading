'use client';

import React, { useState } from 'react';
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

function extractBase(symbol: string): string {
  const clean = symbol.trim().toUpperCase().replace(/^.*:/, '');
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
  const [failed, setFailed] = useState(false);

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

  if (failed) {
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
      src={`https://assets.coincap.io/assets/icons/${base.toLowerCase()}@2x.png`}
      alt={base}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={cn('shrink-0 object-cover bg-[#f0f3fa] dark:bg-[#2a2e39]', radiusClass, className)}
    />
  );
}
