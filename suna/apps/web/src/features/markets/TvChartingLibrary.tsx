'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createDhanDatafeed } from './dhanDatafeed';
import TvLiveChart from './TvLiveChart';

declare global {
  interface Window {
    TradingView?: {
      widget: new (options: Record<string, unknown>) => { remove?: () => void };
    };
  }
}

interface TvChartingLibraryProps {
  symbol: string;
  theme?: 'light' | 'dark';
  onSymbolChange?: (symbol: string) => void;
}

export default function TvChartingLibrary({
  symbol,
  theme = 'light',
  onSymbolChange,
}: TvChartingLibraryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '_');
  const containerId = `tv_cl_${rawId}`;
  const [mode, setMode] = useState<'checking' | 'library' | 'fallback'>('checking');

  useEffect(() => {
    let active = true;
    let widgetInstance: { remove?: () => void } | null = null;

    const boot = async () => {
      try {
        const probe = await fetch('/charting_library/charting_library.standalone.js', {
          method: 'HEAD',
          cache: 'no-store',
        });
        if (!active) return;
        if (!probe.ok) {
          setMode('fallback');
          return;
        }

        if (!window.TradingView?.widget) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.getElementById('tv-charting-library-script');
            if (existing) {
              existing.addEventListener('load', () => resolve(), { once: true });
              existing.addEventListener('error', () => reject(new Error('Script load failed')), {
                once: true,
              });
              return;
            }
            const script = document.createElement('script');
            script.id = 'tv-charting-library-script';
            script.src = '/charting_library/charting_library.standalone.js';
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Failed to load charting_library.standalone.js'));
            document.head.appendChild(script);
          });
        }

        if (!active || !window.TradingView?.widget) {
          setMode('fallback');
          return;
        }

        setMode('library');
        widgetInstance = new window.TradingView.widget({
          container: containerId,
          library_path: '/charting_library/',
          datafeed: createDhanDatafeed(),
          symbol: symbol.includes(':') ? symbol : `NSE:${symbol}`,
          interval: '15',
          locale: 'en',
          timezone: 'Asia/Kolkata',
          theme: theme === 'dark' ? 'Dark' : 'Light',
          autosize: true,
          disabled_features: ['use_localstorage_for_settings'],
          enabled_features: ['study_templates'],
        });
      } catch {
        if (active) setMode('fallback');
      }
    };

    void boot();
    return () => {
      active = false;
      try {
        widgetInstance?.remove?.();
      } catch {}
    };
  }, [containerId, symbol, theme]);

  if (mode === 'fallback') {
    return (
      <TvLiveChart
        symbol={symbol}
        height="100%"
        theme={theme}
        details={false}
        className="w-full h-full flex-1 rounded-none border-0"
        onSymbolChange={onSymbolChange}
      />
    );
  }

  return (
    <div className="relative h-full w-full flex-1 overflow-hidden bg-background">
      <div id={containerId} ref={containerRef} className="h-full w-full" />
    </div>
  );
}
