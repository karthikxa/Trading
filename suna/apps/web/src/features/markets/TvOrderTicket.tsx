'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import type { PriceScaleSnap } from './TvQuickTradeBar';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

const PAPER_BALANCE = 100_000;
const LEVERAGE = 50;

export interface TvOrderTicketProps {
  open: boolean;
  side: 'SELL' | 'BUY';
  symbol: string;
  bid: number | null;
  ask: number | null;
  getChart: () => Vela | null;
  getPriceToY?: () => ((price: number) => number) | null;
  getPriceScale?: () => PriceScaleSnap | null;
  getChartBox?: () => HTMLDivElement | null;
  onSideChange: (side: 'SELL' | 'BUY') => void;
  onClose: () => void;
  onSubmit?: (msg: string) => void;
}

const GripDots = () => (
  <svg width="6" height="10" viewBox="0 0 6 10" fill="currentColor" className="opacity-70 shrink-0">
    <circle cx="1.5" cy="2" r="0.9" />
    <circle cx="4.5" cy="2" r="0.9" />
    <circle cx="1.5" cy="5" r="0.9" />
    <circle cx="4.5" cy="5" r="0.9" />
    <circle cx="1.5" cy="8" r="0.9" />
    <circle cx="4.5" cy="8" r="0.9" />
  </svg>
);

const SwapArrows = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="text-[#787b86] shrink-0">
    <path d="M3 5.5h10l-2.2-2.2M13 10.5H3l2.2 2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ChevronDown = ({ className }: { className?: string }) => (
  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn('shrink-0', className)}>
    <path d="M3 4.5L6 7.5l3-3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function yToPrice(localY: number, scale: PriceScaleSnap): number {
  const ratio = Math.min(1, Math.max(0, localY / Math.max(1, scale.height)));
  if (scale.log && scale.min > 0 && scale.max > 0) {
    const logMin = Math.log(scale.min);
    const logMax = Math.log(scale.max);
    return Math.exp(logMax - ratio * (logMax - logMin));
  }
  return scale.max - ratio * (scale.max - scale.min);
}

export default function TvOrderTicket({
  open,
  side,
  symbol,
  bid,
  ask,
  getChart,
  getPriceToY,
  getPriceScale,
  getChartBox,
  onSideChange,
  onClose,
  onSubmit,
}: TvOrderTicketProps) {
  const [orderType, setOrderType] = useState<'Market' | 'Limit' | 'Stop'>('Market');
  const [limitPrice, setLimitPrice] = useState('');
  const [marginInput, setMarginInput] = useState('34.11');
  const [sizeMode, setSizeMode] = useState<'usd' | 'pct'>('usd');
  const [tif, setTif] = useState<'Day' | 'Week' | 'GTC'>('Week');
  const [tpOn, setTpOn] = useState(false);
  const [slOn, setSlOn] = useState(false);
  const [tpPips, setTpPips] = useState('75.0');
  const [slPips, setSlPips] = useState('25.0');
  const [exitsOpen, setExitsOpen] = useState(true);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const lineDragRef = useRef<'tp' | 'sl' | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const didDragMoveRef = useRef<boolean>(false);
  const [placingLine, setPlacingLine] = useState<'tp' | 'sl' | null>(null);
  const [hoverLine, setHoverLine] = useState<'entry' | 'tp' | 'sl' | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const entryLineRef = useRef<HTMLDivElement | null>(null);
  const tpLineRef = useRef<HTMLDivElement | null>(null);
  const slLineRef = useRef<HTMLDivElement | null>(null);
  const tpZoneRef = useRef<HTMLDivElement | null>(null);
  const slZoneRef = useRef<HTMLDivElement | null>(null);
  const tpConnRef = useRef<HTMLDivElement | null>(null);
  const slConnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setPos(null); // always open centered initially
  }, [open]);

  const activePrice = side === 'SELL' ? bid : ask;
  const effectiveEntry =
    orderType !== 'Market' && Number(limitPrice) > 0 ? Number(limitPrice) : activePrice;
  const decimals = (activePrice ?? 0) >= 1000 ? 2 : (activePrice ?? 0) >= 10 ? 3 : 5;
  const pipSize = (activePrice ?? 0) >= 1000 ? 0.1 : (activePrice ?? 0) >= 10 ? 0.01 : 0.0001;
  const dir = side === 'BUY' ? 1 : -1;

  const tpTargetPrice =
    effectiveEntry !== null ? effectiveEntry + dir * (Number(tpPips) || 0) * pipSize : null;
  const slTargetPrice =
    effectiveEntry !== null ? effectiveEntry - dir * (Number(slPips) || 0) * pipSize : null;

  // Card drag + TP/SL bracket line drag / click-to-place handlers
  useEffect(() => {
    const updateBracketFromClientY = (kind: 'tp' | 'sl', clientY: number) => {
      if (effectiveEntry === null) return;
      const box = getChartBox?.()?.getBoundingClientRect();
      const scale = getPriceScale?.();
      if (!box || !scale) return;
      const localY = clientY - box.top;
      const draggedPrice = yToPrice(localY, scale);
      const signedPips = ((draggedPrice - effectiveEntry) * dir) / pipSize;
      if (kind === 'tp') {
        setTpPips(Math.max(0.5, Math.abs(signedPips)).toFixed(1));
      } else {
        setSlPips(Math.max(0.5, Math.abs(signedPips)).toFixed(1));
      }
    };

    const onMove = (e: MouseEvent) => {
      if (dragRef.current) {
        setPos({
          x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
          y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
        });
        return;
      }
      if (lineDragRef.current) {
        if (dragStartYRef.current !== null && Math.abs(e.clientY - dragStartYRef.current) > 5) {
          didDragMoveRef.current = true;
        }
        updateBracketFromClientY(lineDragRef.current, e.clientY);
      }
    };
    const onUp = () => {
      dragRef.current = null;
      if (lineDragRef.current) {
        if (didDragMoveRef.current) {
          // User dragged & released -> lock SL/TP right here
          lineDragRef.current = null;
          setPlacingLine(null);
          dragStartYRef.current = null;
          didDragMoveRef.current = false;
        }
        // If user just clicked (no drag), keep following mouse until next click!
      }
    };
    const onClickLock = (e: MouseEvent) => {
      if (lineDragRef.current && !didDragMoveRef.current) {
        // Ignore the initial click that started placing
        if (dragStartYRef.current !== null) {
          dragStartYRef.current = null;
          return;
        }
        updateBracketFromClientY(lineDragRef.current, e.clientY);
        lineDragRef.current = null;
        setPlacingLine(null);
        e.stopPropagation();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lineDragRef.current) {
        lineDragRef.current = null;
        setPlacingLine(null);
        dragStartYRef.current = null;
        didDragMoveRef.current = false;
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('click', onClickLock, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('click', onClickLock, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [effectiveEntry, dir, pipSize, getChartBox, getPriceScale]);

  // 60fps sync of Entry line, TP/SL bracket lines, shaded zones & vertical connectors
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const hideEl = (el: HTMLDivElement | null) => {
      if (el) el.style.display = 'none';
    };

    const tick = () => {
      const box = getChartBox?.()?.getBoundingClientRect();
      const priceToY = getPriceToY?.();
      const entryEl = entryLineRef.current;

      if (!box || !priceToY || effectiveEntry === null) {
        hideEl(entryEl);
        hideEl(tpLineRef.current);
        hideEl(slLineRef.current);
        hideEl(tpZoneRef.current);
        hideEl(slZoneRef.current);
        hideEl(tpConnRef.current);
        hideEl(slConnRef.current);
        raf = window.requestAnimationFrame(tick);
        return;
      }

      const maxH = box.height - 28;
      const entryY = priceToY(effectiveEntry);
      if (entryEl && Number.isFinite(entryY) && entryY >= 0 && entryY <= maxH) {
        entryEl.style.display = 'flex';
        entryEl.style.top = `${box.top + entryY}px`;
        entryEl.style.left = `${box.left}px`;
        entryEl.style.width = `${box.width}px`;
      } else {
        hideEl(entryEl);
      }

      // TP line + green shaded zone + vertical connector
      if (tpOn && tpTargetPrice !== null) {
        const tpY = priceToY(tpTargetPrice);
        if (Number.isFinite(tpY) && tpY >= 0 && tpY <= maxH) {
          const el = tpLineRef.current;
          if (el) {
            el.style.display = 'flex';
            el.style.top = `${box.top + tpY}px`;
            el.style.left = `${box.left}px`;
            el.style.width = `${box.width}px`;
          }
          const topY = Math.min(entryY, tpY);
          const height = Math.abs(tpY - entryY);
          const z = tpZoneRef.current;
          if (z) {
            z.style.display = 'block';
            z.style.top = `${box.top + Math.max(0, topY)}px`;
            z.style.left = `${box.left}px`;
            z.style.width = `${Math.max(0, box.width - 62)}px`;
            z.style.height = `${height}px`;
          }
          const c = tpConnRef.current;
          if (c) {
            c.style.display = 'block';
            c.style.top = `${box.top + topY}px`;
            c.style.left = `${box.right - 88}px`;
            c.style.height = `${height}px`;
          }
        } else {
          hideEl(tpLineRef.current);
          hideEl(tpZoneRef.current);
          hideEl(tpConnRef.current);
        }
      } else {
        hideEl(tpLineRef.current);
        hideEl(tpZoneRef.current);
        hideEl(tpConnRef.current);
      }

      // SL line + red shaded zone + vertical connector
      if (slOn && slTargetPrice !== null) {
        const slY = priceToY(slTargetPrice);
        if (Number.isFinite(slY) && slY >= 0 && slY <= maxH) {
          const el = slLineRef.current;
          if (el) {
            el.style.display = 'flex';
            el.style.top = `${box.top + slY}px`;
            el.style.left = `${box.left}px`;
            el.style.width = `${box.width}px`;
          }
          const topY = Math.min(entryY, slY);
          const height = Math.abs(slY - entryY);
          const z = slZoneRef.current;
          if (z) {
            z.style.display = 'block';
            z.style.top = `${box.top + Math.max(0, topY)}px`;
            z.style.left = `${box.left}px`;
            z.style.width = `${Math.max(0, box.width - 62)}px`;
            z.style.height = `${height}px`;
          }
          const c = slConnRef.current;
          if (c) {
            c.style.display = 'block';
            c.style.top = `${box.top + topY}px`;
            c.style.left = `${box.right - 88}px`;
            c.style.height = `${height}px`;
          }
        } else {
          hideEl(slLineRef.current);
          hideEl(slZoneRef.current);
          hideEl(slConnRef.current);
        }
      } else {
        hideEl(slLineRef.current);
        hideEl(slZoneRef.current);
        hideEl(slConnRef.current);
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, effectiveEntry, tpOn, tpTargetPrice, slOn, slTargetPrice, getChartBox, getPriceToY]);

  if (!open) return null;

  const fmt = (v: number | null) => (v === null ? '—' : v.toFixed(decimals));
  const spread =
    bid !== null && ask !== null ? Math.max(0, ask - bid).toFixed(bid >= 1000 ? 2 : 4) : '—';

  const margin = Math.max(0, Number(marginInput) || 0);
  const pctBalance = (margin / PAPER_BALANCE) * 100;
  const tradeValue = margin * LEVERAGE;
  const availableMargin = Math.max(0, PAPER_BALANCE - margin);
  const units = effectiveEntry && effectiveEntry > 0 ? tradeValue / effectiveEntry : 0;
  const pipValue = units * pipSize;
  const qtyText = units >= 10 ? Math.round(units).toLocaleString() : units.toFixed(3);
  const tpUsd = (Number(tpPips) || 0) * pipValue;
  const slUsd = (Number(slPips) || 0) * pipValue;
  const accentColor = side === 'SELL' ? '#f23645' : '#2962ff';

  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = cardRef.current?.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos ? pos.x : rect ? rect.left : window.innerWidth / 2 - 210,
      origY: pos ? pos.y : rect ? rect.top : window.innerHeight / 2 - 260,
    };
  };

  const startBracketDrag = (kind: 'tp' | 'sl') => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (kind === 'tp') setTpOn(true);
    else setSlOn(true);
    lineDragRef.current = kind;
    setPlacingLine(kind);
    dragStartYRef.current = e.clientY;
    didDragMoveRef.current = false;
  };

  const handlePlaceOrder = () => {
    const ch = getChart();
    if (ch && effectiveEntry !== null) {
      ch.drawings.add('hline', {
        anchors: [{ time: Date.now(), price: effectiveEntry }],
        style: { lineColor: accentColor, lineWidth: 1, lineStyle: 'dashed', priceLabels: true },
        text: {
          value: `${side} ${qtyText} ${orderType}`,
          color: accentColor,
          size: 'small',
          hAlign: 'right',
          vAlign: 'center',
          bold: true,
          place: 'end',
          side: 'above',
        },
      });
      if (tpOn && tpTargetPrice !== null) {
        ch.drawings.add('hline', {
          anchors: [{ time: Date.now(), price: tpTargetPrice }],
          style: { lineColor: '#089981', lineWidth: 1, lineStyle: 'dashed', priceLabels: true },
          text: {
            value: `TP +${tpUsd.toFixed(2)} USD`,
            color: '#089981',
            size: 'small',
            hAlign: 'right',
            vAlign: 'center',
            bold: true,
            place: 'end',
            side: 'above',
          },
        });
      }
      if (slOn && slTargetPrice !== null) {
        ch.drawings.add('hline', {
          anchors: [{ time: Date.now(), price: slTargetPrice }],
          style: { lineColor: '#f23645', lineWidth: 1, lineStyle: 'dashed', priceLabels: true },
          text: {
            value: `SL -${slUsd.toFixed(2)} USD`,
            color: '#f23645',
            size: 'small',
            hAlign: 'right',
            vAlign: 'center',
            bold: true,
            place: 'end',
            side: 'above',
          },
        });
      }
    }
    onSubmit?.(`${side} ${qtyText} ${symbol} ${orderType} @ ${fmt(effectiveEntry)}`);
    onClose();
  };

  const tvFontStyle: React.CSSProperties = {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
    textTransform: 'none',
    fontVariant: 'normal',
    fontFeatureSettings: '"smcp" 0, "c2sc" 0',
  };

  const showBracketChrome = hoverLine !== null || placingLine !== null;

  return (
    <>
      {/* Shaded TP Profit Zone */}
      <div
        ref={tpZoneRef}
        style={{ display: 'none', backgroundColor: 'rgba(8, 153, 129, 0.10)' }}
        className="pointer-events-none fixed z-[64]"
      />
      {/* Shaded SL Loss Zone (TradingView amber/orange) */}
      <div
        ref={slZoneRef}
        style={{ display: 'none', backgroundColor: 'rgba(255, 152, 0, 0.11)' }}
        className="pointer-events-none fixed z-[64]"
      />
      {/* Vertical Blue Connector Lines (visible on hover / while placing) */}
      <div
        ref={tpConnRef}
        style={{ display: 'none', backgroundColor: '#2962ff' }}
        className={cn(
          'pointer-events-none fixed z-[66] w-[1px] transition-opacity duration-150',
          showBracketChrome ? 'opacity-85' : 'opacity-0',
        )}
      />
      <div
        ref={slConnRef}
        style={{ display: 'none', backgroundColor: '#2962ff' }}
        className={cn(
          'pointer-events-none fixed z-[66] w-[1px] transition-opacity duration-150',
          showBracketChrome ? 'opacity-85' : 'opacity-0',
        )}
      />

      {/* Draggable TP Bracket Line */}
      <div
        ref={tpLineRef}
        style={{ ...tvFontStyle, display: 'none' }}
        onMouseEnter={() => setHoverLine('tp')}
        onMouseLeave={() => setHoverLine((h) => (h === 'tp' ? null : h))}
        className="pointer-events-none fixed z-[72] h-0 items-center select-none"
      >
        <div
          className="absolute left-0 right-[62px] top-0 border-t border-dashed"
          style={{ borderColor: '#089981', borderTopWidth: '1px' }}
        />
        <div className="pointer-events-auto absolute right-[112px] flex items-center gap-1.5 py-2">
          <button
            type="button"
            onClick={() => setTpOn(false)}
            title="Remove TP"
            className={cn(
              'flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#089981] bg-white dark:bg-[#1e222d] text-[#089981] hover:bg-[#089981]/10 cursor-pointer transition-opacity duration-150',
              showBracketChrome ? 'opacity-100' : 'opacity-0 pointer-events-none',
            )}
          >
            <svg width="9" height="2" viewBox="0 0 11 2" fill="none">
              <path d="M1 1h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <div
            onMouseDown={startBracketDrag('tp')}
            title="Click or drag vertically to place Take Profit"
            className={cn(
              'flex h-[24px] items-center gap-1.5 rounded-[4px] border border-[#089981] bg-white dark:bg-[#1e222d] px-2 text-[12px] font-medium text-[#089981] cursor-ns-resize whitespace-nowrap',
              placingLine === 'tp' && 'ring-2 ring-[#089981]/30',
            )}
          >
            <span className={cn('transition-opacity', showBracketChrome ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden')}>
              <GripDots />
            </span>
            <span className="tabular-nums">{qtyText}</span>
            <span className="h-3 w-px bg-[#089981]/30" />
            <span className="tabular-nums">+{tpUsd.toFixed(2)} USD</span>
          </div>
        </div>
        <span
          className={cn(
            'absolute right-[84px] h-[7px] w-[7px] rounded-full border border-[#089981] bg-white dark:bg-[#1e222d] transition-opacity duration-150',
            showBracketChrome ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div className="absolute right-[2px] flex h-[22px] w-[58px] items-center justify-center rounded-[4px] border border-[#089981] bg-white dark:bg-[#1e222d] px-1 text-[11px] font-medium text-[#089981] tabular-nums overflow-hidden">
          {fmt(tpTargetPrice)}
        </div>
      </div>

      {/* Draggable SL Bracket Line (TradingView Amber/Orange) */}
      <div
        ref={slLineRef}
        style={{ ...tvFontStyle, display: 'none' }}
        onMouseEnter={() => setHoverLine('sl')}
        onMouseLeave={() => setHoverLine((h) => (h === 'sl' ? null : h))}
        className="pointer-events-none fixed z-[72] h-0 items-center select-none"
      >
        <div
          className="absolute left-0 right-[62px] top-0 border-t border-dashed"
          style={{ borderColor: '#ff9800', borderTopWidth: '1px' }}
        />
        <div className="pointer-events-auto absolute right-[112px] flex items-center gap-1.5 py-2">
          <button
            type="button"
            onClick={() => setSlOn(false)}
            title="Remove SL"
            className={cn(
              'flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#ff9800] bg-white dark:bg-[#1e222d] text-[#ff9800] hover:bg-[#ff9800]/10 cursor-pointer transition-opacity duration-150',
              showBracketChrome ? 'opacity-100' : 'opacity-0 pointer-events-none',
            )}
          >
            <svg width="9" height="2" viewBox="0 0 11 2" fill="none">
              <path d="M1 1h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <div
            onMouseDown={startBracketDrag('sl')}
            title="Click or drag vertically to place Stop Loss"
            className={cn(
              'flex h-[24px] items-center gap-1.5 rounded-[4px] border border-[#ff9800] bg-white dark:bg-[#1e222d] px-2 text-[12px] font-medium text-[#ff9800] cursor-ns-resize whitespace-nowrap',
              placingLine === 'sl' && 'ring-2 ring-[#ff9800]/30',
            )}
          >
            <span className={cn('transition-opacity', showBracketChrome ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden')}>
              <GripDots />
            </span>
            <span className="tabular-nums">{qtyText}</span>
            <span className="h-3 w-px bg-[#ff9800]/30" />
            <span className="tabular-nums">-{slUsd.toFixed(2)} USD</span>
          </div>
        </div>
        <span
          className={cn(
            'absolute right-[84px] h-[7px] w-[7px] rounded-full border border-[#ff9800] bg-white dark:bg-[#1e222d] transition-opacity duration-150',
            showBracketChrome ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div className="absolute right-[2px] flex h-[22px] w-[58px] items-center justify-center rounded-[4px] border border-[#ff9800] bg-white dark:bg-[#1e222d] px-1 text-[11px] font-medium text-[#ff9800] tabular-nums overflow-hidden">
          {fmt(slTargetPrice)}
        </div>
      </div>

      {/* Live Entry Draft Order Line */}
      <div
        ref={entryLineRef}
        style={{ ...tvFontStyle, display: 'none' }}
        onMouseEnter={() => setHoverLine('entry')}
        onMouseLeave={() => setHoverLine((h) => (h === 'entry' ? null : h))}
        className="pointer-events-none fixed z-[70] h-0 items-center select-none"
      >
        <div
          className="absolute left-0 right-[62px] top-0 border-t border-dotted"
          style={{ borderColor: accentColor, borderTopWidth: '1.5px' }}
        />

        <div className="pointer-events-auto absolute right-[112px] flex items-center gap-1.5 py-2">
          {/* Cancel (-) button */}
          <button
            type="button"
            onClick={onClose}
            title="Cancel draft order"
            className={cn(
              'flex h-[24px] w-[24px] items-center justify-center rounded-full bg-white dark:bg-[#1e222d] border transition-opacity duration-150 cursor-pointer',
              showBracketChrome ? 'opacity-100' : 'opacity-85 hover:opacity-100',
            )}
            style={{ borderColor: accentColor, color: accentColor }}
          >
            <svg width="11" height="2" viewBox="0 0 11 2" fill="none">
              <path d="M1 1h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>

          {/* Solid Buy / Sell action pill (no heavy glow) */}
          <button
            type="button"
            onClick={handlePlaceOrder}
            className="flex h-[24px] items-center justify-center rounded-full px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            {side === 'SELL' ? 'Sell' : 'Buy'}
          </button>

          {/* Qty | Order Type + Draggable TP / SL tags */}
          <div className="relative flex items-center">
            {!tpOn && (
              <button
                type="button"
                onMouseDown={startBracketDrag('tp')}
                title="Click or drag to place Take Profit"
                className="absolute -top-[28px] left-0 flex h-[22px] items-center gap-1 rounded-[4px] border border-[#d1d4dc] bg-white dark:bg-[#1e222d] px-2 text-[11px] font-medium text-[#787b86] hover:border-[#089981] hover:text-[#089981] cursor-ns-resize whitespace-nowrap"
              >
                <GripDots />
                TP
              </button>
            )}

            <div
              className="flex h-[24px] items-center gap-1.5 rounded-[4px] border bg-white dark:bg-[#1e222d] px-2.5 text-[12px] font-medium whitespace-nowrap"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <span className="tabular-nums">{qtyText}</span>
              <span className="h-3 w-px opacity-30" style={{ backgroundColor: accentColor }} />
              <span>{orderType}</span>
            </div>

            {!slOn && (
              <button
                type="button"
                onMouseDown={startBracketDrag('sl')}
                title="Click or drag to place Stop Loss"
                className="absolute -bottom-[28px] left-0 flex h-[22px] items-center gap-1 rounded-[4px] border border-[#d1d4dc] bg-white dark:bg-[#1e222d] px-2 text-[11px] font-medium text-[#787b86] hover:border-[#ff9800] hover:text-[#ff9800] cursor-ns-resize whitespace-nowrap"
              >
                <GripDots />
                SL
              </button>
            )}
          </div>
        </div>

        {/* Solid Entry Dot (only on hover/drag) */}
        <span
          className={cn(
            'absolute right-[84px] h-[7px] w-[7px] rounded-full transition-opacity duration-150',
            showBracketChrome ? 'opacity-100' : 'opacity-0',
          )}
          style={{ backgroundColor: accentColor }}
        />

        {/* Outlined Entry Price Pill */}
        <div
          className="absolute right-[2px] flex h-[22px] w-[58px] items-center justify-center rounded-[4px] border bg-white dark:bg-[#1e222d] px-1 text-[11px] font-medium tabular-nums overflow-hidden"
          style={{ borderColor: accentColor, color: accentColor }}
        >
          {fmt(effectiveEntry)}
        </div>
      </div>

      {/* TradingView Order Ticket Card */}
      <div
        ref={cardRef}
        style={{
          ...tvFontStyle,
          ...(pos
            ? { left: `${pos.x}px`, top: `${pos.y}px` }
            : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }),
        }}
        className="fixed z-[90] w-[420px] rounded-[18px] border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#1e222d] p-5 text-[#131722] dark:text-[#d1d4dc] shadow-2xl select-none"
      >
        {/* Draggable Header */}
        <div
          onMouseDown={handleDragStart}
          className="flex items-center justify-between mb-4 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2.5">
            <TvSymbolIcon symbol={symbol} size={28} rounded="square" />
            <span className="text-[16px] font-semibold">{symbol}</span>
          </div>
          <div className="flex items-center gap-1 text-[#131722] dark:text-[#d1d4dc]">
            <button
              type="button"
              title="Order presets"
              onClick={(e) => e.stopPropagation()}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                <path d="M17 13.5v7M13.5 17h7" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              title="More options"
              onClick={(e) => e.stopPropagation()}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="5.5" cy="12" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="18.5" cy="12" r="1.6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order ticket"
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Sell / Spread / Buy Switch */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center rounded-[12px] bg-[#f2f3f5] dark:bg-[#131722] overflow-hidden mb-4">
          <button
            type="button"
            onClick={() => onSideChange('SELL')}
            className={cn(
              'flex flex-col items-start px-4 py-3 text-left transition-colors cursor-pointer',
              side === 'SELL' ? 'bg-[#f23645]/18 text-[#f23645]' : 'hover:bg-[#e8eaee] dark:hover:bg-[#2a2e39]',
            )}
          >
            <span className="text-[13px] font-medium leading-tight">Sell</span>
            <span className="text-[18px] font-semibold tabular-nums leading-snug">{fmt(bid)}</span>
          </button>
          <span className="rounded bg-white dark:bg-[#1e222d] px-2.5 py-0.5 text-[12px] font-medium text-[#131722] dark:text-[#d1d4dc] tabular-nums">
            {spread}
          </span>
          <button
            type="button"
            onClick={() => onSideChange('BUY')}
            className={cn(
              'flex flex-col items-end px-4 py-3 text-right transition-colors cursor-pointer',
              side === 'BUY' ? 'bg-[#2962ff]/18 text-[#2962ff]' : 'hover:bg-[#e8eaee] dark:hover:bg-[#2a2e39]',
            )}
          >
            <span className="text-[13px] font-medium leading-tight">Buy</span>
            <span className="text-[18px] font-semibold tabular-nums leading-snug">{fmt(ask)}</span>
          </button>
        </div>

        {/* Market / Limit / Stop Tabs */}
        <div className="grid grid-cols-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] mb-4 text-[15px]">
          {(['Market', 'Limit', 'Stop'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={cn(
                'pb-3 font-medium transition-colors cursor-pointer border-b-2',
                orderType === t
                  ? 'border-[#131722] text-[#131722] dark:border-white dark:text-white'
                  : 'border-transparent text-[#787b86] hover:text-[#131722]',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Limit / Stop Price */}
        {orderType !== 'Market' && (
          <div className="mb-4">
            <div className="text-[13px] text-[#787b86] mb-1.5">Price</div>
            <div className="flex h-11 items-center justify-between rounded-[10px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 gap-2">
              <input
                type="number"
                step="any"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={fmt(activePrice)}
                className="w-full bg-transparent text-[15px] font-medium tabular-nums outline-none"
              />
              <SwapArrows />
              <span className="text-[13px] text-[#787b86] shrink-0 text-right whitespace-nowrap tabular-nums">
                {side === 'SELL' ? 'Bid' : 'Ask'}
                {activePrice !== null && Number(limitPrice) > 0 && Math.abs(Number(limitPrice) - activePrice) > 0
                  ? ` ${Number(limitPrice) < activePrice ? '-' : '+'} ${Math.round(Math.abs(Number(limitPrice) - activePrice) / pipSize)}`
                  : ''}
              </span>
            </div>
          </div>
        )}

        {/* USD Margin / % Balance + Live Slider */}
        <div className="mb-4">
          <div className="flex items-center gap-1 text-[13px] text-[#787b86] mb-1.5">
            <span>{sizeMode === 'pct' ? '% balance' : 'USD margin'}</span>
            <ChevronDown />
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] h-11 items-center rounded-[10px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 gap-2">
            <input
              type="number"
              min="0"
              step="any"
              value={sizeMode === 'pct' ? pctBalance.toFixed(2) : marginInput}
              onChange={(e) => {
                const v = Math.max(0, Number(e.target.value) || 0);
                if (sizeMode === 'pct') {
                  setMarginInput(((Math.min(100, v) / 100) * PAPER_BALANCE).toFixed(2));
                } else {
                  setMarginInput(e.target.value);
                }
              }}
              className="w-full bg-transparent text-[15px] font-medium tabular-nums outline-none"
            />
            <button
              type="button"
              title="Swap USD margin / % balance"
              onClick={() => setSizeMode((m) => (m === 'usd' ? 'pct' : 'usd'))}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <SwapArrows />
            </button>
            <span className="flex items-center justify-end gap-1 text-[13px] text-[#787b86] whitespace-nowrap tabular-nums">
              <span>
                {sizeMode === 'pct'
                  ? `${qtyText} units`
                  : `${pctBalance.toFixed(2)} % balance`}
              </span>
              <ChevronDown />
            </span>
          </div>

          {/* Interactive % balance slider */}
          <div className="mt-2.5 flex items-center gap-3">
            <div className="relative flex flex-1 items-center">
              <div className="pointer-events-none absolute inset-x-0 flex justify-between px-[3px]">
                {[0, 25, 50, 75, 100].map((mark) => (
                  <span
                    key={mark}
                    className={cn(
                      'h-[7px] w-[7px] rounded-full border bg-white dark:bg-[#1e222d]',
                      pctBalance >= mark ? 'border-[#131722] dark:border-white' : 'border-[#d1d4dc]',
                    )}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.min(100, Math.round(pctBalance))}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  setMarginInput(((pct / 100) * PAPER_BALANCE).toFixed(2));
                }}
                aria-label="Position size percentage of balance"
                className="relative z-10 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#e0e3eb] dark:bg-[#2a2e39] accent-[#131722]"
              />
            </div>
            <span className="min-w-[42px] rounded-[6px] bg-[#f2f3f5] dark:bg-[#131722] px-2 py-0.5 text-center text-[12px] font-medium tabular-nums">
              {Math.min(100, Math.round(pctBalance))}%
            </span>
          </div>
        </div>

        {/* Calculated Summary Card (paper balance & leverage) */}
        <div className="rounded-[12px] bg-[#f2f3f5] dark:bg-[#131722] px-4 py-3.5 mb-4 space-y-2 text-[14px]">
          <div className="flex justify-between">
            <span className="text-[#787b86]">Trade value ({LEVERAGE}x)</span>
            <span className="font-semibold tabular-nums">
              {tradeValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
              <span className="text-[11px] font-normal text-[#787b86]">USD</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#787b86]">Available margin</span>
            <span className="font-semibold tabular-nums">
              {availableMargin.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
              <span className="text-[11px] font-normal text-[#787b86]">USD</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#787b86]">Pip value</span>
            <span className="font-semibold tabular-nums">
              {pipValue.toFixed(2)} <span className="text-[11px] font-normal text-[#787b86]">USD</span>
            </span>
          </div>
        </div>

        {/* Exits (Collapsible) */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setExitsOpen((o) => !o)}
            className="flex w-full items-center justify-between text-[15px] font-semibold mb-2.5 cursor-pointer"
          >
            <span>Exits</span>
            <svg
              width="13"
              height="13"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className={cn('transition-transform', !exitsOpen && 'rotate-180')}
            >
              <path d="M2.5 7.5L6 4l3.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {exitsOpen && (
            <div className="space-y-3">
              {/* Take Profit */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-1 text-[13px] text-[#787b86]">
                    <span>Take profit pips</span>
                    <ChevronDown />
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tpOn}
                    onClick={() => setTpOn((v) => !v)}
                    className={cn(
                      'relative h-5 w-9 rounded-full transition-colors cursor-pointer',
                      tpOn ? 'bg-[#131722] dark:bg-white' : 'bg-[#8d919b]',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                        tpOn ? 'left-[18px]' : 'left-0.5',
                      )}
                    />
                  </button>
                </div>
                <div
                  className={cn(
                    'grid grid-cols-[1fr_auto_1fr] h-11 items-center rounded-[10px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 gap-2',
                    !tpOn && 'opacity-55',
                  )}
                >
                  <input
                    type="number"
                    step="any"
                    disabled={!tpOn}
                    value={tpPips}
                    onChange={(e) => setTpPips(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-medium tabular-nums outline-none"
                  />
                  <SwapArrows />
                  <span className="flex items-center justify-end gap-1 text-[12px] text-[#787b86] whitespace-nowrap tabular-nums">
                    <span>{fmt(tpTargetPrice)} price</span>
                    <ChevronDown />
                  </span>
                </div>
              </div>

              {/* Stop Loss */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="flex items-center gap-1 text-[13px] text-[#787b86]">
                    <span>Stop loss pips</span>
                    <ChevronDown />
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={slOn}
                    onClick={() => setSlOn((v) => !v)}
                    className={cn(
                      'relative h-5 w-9 rounded-full transition-colors cursor-pointer',
                      slOn ? 'bg-[#131722] dark:bg-white' : 'bg-[#8d919b]',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                        slOn ? 'left-[18px]' : 'left-0.5',
                      )}
                    />
                  </button>
                </div>
                <div
                  className={cn(
                    'grid grid-cols-[1fr_auto_1fr] h-11 items-center rounded-[10px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 gap-2',
                    !slOn && 'opacity-55',
                  )}
                >
                  <input
                    type="number"
                    step="any"
                    disabled={!slOn}
                    value={slPips}
                    onChange={(e) => setSlPips(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-medium tabular-nums outline-none"
                  />
                  <SwapArrows />
                  <span className="flex items-center justify-end gap-1 text-[12px] text-[#787b86] whitespace-nowrap tabular-nums">
                    <span>{fmt(slTargetPrice)} price</span>
                    <ChevronDown />
                  </span>
                </div>
              </div>
              {/* Risk / Reward (shown when both TP & SL are ON) */}
              {tpOn && slOn && (Number(slPips) || 0) > 0 && (
                <div className="flex items-center justify-between rounded-[10px] bg-[#f2f3f5] dark:bg-[#131722] px-3.5 py-2 text-[13px]">
                  <span className="text-[#787b86]">Risk / Reward</span>
                  <span className="font-semibold tabular-nums">
                    {((Number(tpPips) || 0) / Math.max(0.0001, Number(slPips) || 1)).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Time in force (Limit / Stop) */}
        {orderType !== 'Market' && (
          <div className="mb-4">
            <div className="text-[13px] text-[#787b86] mb-1.5">Time in force</div>
            <select
              value={tif}
              onChange={(e) => setTif(e.target.value as 'Day' | 'Week' | 'GTC')}
              className="h-11 w-full rounded-[10px] border border-[#e0e3eb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3.5 text-[14px] outline-none cursor-pointer"
            >
              <option value="Day">Day</option>
              <option value="Week">Week</option>
              <option value="GTC">GTC</option>
            </select>
          </div>
        )}

        {/* Submit */}
        <button
          type="button"
          onClick={handlePlaceOrder}
          className={cn(
            'flex h-[62px] w-full flex-col items-center justify-center rounded-[12px] text-white font-medium transition-opacity hover:opacity-95 cursor-pointer active:scale-[0.99]',
            side === 'SELL' ? 'bg-[#f23645]' : 'bg-[#2962ff]',
          )}
        >
          <span className="text-[17px] font-semibold leading-tight">{side === 'SELL' ? 'Sell' : 'Buy'}</span>
          <span className="text-[12px] font-medium opacity-95 uppercase mt-0.5">
            {qtyText} {symbol} {orderType !== 'Market' ? `@ ${fmt(effectiveEntry)} ` : ''}
            {orderType}
          </span>
        </button>
      </div>
    </>
  );
}
