'use client';

import React, { useEffect, useRef, useState } from 'react';

interface TvPriceAxisPlusProps {
  symbol: string;
  container: HTMLDivElement | null;
  getPriceToY: () => ((price: number) => number) | null;
  getPriceScale: () => { min: number; max: number; height: number } | null;
  getLastPrice: () => number | null;
  getIndicators?: () => Array<{ name?: string; title?: string }>;
  onAddAlert: (price: number, indicator?: string) => void;
  onQuickOrder: (side: 'buy' | 'sell', price: number, orderType: 'limit' | 'stop') => void;
  onOpenOrderTicket: (price: number) => void;
  onDrawHLine: (price: number) => void;
}

function fmtPrice(p: number): string {
  const abs = Math.abs(p);
  const dec = abs >= 1000 ? 2 : abs >= 10 ? 2 : abs >= 1 ? 4 : 6;
  return p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

export default function TvPriceAxisPlus({
  symbol,
  container,
  getPriceToY,
  getPriceScale,
  getLastPrice,
  getIndicators,
  onAddAlert,
  onQuickOrder,
  onOpenOrderTicket,
  onDrawHLine,
}: TvPriceAxisPlusProps) {
  const [hover, setHover] = useState<{ y: number; price: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [frozen, setFrozen] = useState<{ y: number; price: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const resolvePrice = (localY: number): number | null => {
    const sc = getPriceScale();
    if (sc && sc.height > 0 && Number.isFinite(sc.min) && Number.isFinite(sc.max)) {
      return sc.max - (localY / sc.height) * (sc.max - sc.min);
    }
    const p2y = getPriceToY();
    const last = getLastPrice();
    if (p2y && last != null && Number.isFinite(last)) {
      const y1 = p2y(last);
      const y2 = p2y(last * 1.01);
      if (Number.isFinite(y1) && Number.isFinite(y2) && Math.abs(y2 - y1) > 0.01) {
        const slope = (last * 0.01) / (y2 - y1);
        return last + (localY - y1) * slope;
      }
    }
    return last;
  };

  useEffect(() => {
    if (!container) return;
    const onMove = (e: PointerEvent) => {
      if (menuOpen) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const tgt = e.target as HTMLElement | null;
      if (tgt?.closest?.('[data-tv-axis-plus="1"]')) return;
      // Only show the + button when hovering near the right price scale (last ~80px of the plot).
      const insideNearAxis =
        x >= Math.max(0, rect.width - 145) &&
        x <= rect.width - 64 &&
        y >= 12 &&
        y <= rect.height - 32 &&
        container.contains(tgt as Node | null);
      if (!insideNearAxis) {
        setHover(null);
        return;
      }
      const price = resolvePrice(y);
      if (price == null || !Number.isFinite(price)) {
        setHover(null);
        return;
      }
      setHover({ y, price });
    };
    const onLeave = () => {
      if (!menuOpen) setHover(null);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setMenuOpen(false);
      setFrozen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setFrozen(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const active = menuOpen ? frozen : hover;
  if (!active) return null;

  const cleanSym = symbol.includes(':') ? symbol.split(':').pop() || symbol : symbol;
  const priceStr = fmtPrice(active.price);
  const last = getLastPrice();
  const isAbove = last == null ? true : active.price >= last;
  const sellType: 'limit' | 'stop' = isAbove ? 'limit' : 'stop';
  const buyType: 'limit' | 'stop' = isAbove ? 'stop' : 'limit';
  const firstInd = getIndicators?.()?.[0];
  const indName = firstInd?.title || firstInd?.name;

  const menuTop = Math.max(8, Math.min(active.y + 16, (container?.clientHeight ?? 600) - 270));
  const closeMenu = () => {
    setMenuOpen(false);
    setFrozen(null);
  };

  const rowCls =
    'flex w-full items-center gap-3 px-4 py-2 text-left text-[14px] leading-[20px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer transition-colors';
  const hintCls = 'ml-auto pl-6 text-[12px] text-[#9598a1] whitespace-nowrap';

  return (
    <div
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="pointer-events-none absolute inset-0 z-30"
    >
      {/* Black + pill flush beside the right price axis */}
      <button
        type="button"
        data-tv-axis-plus="1"
        title={`Add alert or order at ${priceStr}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (menuOpen) {
            closeMenu();
          } else {
            setFrozen(active);
            setMenuOpen(true);
          }
        }}
        style={{ top: `${Math.round(active.y) - 10}px` }}
        className="pointer-events-auto absolute right-[66px] flex h-[20px] w-[20px] items-center justify-center rounded-[4px] bg-[#131722] text-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] hover:bg-[#2a2e39] cursor-pointer"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="square" shapeRendering="crispEdges">
          <path d="M8 2.5v11M2.5 8h11" />
        </svg>
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          onPointerDown={(e) => e.stopPropagation()}
          style={{ top: `${Math.round(menuTop)}px` }}
          className="pointer-events-auto absolute right-[88px] min-w-[330px] rounded-[12px] border border-[#e0e3eb] bg-white py-2 shadow-[0_2px_16px_rgba(19,23,34,0.12)]"
        >
          <button
            type="button"
            className={rowCls}
            onClick={() => {
              closeMenu();
              onAddAlert(active.price);
            }}
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0 text-[#131722]">
              <path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z" />
              <path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z" />
            </svg>
            <span className="truncate">Add alert on {cleanSym} at {priceStr}</span>
            <span className={hintCls}>Alt + A</span>
          </button>

          {indName && (
            <button
              type="button"
              className={rowCls}
              onClick={() => {
                closeMenu();
                onAddAlert(active.price, indName);
              }}
            >
              <svg viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0 text-[#131722]">
                <path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z" />
                <path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z" />
              </svg>
              <span className="truncate">Add alert on {indName} at {priceStr}</span>
              <span className={hintCls}>Alt + A</span>
            </button>
          )}

          <div className="my-1.5 h-px bg-[#ebebeb]" />

          <button
            type="button"
            className={rowCls}
            onClick={() => {
              closeMenu();
              onQuickOrder('sell', active.price, sellType);
            }}
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#131722]">
              <path d="m9 11 5 5 5-5M9 16l5 5 5-5" />
            </svg>
            <span className="truncate">Sell 1 {cleanSym} @ {priceStr} {sellType}</span>
            <span className={hintCls}>Alt + Shift + S</span>
          </button>

          <button
            type="button"
            className={rowCls}
            onClick={() => {
              closeMenu();
              onQuickOrder('buy', active.price, buyType);
            }}
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#131722]">
              <path d="m9 17 5-5 5 5M9 12l5-5 5 5" />
            </svg>
            <span className="truncate">Buy 1 {cleanSym} @ {priceStr} {buyType}</span>
          </button>

          <button
            type="button"
            className={rowCls}
            onClick={() => {
              closeMenu();
              onOpenOrderTicket(active.price);
            }}
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0 text-[#131722]">
              <path d="M22 6H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h10v1H6a2 2 0 0 1-2-2V7c0-1.1.9-2 2-2h16a2 2 0 0 1 2 2v8h-1V7a1 1 0 0 0-1-1m-6 6.77-3.41-2.48-.6.81 4 2.9 4-2.9-.58-.8zm-4 2.47L8.59 17.7l-.6-.8L12 14 16 16.9l-.59.81zM21 17v3h-3v1h3v3h1v-3h3v-1h-3v-3z" />
            </svg>
            <span className="truncate">Add order on {cleanSym} at {priceStr}...</span>
            <span className={hintCls}>Shift + T</span>
          </button>

          <div className="my-1.5 h-px bg-[#ebebeb]" />

          <button
            type="button"
            className={rowCls}
            onClick={() => {
              closeMenu();
              onDrawHLine(active.price);
            }}
          >
            <svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" className="shrink-0 text-[#131722]">
              <path d="M4 14h7.5M16.5 14H24" />
              <circle cx="14" cy="14" r="2.5" />
            </svg>
            <span className="truncate">Draw horizontal line at {priceStr}</span>
            <span className={hintCls}>Alt + H</span>
          </button>
        </div>
      )}
    </div>
  );
}
