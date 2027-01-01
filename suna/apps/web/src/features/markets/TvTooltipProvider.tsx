'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface TipState {
  text: string;
  left: number;
  top: number;
  above: boolean;
}

/**
 * Intercepts every native `title="..."` inside the trading terminal and renders
 * TradingView's exact dark `#1f1f1f` floating tooltip with arrow caret universally.
 */
export default function TvTooltipProvider() {
  const [tip, setTip] = useState<TipState | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    let activeEl: HTMLElement | null = null;

    const hide = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      activeEl = null;
      setTip(null);
    };

    const showFor = (el: HTMLElement) => {
      const text = el.dataset.tvTip || '';
      if (!text) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      const above = r.top > 44;
      setTip({
        text,
        left: Math.max(8, Math.min(window.innerWidth - 8, r.left + r.width / 2)),
        top: above ? r.top - 8 : r.bottom + 8,
        above,
      });
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const raw = e.target as HTMLElement | null;
      if (!raw) return;
      const el = raw.closest?.('[title], [data-tv-tip]') as HTMLElement | null;
      if (!el) return;
      if (!el.closest('.terminal-shell, .vela-widget, .vela-pc-btn, [data-vela-pane]')) return;

      const t = el.getAttribute('title');
      if (t) {
        el.dataset.tvTip = t;
        el.removeAttribute('title');
      }
      if (!el.dataset.tvTip) return;
      if (activeEl === el) return;
      hide();
      activeEl = el;
      timer = window.setTimeout(() => showFor(el), 180);
    };

    const onOut = (e: PointerEvent) => {
      if (!activeEl) return;
      const rel = e.relatedTarget as Node | null;
      if (rel && activeEl.contains(rel)) return;
      hide();
    };

    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointerout', onOut, true);
    window.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', hide, true);
    return () => {
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointerout', onOut, true);
      window.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', hide, true);
      hide();
    };
  }, []);

  if (!tip || typeof document === 'undefined') return null;

  return createPortal(
    <div
      style={{
        left: tip.left,
        top: tip.top,
        transform: tip.above ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
        fontFamily: '"Trebuchet MS", Arial, sans-serif',
      }}
      data-pos={tip.above ? 'above' : 'below'}
      className="vela-tv-tooltip pointer-events-none fixed z-[200000] whitespace-nowrap rounded-[5px] bg-[#1f1f1f] px-[10px] py-[5px] text-[12.5px] font-medium leading-[1.25] text-white shadow-[0_2px_8px_rgba(0,0,0,0.24)]"
    >
      {tip.text}
    </div>,
    document.body,
  );
}
