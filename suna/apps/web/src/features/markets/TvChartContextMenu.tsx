'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Props {
  x: number;
  y: number;
  symbol: string;
  price: number | null;
  indicatorCount: number;
  container: HTMLElement | null;
  onClose: () => void;
  onResetView: () => void;
  onPaste: () => void;
  onAddAlert: (price: number | null) => void;
  onQuickOrder: (side: 'buy' | 'sell', type: 'limit' | 'stop', price: number | null) => void;
  onRemoveIndicators: () => void;
  onOpenSettings: () => void;
  onOpenObjectTree: () => void;
  onGetBars?: () => Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
  onApplyTemplate?: (style: string) => void;
}

const FONT = '"Trebuchet MS", Arial, sans-serif';

function fmtPrice(p: number | null): string {
  if (p == null || !Number.isFinite(p)) return '—';
  if (Math.abs(p) >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(p) >= 1) return p.toFixed(4);
  return p.toFixed(5);
}

export default function TvChartContextMenu({
  x,
  y,
  symbol,
  price,
  indicatorCount,
  container,
  onClose,
  onResetView,
  onPaste,
  onAddAlert,
  onQuickOrder,
  onRemoveIndicators,
  onOpenSettings,
  onOpenObjectTree,
  onGetBars,
  onApplyTemplate,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [dragging, setDragging] = useState(false);
  const [lockCursor, setLockCursor] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; style: string }>>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('vela-tv-chart-templates-v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => {
    void fetch('/api/charts/state?kind=templates&key=trading')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.ok && Array.isArray(j.items) && j.items.length > 0) {
          setTemplates(j.items);
          try { window.localStorage.setItem('vela-tv-chart-templates-v1', JSON.stringify(j.items)); } catch { /* ignore */ }
        }
      })
      .catch(() => {});
  }, []);

  const persistTemplates = (next: Array<{ id: string; name: string; style: string }>) => {
    setTemplates(next);
    try {
      window.localStorage.setItem('vela-tv-chart-templates-v1', JSON.stringify(next));
    } catch { /* ignore */ }
    void fetch('/api/charts/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'templates', key: 'trading', items: next }),
    }).catch(() => {});
  };

  const saveTemplate = () => {
    const name = window.prompt('Template name', `${symbol} template`);
    if (!name?.trim()) return;
    const next = [{ id: `tpl_${Date.now()}`, name: name.trim(), style: 'candles' }, ...templates].slice(0, 12);
    persistTemplates(next);
  };

  const bars = tableOpen ? (onGetBars?.() ?? []).slice(-200).reverse() : [];

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setPos({
      left: Math.max(6, Math.min(x, cw - w - 6)),
      top: Math.max(6, Math.min(y, ch - h - 6)),
    });
  }, [x, y, container]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const pStr = fmtPrice(price);
  const itemCls =
    'flex w-full items-center gap-2.5 px-3 py-[5px] text-left text-[14px] leading-[22px] text-[#131722] hover:bg-[#f0f3fa] transition-colors cursor-inherit';
  const hintCls = 'ml-auto pl-5 text-[12px] text-[#787b86] whitespace-nowrap';
  const sep = <div className="my-1 h-px bg-[#ebebeb]" />;

  const run = (fn: () => void) => () => {
    if (dragRef.current?.moved) return;
    onClose();
    fn();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    dragRef.current = { sx, sy, ox: pos.left, oy: pos.top, moved: false };
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.sx;
      const dy = ev.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 3) return;
      d.moved = true;
      setDragging(true);
      const cw = container?.clientWidth ?? window.innerWidth;
      const ch = container?.clientHeight ?? window.innerHeight;
      const w = ref.current?.offsetWidth ?? 292;
      const h = ref.current?.offsetHeight ?? 400;
      setPos({
        left: Math.max(6, Math.min(d.ox + dx, cw - w - 6)),
        top: Math.max(6, Math.min(d.oy + dy, ch - h - 6)),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const wasMoved = dragRef.current?.moved ?? false;
      setDragging(false);
      if (wasMoved) {
        window.setTimeout(() => { dragRef.current = null; }, 0);
      } else {
        dragRef.current = null;
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        left: pos.left,
        top: pos.top,
        zIndex: 60,
        minWidth: 292,
        fontFamily: FONT,
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        cursor: dragging ? 'grabbing' : 'grab',
      }}
      className="rounded-[8px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.10)] select-none"
      onPointerDown={handlePointerDown}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button type="button" className={itemCls} onClick={run(onResetView)}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M8.5 14a5.5 5.5 0 1 0 1.6-3.9L8.5 11.7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8.5 7.5v4.2h4.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>Reset chart view</span>
        <span className={hintCls}>Alt + R</span>
      </button>

      {sep}

      <button
        type="button"
        className={itemCls}
        onClick={run(() => {
          if (price != null && navigator.clipboard) {
            void navigator.clipboard.writeText(pStr.replace(/,/g, ''));
          }
        })}
      >
        <span className="size-7 shrink-0" />
        <span>Copy price {pStr}</span>
      </button>
      <button type="button" className={itemCls} onClick={run(onPaste)}>
        <span className="size-7 shrink-0" />
        <span>Paste</span>
        <span className={hintCls}>Ctrl + V</span>
      </button>

      {sep}

      <button type="button" className={itemCls} onClick={run(() => onAddAlert(price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor">
            <path d="m19.54 4.5 3.96 4.32-.74.68-3.96-4.32.74-.68ZM7.46 4.5 3.5 8.82l.74.68L8.2 5.18l-.74-.68ZM19.74 10.33A7.5 7.5 0 0 1 21 14.5v.5h1v-.5a8.5 8.5 0 1 0-8.5 8.5h.5v-1h-.5a7.5 7.5 0 1 1 6.24-11.67Z" />
            <path d="M13 9v5h-3v1h4V9h-1ZM19 20v-4h1v4h4v1h-4v4h-1v-4h-4v-1h4Z" />
          </svg>
        </span>
        <span className="truncate">Add alert on {symbol} at {pStr}…</span>
        <span className={hintCls}>Alt + A</span>
      </button>
      <button type="button" className={itemCls} onClick={run(() => onQuickOrder('sell', 'limit', price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M9.5 11.5 14 16l4.5-4.5M9.5 16 14 20.5 18.5 16" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="truncate">Sell 1 {symbol} @ {pStr} limit</span>
        <span className={hintCls}>Alt + Shift + S</span>
      </button>
      <button type="button" className={itemCls} onClick={run(() => onQuickOrder('buy', 'stop', price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M9.5 16.5 14 12l4.5 4.5M9.5 12 14 7.5 18.5 12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="truncate">Buy 1 {symbol} @ {pStr} stop</span>
      </button>
      <button type="button" className={itemCls} onClick={run(() => onQuickOrder('buy', 'limit', price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M14.5 21.5h-7a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5" strokeLinecap="round" />
            <path d="M8.5 16 12 12.5l3 3 4-4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M19.5 16.5v6m-3-3h6" strokeLinecap="round" />
          </svg>
        </span>
        <span className="truncate">Add order on {symbol} at {pStr}…</span>
        <span className={hintCls}>Shift + T</span>
      </button>

      {sep}

      <button type="button" className={itemCls} onClick={() => setLockCursor((v) => !v)}>
        <span className="size-7 shrink-0" />
        <span>{lockCursor ? 'Unlock' : 'Lock'} vertical cursor line by time</span>
      </button>

      {sep}

      <button type="button" className={itemCls} onClick={() => setTableOpen(true)}>
        <span className="size-7 shrink-0" />
        <span>Table view</span>
      </button>
      <button type="button" className={itemCls} onClick={run(onOpenObjectTree)}>
        <span className="size-7 shrink-0" />
        <span>Object tree</span>
      </button>
      <div
        className="relative"
        onMouseEnter={() => setTemplateMenuOpen(true)}
        onMouseLeave={() => setTemplateMenuOpen(false)}
      >
        <button
          type="button"
          className={itemCls}
          onClick={() => setTemplateMenuOpen((v) => !v)}
        >
          <span className="size-7 shrink-0" />
          <span>Chart template</span>
          <span className="ml-auto pl-5 flex text-[#787b86]">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 3.5 4.5 4.5L6 12.5" />
            </svg>
          </span>
        </button>
        {templateMenuOpen && (
          <div
            style={{ fontFamily: FONT }}
            className="absolute left-full top-0 ml-1 min-w-[210px] rounded-[8px] border border-[#e0e3eb] bg-white py-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)] z-[70]"
          >
            <button type="button" className={itemCls} onClick={saveTemplate}>
              <span>Save as template…</span>
            </button>
            <button
              type="button"
              className={itemCls}
              onClick={run(() => {
                onApplyTemplate?.('candles');
                onResetView();
              })}
            >
              <span>Reset to default</span>
            </button>
            {templates.length > 0 && sep}
            {templates.map((tpl) => (
              <div key={tpl.id} className="flex items-center justify-between px-3 py-1 hover:bg-[#f0f3fa]">
                <button
                  type="button"
                  className="flex-1 text-left text-[13.5px] text-[#131722] truncate cursor-pointer"
                  onClick={run(() => onApplyTemplate?.(tpl.style))}
                >
                  {tpl.name}
                </button>
                <button
                  type="button"
                  title="Delete template"
                  className="ml-2 text-[#787b86] hover:text-[#dc2626] cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = templates.filter((t) => t.id !== tpl.id);
                    persistTemplates(next);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {tableOpen && (
        <div
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) {
              setTableOpen(false);
              onClose();
            }
          }}
          className="fixed inset-0 z-[290] flex items-center justify-center bg-black/20 p-4"
        >
          <div
            style={{ fontFamily: FONT }}
            className="w-[720px] max-w-[94vw] max-h-[80vh] flex flex-col rounded-[12px] border border-[#e0e3eb] bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#ebebeb] px-4 py-3">
              <div className="text-[15px] font-semibold text-[#131722]">{symbol} — OHLCV Table ({bars.length} bars)</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!bars.length) return;
                    const csv = [
                      'time,open,high,low,close,volume',
                      ...bars.map((b) => `${new Date(b.time).toISOString()},${b.open},${b.high},${b.low},${b.close},${b.volume ?? 0}`),
                    ].join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${symbol}_ohlcv.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="rounded-[6px] border border-[#e0e3eb] px-2.5 py-1 text-[12px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={() => { setTableOpen(false); onClose(); }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto">
              <table className="w-full text-[12.5px] tabular-nums">
                <thead className="sticky top-0 bg-[#f8f9fd] text-[#787b86]">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Date/Time</th>
                    <th className="px-3 py-2 text-right font-medium">Open</th>
                    <th className="px-3 py-2 text-right font-medium">High</th>
                    <th className="px-3 py-2 text-right font-medium">Low</th>
                    <th className="px-3 py-2 text-right font-medium">Close</th>
                    <th className="px-3 py-2 text-right font-medium">Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0]">
                  {bars.map((b, idx) => (
                    <tr key={`${b.time}-${idx}`} className="hover:bg-[#f0f3fa]/60">
                      <td className="px-3 py-1.5 text-[#131722] whitespace-nowrap">{new Date(b.time).toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right text-[#131722]">{fmtPrice(b.open)}</td>
                      <td className="px-3 py-1.5 text-right text-[#089981]">{fmtPrice(b.high)}</td>
                      <td className="px-3 py-1.5 text-right text-[#f23645]">{fmtPrice(b.low)}</td>
                      <td className="px-3 py-1.5 text-right text-[#131722]">{fmtPrice(b.close)}</td>
                      <td className="px-3 py-1.5 text-right text-[#787b86]">{(b.volume ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                  {bars.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-[#787b86]">No bar data available.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {sep}

      <button type="button" className={itemCls} onClick={run(onRemoveIndicators)}>
        <span className="size-7 shrink-0" />
        <span>Remove {indicatorCount} indicator{indicatorCount === 1 ? '' : 's'}</span>
      </button>

      {sep}

      <button type="button" className={itemCls} onClick={run(onOpenSettings)}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor">
            <path fillRule="evenodd" d="M18 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            <path fillRule="evenodd" d="M8.5 5h11l5 9-5 9h-11l-5-9 5-9Zm-3.86 9L9.1 6h9.82l4.45 8-4.45 8H9.1l-4.45-8Z" />
          </svg>
        </span>
        <span>Settings…</span>
      </button>
    </div>
  );
}
