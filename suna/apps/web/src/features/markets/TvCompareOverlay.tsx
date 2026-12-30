'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  registerNativeIndicator,
  type IndicatorHandle,
  type NativeIndicatorContext,
} from '@luxalgo/vela';

const COMPARE_INDICATOR_TYPE = 'tv-compare-overlay';
let registered = false;
let activeCompare: { symbol: string; points: Map<number, number> } | null = null;
let emitCompare: (() => void) | null = null;

function mapTfToBinance(tf: string): string {
  const s = tf.trim().toLowerCase();
  if (s === '1' || s === '1m') return '1m';
  if (s === '3' || s === '3m') return '3m';
  if (s === '5' || s === '5m') return '5m';
  if (s === '15' || s === '15m') return '15m';
  if (s === '30' || s === '30m') return '30m';
  if (s === '60' || s === '1h') return '1h';
  if (s === '240' || s === '4h') return '4h';
  if (s === 'd' || s === '1d') return '1d';
  if (s === 'w' || s === '1w') return '1w';
  return '15m';
}

function buildCompareOutput(ctx: NativeIndicatorContext) {
  const bars = ctx.bars();
  if (!activeCompare || bars.length === 0) return { series: [] };

  // Normalize compare series to anchor at the first overlapping bar's primary close
  let basePrimary = Number.NaN;
  let baseCompare = Number.NaN;
  const pts = bars.map((b) => {
    const raw = activeCompare?.points.get(b.time);
    if (raw == null || !Number.isFinite(raw)) return { time: b.time, value: Number.NaN };
    if (!Number.isFinite(basePrimary)) {
      basePrimary = b.close;
      baseCompare = raw;
    }
    const scaled = baseCompare > 0 ? basePrimary * (raw / baseCompare) : Number.NaN;
    return { time: b.time, value: scaled };
  });

  if (!Number.isFinite(basePrimary)) return { series: [] };

  return {
    series: [
      {
        id: 'compare-line',
        type: 'line' as const,
        name: activeCompare.symbol,
        color: '#2962ff',
        lineWidth: 2,
        data: pts,
      },
    ],
  };
}

function ensureCompareRegistered() {
  if (registered) return;
  registered = true;
  try {
    registerNativeIndicator({
      type: COMPARE_INDICATOR_TYPE,
      name: 'Compare Symbol',
      shortName: 'CMP',
      overlay: true,
      create() {
        let ctxRef: NativeIndicatorContext | null = null;
        const emit = () => {
          if (!ctxRef) return;
          ctxRef.emit(buildCompareOutput(ctxRef) as never);
        };
        return {
          init(ctx: NativeIndicatorContext) {
            ctxRef = ctx;
            emitCompare = emit;
            emit();
          },
          update() {
            emit();
          },
          destroy() {
            if (emitCompare === emit) emitCompare = null;
            ctxRef = null;
          },
        };
      },
    } as never);
  } catch { /* already registered */ }
}

interface TvCompareOverlayProps {
  getChart: () => unknown;
  timeframe: string;
}

export default function TvCompareOverlay({ getChart, timeframe }: TvCompareOverlayProps) {
  const handleRef = useRef<IndicatorHandle | null>(null);
  const [label, setLabel] = useState<string | null>(null);

  const clearOverlay = () => {
    activeCompare = null;
    setLabel(null);
    if (emitCompare) emitCompare();
    try { handleRef.current?.remove?.(); } catch { /* ignore */ }
    handleRef.current = null;
  };

  useEffect(() => {
    ensureCompareRegistered();

    const onCompare = async (e: Event) => {
      const detail = (e as CustomEvent<{ symbol?: string; clear?: boolean }>).detail;
      if (detail?.clear || !detail?.symbol) {
        clearOverlay();
        return;
      }
      const sym = detail.symbol.trim().toUpperCase();
      try {
        const interval = mapTfToBinance(timeframe);
        const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=${interval}&limit=500`);
        if (!res.ok) return;
        const rows = (await res.json()) as Array<[number, string, string, string, string]>;
        const map = new Map<number, number>();
        for (const r of rows) {
          map.set(Number(r[0]), Number(r[4]));
        }
        activeCompare = { symbol: sym, points: map };
        setLabel(sym);
        const ch = getChart() as { addNativeIndicator?: (type: string) => IndicatorHandle } | null;
        if (!handleRef.current && ch?.addNativeIndicator) {
          handleRef.current = ch.addNativeIndicator(COMPARE_INDICATOR_TYPE);
        } else if (emitCompare) {
          emitCompare();
        }
      } catch { /* ignore */ }
    };

    window.addEventListener('tv-compare-symbol', onCompare);
    return () => {
      window.removeEventListener('tv-compare-symbol', onCompare);
      clearOverlay();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeframe]);

  if (!label) return null;

  return (
    <div
      style={{
        fontFamily: '"Trebuchet MS", Arial, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="fixed top-[54px] right-[96px] z-[80] flex items-center gap-1.5 rounded-full border border-[#2962ff]/40 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2962ff] shadow-sm"
    >
      <span className="h-2 w-2 rounded-full bg-[#2962ff]" />
      <span>{label}</span>
      <button
        type="button"
        title="Remove compare overlay"
        onClick={clearOverlay}
        className="ml-0.5 text-[#787b86] hover:text-[#131722] cursor-pointer"
      >
        ×
      </button>
    </div>
  );
}
