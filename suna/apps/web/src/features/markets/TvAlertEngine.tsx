'use client';

import { useEffect, useRef, useState } from 'react';

interface StoredAlert {
  id: string;
  symbol: string;
  condition?: string;
  operator?: string;
  value: number | string;
  message?: string;
  createdAt?: number;
  triggered?: boolean;
  triggeredAt?: number;
}

interface TvAlertEngineProps {
  symbol: string;
  getLastPrice: () => number | null;
}

function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
    osc.onended = () => void ctx.close();
  } catch { /* ignore audio errors */ }
}

/**
 * Checks live chart price ticks against localStorage `tv_alerts_v1`
 * and fires toast + audio alert once per condition cross.
 */
export default function TvAlertEngine({ symbol, getLastPrice }: TvAlertEngineProps) {
  const prevPriceRef = useRef<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    prevPriceRef.current = null;
  }, [symbol]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const price = getLastPrice();
      if (price == null || !Number.isFinite(price)) return;
      const prev = prevPriceRef.current;
      prevPriceRef.current = price;
      if (prev == null) return;

      let alerts: StoredAlert[] = [];
      try {
        const raw = window.localStorage.getItem('tv_alerts_v1');
        alerts = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(alerts)) return;
      } catch {
        return;
      }

      let changed = false;
      const next = alerts.map((a) => {
        if (a.triggered) return a;
        if (String(a.symbol || '').toUpperCase() !== symbol.toUpperCase()) return a;
        const target = Number(a.value);
        if (!Number.isFinite(target)) return a;
        const op = String(a.operator || a.condition || 'Crossing').toLowerCase();
        const hit =
          op.includes('greater') ? price >= target
            : op.includes('less') ? price <= target
              : op.includes('up') ? prev < target && price >= target
                : op.includes('down') ? prev > target && price <= target
                  : (prev < target && price >= target) || (prev > target && price <= target);
        if (!hit) return a;
        changed = true;
        const msg = a.message?.trim() || `${symbol} hit ${target}`;
        setToast(`Alert: ${msg}`);
        window.setTimeout(() => setToast((cur) => (cur === `Alert: ${msg}` ? null : cur)), 5000);
        playAlertBeep();
        return { ...a, triggered: true, triggeredAt: Date.now() };
      });

      if (changed) {
        try {
          window.localStorage.setItem('tv_alerts_v1', JSON.stringify(next));
          window.dispatchEvent(new CustomEvent('tv-alerts-updated', { detail: next }));
        } catch { /* ignore */ }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [symbol, getLastPrice]);

  if (!toast) return null;

  return (
    <div
      style={{
        fontFamily: '"Trebuchet MS", Arial, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="fixed bottom-12 right-6 z-[310] flex items-center gap-2 rounded-[10px] border border-[#f59e0b]/40 bg-[#1f1f1f] px-4 py-2.5 text-[13px] font-medium text-white shadow-xl"
    >
      <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
      <span>{toast}</span>
      <button
        type="button"
        onClick={() => setToast(null)}
        className="ml-2 text-white/70 hover:text-white cursor-pointer"
      >
        ×
      </button>
    </div>
  );
}
