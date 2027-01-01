'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Vela } from '@luxalgo/vela';
import type { PriceScaleSnap } from './TvQuickTradeBar';
import TvSymbolIcon from './TvSymbolIcon';
import TvSelect from './TvSelect';
import { addPaperPosition } from './TvPositionLines';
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
  <svg width="15" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" strokeWidth="1.25" className="text-[#707070] shrink-0">
    <path d="M13.5 4.2H2.8M5.2 1.8 2.5 4.2l2.7 2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M2.5 9.8h10.7M10.8 7.4l2.7 2.4-2.7 2.4" strokeLinecap="round" strokeLinejoin="round" />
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
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [sizeRightMenuOpen, setSizeRightMenuOpen] = useState(false);
  const [sizeLabel, setSizeLabel] = useState<'Units' | 'USD margin' | '% balance' | 'Risk USD' | 'Risk % balance'>('USD margin');
  const [tpMenuOpen, setTpMenuOpen] = useState(false);
  const [tpRightMenuOpen, setTpRightMenuOpen] = useState(false);
  const [tpUnit, setTpUnit] = useState<'Price' | 'Pips' | '% price' | 'Reward USD' | 'Reward % balance'>('Pips');
  const [slMenuOpen, setSlMenuOpen] = useState(false);
  const [slRightMenuOpen, setSlRightMenuOpen] = useState(false);
  const [slUnit, setSlUnit] = useState<'Price' | 'Pips' | '% price' | 'Risk USD' | 'Risk % balance'>('Pips');
  const [exitLevelsOpen, setExitLevelsOpen] = useState(false);
  const [exitLevels, setExitLevels] = useState<Array<{ id: string; pct: number; tp: string; sl: string }>>([]);
  const [activeLevelId, setActiveLevelId] = useState<string | null>(null);
  const [tif, setTif] = useState<'Day' | 'Week' | 'Month' | 'GTD'>('Week');
  const [tifOpen, setTifOpen] = useState(false);
  const [tpOn, setTpOn] = useState(false);
  const [slOn, setSlOn] = useState(false);
  const [tpPips, setTpPips] = useState('75.0');
  const [slPips, setSlPips] = useState('25.0');
  const [exitsOpen, setExitsOpen] = useState(true);
  const [hdrMenu, setHdrMenu] = useState<'presets' | 'more' | null>(null);
  const [slRiskQty, setSlRiskQty] = useState(false);
  const [dockedRight, setDockedRight] = useState(false);
  const [presets, setPresets] = useState<Array<{ id: string; name: string; orderType: 'Market' | 'Limit' | 'Stop'; marginInput: string; tpPips: string; slPips: string }>>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const r = window.localStorage.getItem('tv_order_presets_v1');
      return r ? JSON.parse(r) : [];
    } catch { return []; }
  });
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
    if (open) document.body.dataset.tvOrderTicket = '1';
    else delete document.body.dataset.tvOrderTicket;
    return () => { delete document.body.dataset.tvOrderTicket; };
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
  const slInvalid =
    slOn && effectiveEntry !== null && slTargetPrice !== null && (side === 'BUY' ? slTargetPrice >= effectiveEntry : slTargetPrice <= effectiveEntry);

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
        const w = cardRef.current?.offsetWidth ?? 414;
        const h = cardRef.current?.offsetHeight ?? 520;
        const nx = dragRef.current.origX + (e.clientX - dragRef.current.startX);
        const ny = dragRef.current.origY + (e.clientY - dragRef.current.startY);
        setPos({
          x: Math.max(4, Math.min(window.innerWidth - w - 4, nx)),
          y: Math.max(42, Math.min(window.innerHeight - h - 4, ny)),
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
    if (effectiveEntry !== null && units > 0) {
      addPaperPosition({
        symbol,
        side,
        qty: units,
        entryPrice: effectiveEntry,
        slPrice: slOn && slTargetPrice !== null ? slTargetPrice : null,
        tpPrice: tpOn && tpTargetPrice !== null ? tpTargetPrice : null,
        orderType,
        currency: 'USD',
      });
    }
    onSubmit?.(`${side} ${qtyText} ${symbol} ${orderType} @ ${fmt(effectiveEntry)}`);
    onClose();
  };

  const tvFontStyle: React.CSSProperties = {
    fontFamily: '"Trebuchet MS", Arial, sans-serif',
    fontSize: '14px',
    WebkitFontSmoothing: 'antialiased',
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
          className="absolute left-0 right-[62px] top-0 border-t border-dotted"
          style={{ borderColor: '#089981', borderTopWidth: '1px' }}
        />
        <div className="pointer-events-auto absolute right-[112px] flex items-center gap-1.5 py-2">
          <button
            type="button"
            onClick={() => setTpOn(false)}
            title="Remove TP"
            className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#089981] bg-white dark:bg-[#1e222d] text-[#089981] hover:bg-[#089981]/10 cursor-pointer"
          >
            <svg width="9" height="2" viewBox="0 0 11 2" fill="none">
              <path d="M1 1h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <div
            onMouseDown={startBracketDrag('tp')}
            title="Click or drag vertically to place Take Profit"
            className={cn(
              'flex h-[24px] items-center gap-1.5 rounded-l-[4px] rounded-r-[12px] border border-[#089981] bg-white dark:bg-[#1e222d] pl-2 pr-2.5 text-[12px] font-medium text-[#089981] cursor-ns-resize whitespace-nowrap',
              placingLine === 'tp' && 'ring-2 ring-[#089981]/30',
            )}
          >
            <GripDots />
            <span className="tabular-nums">{qtyText}</span>
            <span className="h-3 w-px bg-[#089981]/30" />
            <span className="tabular-nums">+{tpUsd.toFixed(2)} USD</span>
          </div>
        </div>
        <span className="absolute right-[84px] h-[7px] w-[7px] rounded-full border border-[#089981] bg-white dark:bg-[#1e222d]" />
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
          className="absolute left-0 right-[62px] top-0 border-t border-dotted"
          style={{ borderColor: '#ff9800', borderTopWidth: '1px' }}
        />
        <div className="pointer-events-auto absolute right-[112px] flex items-center gap-1.5 py-2">
          {slInvalid && (
            <div className="group/slerr relative flex items-center">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#e53935] text-[12px] font-bold text-white cursor-help">!</span>
              <div className="pointer-events-none absolute -top-[34px] left-1/2 hidden -translate-x-1/2 rounded-[5px] bg-[#262626] px-2.5 py-1 text-[12px] text-white shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap group-hover/slerr:block">
                {side === 'BUY' ? 'Stop loss order must be below entry price.' : 'Stop loss order must be above entry price.'}
                <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#262626]" />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSlOn(false)}
            title="Remove SL"
            className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#ff9800] bg-white dark:bg-[#1e222d] text-[#ff9800] hover:bg-[#ff9800]/10 cursor-pointer"
          >
            <svg width="9" height="2" viewBox="0 0 11 2" fill="none">
              <path d="M1 1h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <div
            onMouseDown={startBracketDrag('sl')}
            title="Click or drag vertically to place Stop Loss"
            className={cn(
              'flex h-[24px] items-center gap-1.5 rounded-l-[4px] rounded-r-[12px] border border-[#ff9800] bg-white dark:bg-[#1e222d] pl-2 pr-2.5 text-[12px] font-medium text-[#ff9800] cursor-ns-resize whitespace-nowrap',
              placingLine === 'sl' && 'ring-2 ring-[#ff9800]/30',
            )}
          >
            <GripDots />
            <span className="tabular-nums">{qtyText}</span>
            <span className="h-3 w-px bg-[#ff9800]/30" />
            <span className="tabular-nums">-{slUsd.toFixed(2)} USD</span>
          </div>
        </div>
        <span className="absolute right-[84px] h-[7px] w-[7px] rounded-full border border-[#ff9800] bg-white dark:bg-[#1e222d]" />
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
        {/* Dotted horizontal entry line removed per user request */}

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
              className="flex h-[24px] items-center gap-1.5 rounded-l-[4px] rounded-r-[12px] border bg-white dark:bg-[#1e222d] pl-2 pr-2.5 text-[12px] font-medium whitespace-nowrap"
              style={{ borderColor: accentColor, color: accentColor }}
            >
              <GripDots />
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

      {/* TradingView Order Ticket Card (exact console JSON: 414px, rounded-[20px], z-[200] above chart nav) */}
      <div
        ref={cardRef}
        style={{
          ...tvFontStyle,
          boxShadow: 'rgba(0, 0, 0, 0) 0px 0px 0px 1px inset, rgb(219, 219, 219) 0px 0px 2px 0px, rgb(235, 235, 235) 0px 3px 9px 0px',
          ...(dockedRight
            ? { right: '49px', top: '42px', bottom: '4px', maxHeight: 'calc(100dvh - 46px)' }
            : pos
              ? { left: `${pos.x}px`, top: `${pos.y}px` }
              : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }),
        }}
        className={cn(
          'fixed z-[200] w-[388px] max-w-[95vw] bg-white dark:bg-[#1e222d] p-3.5 text-[#000000] dark:text-[#d1d4dc] select-none',
          dockedRight ? 'overflow-y-auto rounded-tl-[12px]' : 'overflow-visible rounded-[18px]',
        )}
      >
        {exitLevelsOpen ? (
          <div className="flex flex-col">
            {/* Exit levels header */}
            <div className="flex items-center justify-between border-b border-[#ebebeb] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Back"
                  onClick={() => setExitLevelsOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4L6 9l5 5" /></svg>
                </button>
                <span className="text-[16px] font-semibold text-[#000000]">Exit levels</span>
                <span className="inline-flex h-[16px] w-[16px] items-center justify-center rounded-full bg-[#b2b5be] text-[10px] font-semibold text-white">?</span>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="none"><path stroke="currentColor" strokeWidth="1.4" d="M7 6l15 15m0-15L7 21" /></svg>
              </button>
            </div>

            {/* Symbol Summary */}
            <div className="flex items-center gap-2.5 mb-3">
              <TvSymbolIcon symbol={symbol} size={32} />
              <div>
                <div className="text-[14px] font-semibold text-[#000000]">{symbol}</div>
                <div className="text-[12.5px] text-[#707070]">{side === 'BUY' ? 'Buy' : 'Sell'} {orderType} {qtyText} @ {fmt(effectiveEntry)}</div>
              </div>
            </div>

            {/* Protected size bar */}
            {(() => {
              const totalPct = exitLevels.reduce((s, lv) => s + lv.pct, 0);
              const over = totalPct > 100;
              return (
                <div className="mb-3">
                  <div className="flex items-center gap-1.5 text-[13px] mb-1.5">
                    <span className="font-semibold text-[#000000]">Protected size</span>
                    <span className="text-[#8c8c8c]">•</span>
                    <span className={cn('tabular-nums font-medium', over ? 'text-[#e65100]' : 'text-[#000000]')}>{totalPct.toFixed(2)}%</span>
                  </div>
                  <div className="h-[6px] w-full rounded-full bg-[#f2f2f2] overflow-hidden">
                    <div className={cn('h-full rounded-full transition-all', over ? 'bg-[#ff9800]' : 'bg-[#089981]')} style={{ width: `${Math.min(100, totalPct)}%` }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[13px]">
                    <span className="text-[#000000]">Risk / Reward</span>
                    <span className="font-semibold tabular-nums text-[#000000]">{((Number(tpPips) || 0) / Math.max(0.0001, Number(slPips) || 1)).toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}

            {/* Levels list */}
            <div className="tv-thin-scroll max-h-[260px] space-y-2.5 overflow-y-auto mb-3 pr-0.5">
              {exitLevels.map((lv, idx) => {
                const isOpen = activeLevelId === lv.id;
                return (
                  <div key={lv.id}>
                    <div className="flex items-center justify-between text-[12.5px] text-[#707070] mb-1">
                      <span>Level {idx + 1} • {lv.pct.toFixed(2)}%</span>
                      {exitLevels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setExitLevels((p) => p.filter((x) => x.id !== lv.id))}
                          className="text-[#707070] hover:text-[#f23645] cursor-pointer"
                        >
                          <svg viewBox="0 0 18 18" width="15" height="15" fill="currentColor"><path d="M12 4h3v1h-1.04l-.88 9.64a1.5 1.5 0 0 1-1.5 1.36H6.42a1.5 1.5 0 0 1-1.5-1.36L4.05 5H3V4h3v-.5C6 2.67 6.67 2 7.5 2h3c.83 0 1.5.67 1.5 1.5V4ZM7.5 3a.5.5 0 0 0-.5.5V4h4v-.5a.5.5 0 0 0-.5-.5h-3ZM5.05 5l.87 9.55a.5.5 0 0 0 .5.45h5.17a.5.5 0 0 0 .5-.45L12.94 5h-7.9Z" /></svg>
                        </button>
                      )}
                    </div>
                    {isOpen ? (
                      <div className="rounded-[10px] bg-[#f2f2f2] p-3 space-y-2.5">
                        <div>
                          <div className="text-[12px] text-[#707070] mb-1">Units</div>
                          <div className="grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#2962ff] bg-white px-2.5 gap-2">
                            <input
                              type="number"
                              min={0.01}
                              max={100}
                              step="any"
                              value={lv.pct}
                              onChange={(e) => setExitLevels((p) => p.map((x) => (x.id === lv.id ? { ...x, pct: Math.max(0, Number(e.target.value) || 0) } : x)))}
                              className="w-full bg-transparent text-[14px] tabular-nums outline-none"
                            />
                            <SwapArrows />
                            <span className="text-right text-[12.5px] text-[#707070] tabular-nums">{lv.pct.toFixed(2)}%</span>
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center gap-1 text-[12px] text-[#707070] mb-1">
                            <span>Take profit pips</span>
                            <ChevronDown />
                          </div>
                          <div className="grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#ebebeb] bg-white px-2.5 gap-2">
                            <input
                              type="number"
                              step="any"
                              value={lv.tp}
                              onChange={(e) => setExitLevels((p) => p.map((x) => (x.id === lv.id ? { ...x, tp: e.target.value } : x)))}
                              className="w-full bg-transparent text-[14px] tabular-nums outline-none"
                            />
                            <SwapArrows />
                            <span className="text-right text-[12px] text-[#707070] tabular-nums">
                              {effectiveEntry !== null ? `${fmt(effectiveEntry + dir * (Number(lv.tp) || 0) * pipSize)} price` : '—'}
                            </span>
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center gap-1 text-[12px] text-[#707070] mb-1">
                            <span>Stop loss pips</span>
                            <ChevronDown />
                          </div>
                          <div className="grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#ebebeb] bg-white px-2.5 gap-2">
                            <input
                              type="number"
                              step="any"
                              value={lv.sl}
                              onChange={(e) => setExitLevels((p) => p.map((x) => (x.id === lv.id ? { ...x, sl: e.target.value } : x)))}
                              className="w-full bg-transparent text-[14px] tabular-nums outline-none"
                            />
                            <SwapArrows />
                            <span className="text-right text-[12px] text-[#707070] tabular-nums">
                              {((Number(lv.sl) || 0) * pipValue * (lv.pct / 100)).toFixed(2)} USD
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-[34px] w-full items-center justify-between rounded-[8px] bg-[#f2f2f2] px-3 text-[13px] hover:bg-[#e8e8e8]">
                        <button
                          type="button"
                          onClick={() => setActiveLevelId(lv.id)}
                          className="flex-1 truncate text-left cursor-pointer tabular-nums"
                        >
                          <span className="font-medium text-[#089981]">TP</span> {Math.max(1, Math.round((units || 0) * (lv.pct / 100)))} @ {effectiveEntry !== null ? fmt(effectiveEntry + dir * (Number(lv.tp) || 0) * pipSize) : '—'}
                          {' • '}
                          <span className="font-medium text-[#e65100]">SL</span> {Math.max(1, Math.round((units || 0) * (lv.pct / 100)))} @ {effectiveEntry !== null ? fmt(effectiveEntry - dir * (Number(lv.sl) || 0) * pipSize) : '—'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const nid = `lv_${Date.now()}`;
                setExitLevels((p) => [...p, { id: nid, pct: 25, tp: tpPips, sl: slPips }]);
                setActiveLevelId(nid);
              }}
              className="mb-3 inline-flex self-start items-center gap-1 text-[13.5px] font-medium text-[#2962ff] hover:text-[#1e53e5] cursor-pointer"
            >
              <span>+ Add level</span>
            </button>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setExitLevelsOpen(false)}
                className="flex h-[40px] w-full items-center justify-center rounded-[10px] bg-[#222222] text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => { setExitLevels([]); setExitLevelsOpen(false); }}
                className="flex h-[40px] w-full items-center justify-center rounded-[10px] border border-[#ebebeb] bg-white text-[14px] font-normal text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        ) : (
        <>
        {hdrMenu && <div className="fixed inset-0 z-10" onClick={() => setHdrMenu(null)} />}
        {/* Draggable Header */}
        <div
          onMouseDown={handleDragStart}
          className="relative z-20 flex items-center justify-between mb-3 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2.5">
            <TvSymbolIcon symbol={symbol} size={28} />
            <span className="text-[16px] font-semibold text-[#000000] dark:text-white">{symbol}</span>
          </div>
          <div className="relative flex items-center gap-0.5 text-[#000000] dark:text-[#d1d4dc]">
            <button
              type="button"
              title="Order presets"
              onClick={(e) => { e.stopPropagation(); setHdrMenu((m) => (m === 'presets' ? null : 'presets')); }}
              className={cn('flex h-[34px] w-[34px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] dark:hover:bg-[#2a2e39] cursor-pointer', hdrMenu === 'presets' && 'bg-[#f2f2f2]')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M8 6a2 2 0 00-2 2v3a2 2 0 002 2h3a2 2 0 002-2V8a2 2 0 00-2-2H8zm3 1H8a1 1 0 00-1 1v3a1 1 0 001 1h3a1 1 0 001-1V8a1 1 0 00-1-1zM8 15a2 2 0 00-2 2v3a2 2 0 002 2h3a2 2 0 002-2v-3a2 2 0 00-2-2H8zm3 1H8a1 1 0 00-1 1v3a1 1 0 001 1h3a1 1 0 001-1v-3a1 1 0 00-1-1zM15 8a2 2 0 012-2h3a2 2 0 012 2v3a2 2 0 01-2 2h-3a2 2 0 01-2-2V8zm2-1h3a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1V8a1 1 0 011-1z" /><path fill="currentColor" d="M18 19h-3v-1h3v-3h1v3h3v1h-3v3h-1v-3z" /></svg>
            </button>
            {hdrMenu === 'presets' && (
              <div onClick={(e) => e.stopPropagation()} className="absolute right-[68px] top-[38px] z-30 w-[236px] rounded-[12px] border border-[#ebebeb] bg-white py-2 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                <button
                  type="button"
                  onClick={() => {
                    const name = window.prompt('Preset name', `${symbol} ${orderType}`);
                    if (!name?.trim()) return;
                    const next = [{ id: `op_${Date.now()}`, name: name.trim(), orderType, marginInput, tpPips, slPips }, ...presets];
                    setPresets(next);
                    try { window.localStorage.setItem('tv_order_presets_v1', JSON.stringify(next)); } catch { /* ignore */ }
                  }}
                  className="mx-2 flex h-[36px] w-[calc(100%-16px)] items-center gap-2.5 rounded-[8px] px-2.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 16V9m0 0-3 3m3-3 3 3M6 19h12a4 4 0 0 0 1-7.87A5.5 5.5 0 0 0 8.2 9.5 3.5 3.5 0 0 0 6 19z" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <span>Save order preset…</span>
                </button>
                <div className="my-2 h-px bg-[#ebebeb]" />
                {presets.length === 0 ? (
                  <div className="flex flex-col items-center py-4 text-center">
                    <svg viewBox="0 0 48 44" width="44" height="40" fill="none" stroke="#000000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mb-2">
                      <ellipse cx="24" cy="11" rx="10" ry="3.5" />
                      <path d="M18 10a6 5 0 0 1 12 0" />
                      <path d="M16 14 7 36M32 14l9 22" />
                      <path d="M21 29l5-5 3 3-5 5-4 1 1-4z" />
                    </svg>
                    <span className="text-[13.5px] text-[#000000]">No order presets created yet</span>
                  </div>
                ) : (
                  <div className="max-h-[140px] overflow-y-auto px-1">
                    {presets.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => { setOrderType(pr.orderType); setMarginInput(pr.marginInput); setTpPips(pr.tpPips); setSlPips(pr.slPips); setHdrMenu(null); }}
                        className="flex h-[32px] w-full items-center rounded-[6px] px-2.5 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                      >
                        <span className="truncate">{pr.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              title="More options"
              onClick={(e) => { e.stopPropagation(); setHdrMenu((m) => (m === 'more' ? null : 'more')); }}
              className={cn('flex h-[34px] w-[34px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] dark:hover:bg-[#2a2e39] cursor-pointer', hdrMenu === 'more' && 'bg-[#f2f2f2]')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28"><path fill="currentColor" d="M7.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zm9.5-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 14.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0z" /></svg>
            </button>
            {hdrMenu === 'more' && (
              <div onClick={(e) => e.stopPropagation()} className="absolute right-[34px] top-[38px] z-30 w-[240px] rounded-[12px] border border-[#ebebeb] bg-white py-2 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                <button
                  type="button"
                  onClick={() => { setDockedRight((v) => !v); setPos(null); setHdrMenu(null); }}
                  className="flex h-[34px] w-full items-center gap-2.5 px-3.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M16 4l4 4-3.5 3.5L15 16l-7-7 4.5-1.5L16 4zM9 15l-5 5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <span>{dockedRight ? 'Undock window' : 'Dock to right'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { window.dispatchEvent(new CustomEvent('tv-open-settings-modal')); setHdrMenu(null); }}
                  className="flex h-[34px] w-full items-center gap-2.5 px-3.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="18" height="18" fill="currentColor"><path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /><path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" /></svg>
                  <span>Trading settings…</span>
                </button>
                <div className="my-1.5 h-px bg-[#ebebeb]" />
                <button
                  type="button"
                  onClick={() => setSlRiskQty((v) => !v)}
                  className="flex h-[34px] w-full items-center gap-2.5 px-3.5 text-[14px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                >
                  <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border text-[11px]', slRiskQty ? 'border-[#222222] bg-[#222222] text-white' : 'border-[#8c8c8c]')}>{slRiskQty ? '✓' : ''}</span>
                  <span>SL enables quantity in risk</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order ticket"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-[6px] hover:bg-[#f2f2f2] dark:hover:bg-[#2a2e39] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path stroke="currentColor" strokeWidth="1.2" d="M7 6l15 15m0-15L7 21" /></svg>
            </button>
          </div>
        </div>

        {/* Sell / Spread / Buy Switch (exact TV console colors, weight & bottom-aligned spread pill) */}
        <div className="relative grid grid-cols-2 rounded-[12px] bg-[#f2f2f2] dark:bg-[#131722] overflow-hidden mb-4">
          <button
            type="button"
            onClick={() => onSideChange('SELL')}
            className={cn(
              'flex flex-col items-start rounded-l-[12px] px-[10px] py-[5px] text-left transition-colors cursor-pointer',
              side === 'SELL' ? 'bg-[#fccbcd] text-[#cc2f3c]' : 'bg-[#f2f2f2] text-[#000000] hover:bg-[#e8e8e8]',
            )}
          >
            <span className="text-[12.5px] font-medium leading-[16px]">Sell</span>
            <span className="text-[16px] font-normal tabular-nums leading-[22px]">{fmt(bid)}</span>
          </button>
          <span className="pointer-events-none absolute left-1/2 bottom-[6px] -translate-x-1/2 inline-flex h-[16px] items-center justify-center rounded-[4px] bg-white px-[8px] text-[11px] font-normal leading-[16px] text-[#000000] tabular-nums">
            {spread}
          </span>
          <button
            type="button"
            onClick={() => onSideChange('BUY')}
            className={cn(
              'flex flex-col items-end rounded-r-[12px] px-[10px] py-[5px] text-right transition-colors cursor-pointer',
              side === 'BUY' ? 'bg-[#bbd9fb] text-[#1e53e5]' : 'bg-[#f2f2f2] text-[#000000] hover:bg-[#e8e8e8]',
            )}
          >
            <span className="text-[12.5px] font-medium leading-[16px]">Buy</span>
            <span className="text-[16px] font-normal tabular-nums leading-[22px]">{fmt(ask)}</span>
          </button>
        </div>

        {/* Market / Limit / Stop Tabs */}
        <div className="grid grid-cols-3 border-b border-[#ebebeb] dark:border-[#2a2e39] mb-4 text-[14px]">
          {(['Market', 'Limit', 'Stop'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setOrderType(t)}
              className={cn(
                'pb-[10px] leading-[18px] transition-colors cursor-pointer border-b-2',
                orderType === t
                  ? 'border-[#000000] font-medium text-[#000000] dark:border-white dark:text-white'
                  : 'border-transparent font-normal text-[#707070] hover:text-[#000000]',
              )}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Limit / Stop Price */}
        {orderType !== 'Market' && (
          <div className="mb-2.5">
            <div className="text-[13px] text-[#707070] mb-1">Price</div>
            <div className="flex h-[34px] items-center justify-between rounded-[8px] border border-[#ebebeb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3 gap-2">
              <input
                type="number"
                step="any"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={fmt(activePrice)}
                className="w-full bg-transparent text-[14px] font-normal tabular-nums outline-none"
              />
              <SwapArrows />
              <span className="text-[12.5px] text-[#707070] shrink-0 text-right whitespace-nowrap tabular-nums">
                {side === 'SELL' ? 'Bid' : 'Ask'}
                {activePrice !== null && Number(limitPrice) > 0 && Math.abs(Number(limitPrice) - activePrice) > 0
                  ? ` ${Number(limitPrice) < activePrice ? '-' : '+'} ${Math.round(Math.abs(Number(limitPrice) - activePrice) / pipSize)}`
                  : ''}
              </span>
            </div>
          </div>
        )}

        {/* USD Margin / % Balance + Live Slider */}
        <div className="relative mb-3.5">
          <div className="relative inline-block mb-1.5">
            <button
              type="button"
              onClick={() => { setSizeMenuOpen((v) => !v); setTpMenuOpen(false); }}
              className="flex items-center gap-1 text-[13px] text-[#707070] hover:text-[#000000] cursor-pointer"
            >
              <span>{sizeLabel}</span>
              <ChevronDown className={cn('transition-transform', sizeMenuOpen && 'rotate-180')} />
            </button>
            {sizeMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setSizeMenuOpen(false)} />
                <div className="absolute left-0 top-[22px] z-30 w-[186px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                  {([
                    ['Units', false],
                    ['USD margin', true],
                    ['% balance', true],
                    ['Risk USD', true],
                    ['Risk % balance', true],
                  ] as const).map(([lbl, hasInfo]) => {
                    const active = sizeLabel === lbl;
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => {
                          setSizeLabel(lbl);
                          setSizeMode(lbl.includes('%') ? 'pct' : 'usd');
                          setSizeMenuOpen(false);
                        }}
                        className={cn(
                          'flex h-[34px] w-full items-center gap-2 rounded-[8px] px-2.5 text-left text-[14px] cursor-pointer',
                          active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                        )}
                      >
                        <span>{lbl}</span>
                        {hasInfo && (
                          <span className={cn('inline-flex h-[15px] w-[15px] items-center justify-center rounded-full text-[10px] font-semibold', active ? 'bg-white/80 text-[#222222]' : 'bg-[#b2b5be] text-white')}>
                            i
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#ebebeb] dark:border-[#363a45] bg-white dark:bg-[#131722] px-3 gap-2">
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
            <div className="relative flex justify-end">
              <button
                type="button"
                onClick={() => { setSizeRightMenuOpen((v) => !v); setSizeMenuOpen(false); setTpMenuOpen(false); setSlMenuOpen(false); }}
                className={cn('inline-flex items-center justify-end gap-1 rounded-[5px] px-1.5 py-0.5 text-[13px] font-normal text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] whitespace-nowrap tabular-nums cursor-pointer', sizeRightMenuOpen && 'bg-[#f2f2f2] text-[#000000]')}
              >
                <span>
                  {sizeMode === 'pct'
                    ? `${qtyText} units`
                    : `${pctBalance.toFixed(2)} % balance`}
                </span>
                <ChevronDown className={cn('transition-transform', sizeRightMenuOpen && 'rotate-180')} />
              </button>
              {sizeRightMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSizeRightMenuOpen(false)} />
                  <div className="absolute right-0 top-[26px] z-30 w-[196px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                    {([
                      ['Units', qtyText],
                      ['USD margin', marginNum.toFixed(2)],
                      ['% balance', pctBalance.toFixed(2)],
                      ['Risk USD', ((Number(slPips) || 0) * pipValue).toFixed(2)],
                      ['Risk % balance', (((Number(slPips) || 0) * pipValue / PAPER_BALANCE) * 100).toFixed(2)],
                    ] as const).map(([lbl, val]) => {
                      const active = sizeLabel === lbl;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => {
                            setSizeLabel(lbl);
                            setSizeMode(lbl.includes('%') ? 'pct' : 'usd');
                            setSizeRightMenuOpen(false);
                          }}
                          className={cn(
                            'flex h-[32px] w-full items-center justify-between rounded-[7px] px-2.5 text-[13.5px] font-normal cursor-pointer',
                            active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          <span>{lbl}</span>
                          <span className={cn('tabular-nums text-[12.5px]', active ? 'text-white/90' : 'text-[#707070]')}>{val}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

        </div>

        {/* Calculated Summary Card (exact TV console spec: #f9f9f9, 8px radius, 10px 12px pad, 400-weight values) */}
        <div className="rounded-[8px] bg-[#f9f9f9] dark:bg-[#131722] px-[12px] py-[10px] mb-3.5 space-y-2 text-[14px] font-normal">
          <div className="flex justify-between">
            <span className="text-[#707070]">Trade value ({LEVERAGE}x)</span>
            <span className="font-normal tabular-nums text-[#000000]">
              {tradeValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
              <span className="text-[11px] font-normal text-[#000000]">USD</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#707070]">Available margin</span>
            <span className="font-normal tabular-nums text-[#000000]">
              {availableMargin.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
              <span className="text-[11px] font-normal text-[#000000]">USD</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#707070]">Pip value</span>
            <span className="font-normal tabular-nums text-[#000000]">
              {pipValue.toFixed(2)} <span className="text-[11px] font-normal text-[#000000]">USD</span>
            </span>
          </div>
        </div>

        {/* Exits (Collapsible) */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setExitsOpen((o) => !o)}
            className="flex w-full items-center justify-between text-[14px] font-semibold leading-[18px] text-[#000000] mb-2.5 cursor-pointer"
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
                <div className="relative flex items-center justify-between mb-1.5">
                  <button
                    type="button"
                    onClick={() => { setTpMenuOpen((v) => !v); setSizeMenuOpen(false); }}
                    className="flex items-center gap-1 text-[13px] text-[#707070] hover:text-[#000000] cursor-pointer"
                  >
                    <span>Take profit {tpUnit.toLowerCase()}</span>
                    <ChevronDown className={cn('transition-transform', tpMenuOpen && 'rotate-180')} />
                  </button>
                  {tpMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setTpMenuOpen(false)} />
                      <div className="absolute left-0 bottom-[22px] z-30 w-[190px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                        {([
                          ['Price', false],
                          ['Pips', true],
                          ['% price', true],
                          ['Reward USD', true],
                          ['Reward % balance', true],
                        ] as const).map(([lbl, hasInfo]) => {
                          const active = tpUnit === lbl;
                          return (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => { setTpUnit(lbl); setTpMenuOpen(false); }}
                              className={cn(
                                'flex h-[34px] w-full items-center gap-2 rounded-[8px] px-2.5 text-left text-[14px] cursor-pointer',
                                active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                              )}
                            >
                              <span>{lbl}</span>
                              {hasInfo && (
                                <span className={cn('inline-flex h-[15px] w-[15px] items-center justify-center rounded-full text-[10px] font-semibold', active ? 'bg-white/80 text-[#222222]' : 'bg-[#b2b5be] text-white')}>
                                  i
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tpOn}
                    onClick={() => setTpOn((v) => !v)}
                    className={cn(
                      'relative h-[20px] w-[38px] rounded-[20px] transition-colors cursor-pointer',
                      tpOn ? 'bg-[#222222] dark:bg-white' : 'bg-[#9c9c9c]',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-[2px] h-[16px] w-[16px] rounded-full bg-white shadow transition-all',
                        tpOn ? 'left-[20px]' : 'left-[2px]',
                      )}
                    />
                  </button>
                </div>
                <div
                  className={cn(
                    'grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#ebebeb] dark:border-[#363a45] px-3 gap-2',
                    !tpOn ? 'bg-[#f9f9f9] text-[#b8b8b8]' : 'bg-white dark:bg-[#131722]',
                  )}
                >
                  <input
                    type="number"
                    step="any"
                    disabled={!tpOn}
                    value={tpUnit === 'Price' ? (tpTargetPrice !== null ? tpTargetPrice.toFixed(decimals) : '') : tpPips}
                    onChange={(e) => {
                      if (tpUnit === 'Price' && effectiveEntry !== null) {
                        const target = Number(e.target.value);
                        if (Number.isFinite(target)) {
                          setTpPips(Math.max(0.1, ((target - effectiveEntry) * dir) / pipSize).toFixed(1));
                        }
                      } else {
                        setTpPips(e.target.value);
                      }
                    }}
                    className="w-full bg-transparent text-[14px] font-normal tabular-nums outline-none"
                  />
                  <button
                    type="button"
                    title="Swap Pips / Price"
                    onClick={() => setTpUnit((u) => (u === 'Price' ? 'Pips' : 'Price'))}
                    className="flex h-6 w-6 items-center justify-center rounded-[5px] hover:bg-[#f2f2f2] cursor-pointer"
                  >
                    <SwapArrows />
                  </button>
                  <div className="relative flex justify-end">
                    <button
                      type="button"
                      onClick={() => { setTpRightMenuOpen((v) => !v); setSlRightMenuOpen(false); setTpMenuOpen(false); setSlMenuOpen(false); }}
                      className={cn('inline-flex items-center justify-end gap-1 rounded-[5px] px-1.5 py-0.5 text-[13px] font-normal text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] whitespace-nowrap tabular-nums cursor-pointer', tpRightMenuOpen && 'bg-[#f2f2f2] text-[#000000]')}
                    >
                      <span>{tpUnit === 'Price' ? `${(Number(tpPips) || 0).toFixed(1)} pips` : `${fmt(tpTargetPrice)} price`}</span>
                      <ChevronDown className={cn('transition-transform', tpRightMenuOpen && 'rotate-180')} />
                    </button>
                    {tpRightMenuOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setTpRightMenuOpen(false)} />
                        <div className="absolute right-0 bottom-[26px] z-30 w-[200px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                          {([
                            ['Price', `${fmt(tpTargetPrice)}`],
                            ['% price', `${effectiveEntry ? (((Number(tpPips) || 0) * pipSize / effectiveEntry) * 100).toFixed(2) : '0.00'}`],
                            ['Reward USD', `${((Number(tpPips) || 0) * pipValue).toFixed(2)}`],
                            ['Reward % balance', `${(((Number(tpPips) || 0) * pipValue / PAPER_BALANCE) * 100).toFixed(2)}`],
                          ] as const).map(([lbl, val]) => {
                            const active = tpUnit === lbl || (tpUnit === 'Pips' && lbl === 'Price');
                            return (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => { setTpUnit(lbl); setTpRightMenuOpen(false); }}
                                className={cn(
                                  'flex h-[34px] w-full items-center justify-between rounded-[8px] px-2.5 text-[14px] font-normal cursor-pointer',
                                  active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                                )}
                              >
                                <span>{lbl}</span>
                                <span className={cn('tabular-nums text-[13px]', active ? 'text-white/90' : 'text-[#707070]')}>{val}</span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Stop Loss */}
              <div>
                <div className="relative flex items-center justify-between mb-1.5">
                  <button
                    type="button"
                    onClick={() => { setSlMenuOpen((v) => !v); setTpMenuOpen(false); setSizeMenuOpen(false); }}
                    className="flex items-center gap-1 text-[13px] text-[#707070] hover:text-[#000000] cursor-pointer"
                  >
                    <span>Stop loss {slUnit.toLowerCase()}</span>
                    <ChevronDown className={cn('transition-transform', slMenuOpen && 'rotate-180')} />
                  </button>
                  {slMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setSlMenuOpen(false)} />
                      <div className="absolute left-0 bottom-[22px] z-30 w-[186px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                        {([
                          ['Price', false],
                          ['Pips', true],
                          ['% price', true],
                          ['Risk USD', true],
                          ['Risk % balance', true],
                        ] as const).map(([lbl, hasInfo]) => {
                          const active = slUnit === lbl;
                          return (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => { setSlUnit(lbl); setSlMenuOpen(false); }}
                              className={cn(
                                'flex h-[34px] w-full items-center gap-2 rounded-[8px] px-2.5 text-left text-[14px] cursor-pointer',
                                active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                              )}
                            >
                              <span>{lbl}</span>
                              {hasInfo && (
                                <span className={cn('inline-flex h-[15px] w-[15px] items-center justify-center rounded-full text-[10px] font-semibold', active ? 'bg-white/80 text-[#222222]' : 'bg-[#b2b5be] text-white')}>
                                  i
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={slOn}
                    onClick={() => setSlOn((v) => !v)}
                    className={cn(
                      'relative h-[20px] w-[38px] rounded-[20px] transition-colors cursor-pointer',
                      slOn ? 'bg-[#222222] dark:bg-white' : 'bg-[#9c9c9c]',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-[2px] h-[16px] w-[16px] rounded-full bg-white shadow transition-all',
                        slOn ? 'left-[20px]' : 'left-[2px]',
                      )}
                    />
                  </button>
                </div>
                <div
                  className={cn(
                    'grid grid-cols-[1fr_auto_1fr] h-[34px] items-center rounded-[8px] border border-[#ebebeb] dark:border-[#363a45] px-3 gap-2',
                    !slOn ? 'bg-[#f9f9f9] text-[#b8b8b8]' : 'bg-white dark:bg-[#131722]',
                  )}
                >
                  <input
                    type="number"
                    step="any"
                    disabled={!slOn}
                    value={slUnit === 'Price' ? (slTargetPrice !== null ? slTargetPrice.toFixed(decimals) : '') : slPips}
                    onChange={(e) => {
                      if (slUnit === 'Price' && effectiveEntry !== null) {
                        const target = Number(e.target.value);
                        if (Number.isFinite(target)) {
                          setSlPips(Math.max(0.1, ((effectiveEntry - target) * dir) / pipSize).toFixed(1));
                        }
                      } else {
                        setSlPips(e.target.value);
                      }
                    }}
                    className="w-full bg-transparent text-[14px] font-normal tabular-nums outline-none"
                  />
                  <button
                    type="button"
                    title="Swap Pips / Price"
                    onClick={() => setSlUnit((u) => (u === 'Price' ? 'Pips' : 'Price'))}
                    className="flex h-6 w-6 items-center justify-center rounded-[5px] hover:bg-[#f2f2f2] cursor-pointer"
                  >
                    <SwapArrows />
                  </button>
                  <div className="relative flex justify-end">
                    <button
                      type="button"
                      onClick={() => { setSlRightMenuOpen((v) => !v); setTpRightMenuOpen(false); setTpMenuOpen(false); setSlMenuOpen(false); }}
                      className={cn('inline-flex items-center justify-end gap-1 rounded-[5px] px-1.5 py-0.5 text-[13px] font-normal text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] whitespace-nowrap tabular-nums cursor-pointer', slRightMenuOpen && 'bg-[#f2f2f2] text-[#000000]')}
                    >
                      <span>{slUnit === 'Price' ? `${(Number(slPips) || 0).toFixed(1)} pips` : `${fmt(slTargetPrice)} price`}</span>
                      <ChevronDown className={cn('transition-transform', slRightMenuOpen && 'rotate-180')} />
                    </button>
                    {slRightMenuOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setSlRightMenuOpen(false)} />
                        <div className="absolute right-0 bottom-[26px] z-30 w-[200px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                          {([
                            ['Price', `${fmt(slTargetPrice)}`],
                            ['% price', `${effectiveEntry ? (((Number(slPips) || 0) * pipSize / effectiveEntry) * 100).toFixed(2) : '0.00'}`],
                            ['Risk USD', `${((Number(slPips) || 0) * pipValue).toFixed(2)}`],
                            ['Risk % balance', `${(((Number(slPips) || 0) * pipValue / PAPER_BALANCE) * 100).toFixed(2)}`],
                          ] as const).map(([lbl, val]) => {
                            const active = slUnit === lbl || (slUnit === 'Pips' && lbl === 'Price');
                            return (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => { setSlUnit(lbl); setSlRightMenuOpen(false); }}
                                className={cn(
                                  'flex h-[34px] w-full items-center justify-between rounded-[8px] px-2.5 text-[14px] font-normal cursor-pointer',
                                  active ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                                )}
                              >
                                <span>{lbl}</span>
                                <span className={cn('tabular-nums text-[13px]', active ? 'text-white/90' : 'text-[#707070]')}>{val}</span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
              {/* Risk / Reward (shown when both TP & SL are ON) */}
              {tpOn && slOn && (Number(slPips) || 0) > 0 && (
                <>
                  <div className="flex items-center justify-between rounded-[8px] bg-[#f9f9f9] dark:bg-[#131722] px-[12px] py-[9px] text-[14px] font-normal">
                    <span className="text-[#707070]">Risk / Reward</span>
                    <span className="font-normal tabular-nums text-[#000000]">
                      {((Number(tpPips) || 0) / Math.max(0.0001, Number(slPips) || 1)).toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (exitLevels.length === 0) {
                        const l1 = `lv_${Date.now()}_1`;
                        const l2 = `lv_${Date.now()}_2`;
                        setExitLevels([
                          { id: l1, pct: 75, tp: tpPips, sl: slPips },
                          { id: l2, pct: 25, tp: tpPips, sl: slPips },
                        ]);
                        setActiveLevelId(l2);
                      }
                      setExitLevelsOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 pt-0.5 text-[14px] font-normal text-[#2962ff] hover:text-[#1e53e5] cursor-pointer"
                  >
                    <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M7 1.5v11M1.5 7h11" /></svg>
                    <span>Add level</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Time in force (Limit / Stop) — exact TV dropdown matching Img 1 */}
        {orderType !== 'Market' && (
          <div className="relative mb-3">
            <div className="text-[13px] text-[#707070] mb-1">Time in force</div>
            <button
              type="button"
              onClick={() => setTifOpen((v) => !v)}
              className={cn(
                'flex h-[34px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] text-[#000000] cursor-pointer',
                tifOpen ? 'border-[#000000]' : 'border-[#ebebeb] hover:border-[#b2b5be]',
              )}
            >
              <span>{tif}</span>
              <ChevronDown className={cn('text-[#000000] transition-transform', tifOpen && 'rotate-180')} />
            </button>
            {tifOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setTifOpen(false)} />
                <div className="absolute left-0 right-0 top-[58px] z-30 rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                  {(['Day', 'Week', 'Month', 'GTD'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => { setTif(opt); setTifOpen(false); }}
                      className={cn(
                        'flex h-[34px] w-full items-center rounded-[8px] px-3 text-left text-[14px] cursor-pointer',
                        tif === opt ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                      )}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Submit (exact TV console spec: 55.5px, 12px radius, #2962ff Buy) */}
        <button
          type="button"
          onClick={handlePlaceOrder}
          className={cn(
            'flex h-[56px] w-full flex-col items-center justify-center rounded-[12px] border text-white transition-opacity hover:opacity-95 cursor-pointer active:scale-[0.99]',
            side === 'SELL' ? 'border-[#f23645] bg-[#f23645]' : 'border-[#2962ff] bg-[#2962ff]',
          )}
        >
          <span className="text-[16px] font-semibold leading-tight">{side === 'SELL' ? 'Sell' : 'Buy'}</span>
          <span className="text-[13px] font-normal opacity-95 uppercase mt-0.5">
            {qtyText} {symbol} {orderType !== 'Market' ? `@ ${fmt(effectiveEntry)} ` : ''}
            {orderType}
          </span>
        </button>
        </>
        )}
      </div>
    </>
  );
}
