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
    'flex h-[32px] w-full items-center gap-2.5 px-3 text-left text-[14px] font-normal leading-[18px] text-[#000000] hover:bg-[#f2f2f2] transition-colors cursor-inherit';
  const hintCls = 'ml-auto pl-6 text-[12px] text-[#707070] whitespace-nowrap';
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
        minWidth: 360,
        fontFamily: FONT,
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
        cursor: dragging ? 'grabbing' : 'grab',
      }}
      className="rounded-[10px] border border-[#ebebeb] bg-white/95 py-[6px] shadow-[0_0_2px_#dbdbdb,0_3px_9px_#ebebeb,0_8px_24px_rgba(0,0,0,0.10)] backdrop-blur-sm select-none"
      onPointerDown={handlePointerDown}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button type="button" className={itemCls} onClick={run(onResetView)}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><g fill="none" fillRule="evenodd" stroke="currentColor"><path d="M6.5 15A8.5 8.5 0 1 0 15 6.5H8.5" /><path d="M12 10L8.5 6.5 12 3" /></g></svg>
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
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M19.9792 12.2892C19.7396 12.0142 19.3241 11.9812 19.044 12.2149L14.3924 16.098L14.072 16.3655L13.7516 16.098L9.10009 12.2149C8.82008 11.9812 8.40456 12.0142 8.16495 12.2892C7.92467 12.565 7.94981 12.9825 8.22144 13.2275L14.0721 18.504L19.9227 13.2275C20.1943 12.9825 20.2195 12.565 19.9792 12.2892ZM18.4032 11.4472C19.1009 10.8648 20.1362 10.9471 20.7332 11.6323C21.3318 12.3195 21.2692 13.3597 20.5924 13.9701L14.407 19.5486L14.0721 19.8506L13.7373 19.5486L7.55171 13.9701C6.87492 13.3597 6.81229 12.3195 7.41096 11.6323C8.00796 10.9471 9.04326 10.8648 9.74094 11.4473L14.072 15.0628L18.4032 11.4472Z" /></svg>
        </span>
        <span className="truncate">Sell 1 {symbol} @ {pStr} limit</span>
        <span className={hintCls}>Alt + Shift + S</span>
      </button>
      <button type="button" className={itemCls} onClick={run(() => onQuickOrder('buy', 'stop', price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none"><path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M19.9792 16.6205C19.7396 16.8955 19.3241 16.9285 19.044 16.6948L14.3924 12.8117L14.072 12.5442L13.7516 12.8117L9.10009 16.6947C8.82008 16.9285 8.40456 16.8955 8.16495 16.6205C7.92467 16.3447 7.94981 15.9272 8.22144 15.6822L14.0721 10.4057L19.9227 15.6822C20.1943 15.9272 20.2195 16.3447 19.9792 16.6205ZM18.4032 17.4624C19.1009 18.0448 20.1362 17.9626 20.7332 17.2774C21.3318 16.5902 21.2692 15.55 20.5924 14.9396L14.407 9.36109L14.0721 9.05908L13.7373 9.36109L7.55171 14.9396C6.87492 15.55 6.81229 16.5902 7.41096 17.2774C8.00796 17.9626 9.04326 18.0448 9.74094 17.4624L14.072 13.8468L18.4032 17.4624Z" /></svg>
        </span>
        <span className="truncate">Buy 1 {symbol} @ {pStr} stop</span>
      </button>
      <button type="button" className={itemCls} onClick={run(() => onQuickOrder('buy', 'limit', price))}>
        <span className="flex size-7 shrink-0 items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28"><path fill="currentColor" d="M22 6H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h10v1H6a2 2 0 0 1-2-2V7c0-1.1.9-2 2-2h16a2 2 0 0 1 2 2v8h-1V7a1 1 0 0 0-1-1m-6 6.77-3.41-2.48-.6.81 4 2.9 4-2.9-.58-.8zm-4 2.47L8.59 17.7l-.6-.8L12 14 16 16.9l-.59.81zM21 17v3h-3v1h3v3h1v-3h3v-1h-3v-3z" /></svg>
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
          <span className="ml-auto pl-5 flex text-[#707070]">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" d="M9.84 9 6.62 5.33l.76-.66L11.16 9l-3.78 4.33-.76-.66L9.84 9Z" /></svg>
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
