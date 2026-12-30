'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

const TV_FONT: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

const PLACEHOLDERS = [
  '{{strategy.order.action}}',
  '{{strategy.order.contracts}}',
  '{{strategy.order.price}}',
  '{{strategy.position_size}}',
  '{{ticker}}',
  '{{exchange}}',
  '{{close}}',
  '{{interval}}',
  '{{time}}',
];

export const STRATEGY_ALERTS_KEY = 'tv_strategy_alerts_v1';

export interface StrategyAlertRecord {
  id: string;
  symbol: string;
  condition: string;
  interval: string;
  expiration: string;
  name: string;
  message: string;
  notifications: {
    app: boolean;
    toast: boolean;
    email: boolean;
    webhook: boolean;
    webhookUrl: string;
    sound: boolean;
    plainText: boolean;
    schedule: '24/7' | 'Market hours' | 'Weekdays';
  };
  createdAt: number;
}

function TvCheck({
  checked,
  onChange,
  label,
  desc,
  hasHelp,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  desc: string;
  hasHelp?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={cn(
            'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors cursor-pointer',
            checked ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white' : 'border-[#b2b5be] bg-white',
          )}
        >
          {checked && (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 6.5 4.8 9.2 10 3" />
            </svg>
          )}
        </button>
        <span onClick={() => onChange(!checked)} className="text-[14px] font-medium text-[#131722] cursor-pointer">{label}</span>
        {hasHelp && (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="15" height="15" className="text-[#b2b5be]">
            <path fill="currentColor" fillRule="evenodd" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-1-4a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm2.83-3.52c-.49.43-.97.85-1.06 1.52H8.26c.08-1.18.74-1.69 1.32-2.13.49-.38.92-.71.92-1.37C10.5 6.67 9.82 6 9 6s-1.5.67-1.5 1.5V8H6v-.5a3 3 0 1 1 6 0c0 .96-.6 1.48-1.17 1.98Z" />
          </svg>
        )}
      </div>
      <div className="pl-[28px] text-[12.5px] leading-snug text-[#787b86]">{desc}</div>
    </div>
  );
}

function formatExpLabel(mode: string): string {
  const now = new Date();
  if (mode === 'open') return "Open-ended";
  if (mode === 'eod') {
    const d = new Date(now);
    d.setHours(23, 59, 0, 0);
    return `${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at 23:59`;
  }
  if (mode === '1w') {
    const d = new Date(now.getTime() + 7 * 86_400_000);
    return `${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  const d = new Date(now.getTime() + 30 * 86_400_000);
  return `${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function TvStrategyAlertModal({
  open,
  symbol,
  strategyLabel,
  onClose,
}: {
  open: boolean;
  symbol: string;
  strategyLabel: string;
  onClose: () => void;
}) {
  const [view, setView] = useState<'main' | 'message' | 'notifications'>('main');
  const [condition, setCondition] = useState(strategyLabel);
  const [condOpen, setCondOpen] = useState(false);
  const [interval, setIntervalVal] = useState('Same as chart');
  const [intOpen, setIntOpen] = useState(false);
  const [intGroups, setIntGroups] = useState({ sec: false, min: false, hrs: true, days: false });
  const [expMode, setExpMode] = useState<'open' | 'eod' | '1w' | '1m' | 'custom'>('1m');
  const [expOpen, setExpOpen] = useState(false);
  const [customExp, setCustomExp] = useState('');
  const [alertName, setAlertName] = useState('');
  const [message, setMessage] = useState(
    `${strategyLabel}: order {{strategy.order.action}} @ {{strategy.order.contracts}} filled on {{ticker}}. New strategy position is {{strategy.position_size}}`,
  );
  const [phOpen, setPhOpen] = useState(false);
  const [notif, setNotif] = useState({
    app: true,
    toast: true,
    email: false,
    webhook: false,
    webhookUrl: '',
    sound: false,
    plainText: false,
    schedule: '24/7' as '24/7' | 'Market hours' | 'Weekdays',
  });
  const [schedOpen, setSchedOpen] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ mx: number; my: number; x: number; y: number } | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setView('main');
      setCondition(strategyLabel);
      setMessage(`${strategyLabel}: order {{strategy.order.action}} @ {{strategy.order.contracts}} filled on {{ticker}}. New strategy position is {{strategy.position_size}}`);
      setDragOffset({ x: 0, y: 0 });
      setCondOpen(false);
      setIntOpen(false);
      setExpOpen(false);
    }
  }, [open, strategyLabel]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMove = (e: PointerEvent) => {
      const s = dragStartRef.current;
      if (!s) return;
      setDragOffset({ x: s.x + (e.clientX - s.mx), y: s.y + (e.clientY - s.my) });
    };
    const onUp = () => { dragStartRef.current = null; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const notifSummary = [
    notif.app && 'App',
    notif.toast && 'Toast',
    notif.email && 'Email',
    notif.webhook && 'Webhook',
    notif.sound && 'Sound',
  ].filter(Boolean).join(', ') || 'None';

  const expText = expMode === 'custom' && customExp ? customExp : formatExpLabel(expMode);

  const handleCreate = () => {
    const rec: StrategyAlertRecord = {
      id: `sa_${Date.now()}`,
      symbol,
      condition,
      interval,
      expiration: expText,
      name: alertName.trim() || `${symbol} · ${condition}`,
      message,
      notifications: notif,
      createdAt: Date.now(),
    };
    try {
      const prev = JSON.parse(window.localStorage.getItem(STRATEGY_ALERTS_KEY) || '[]');
      const next = Array.isArray(prev) ? [rec, ...prev] : [rec];
      window.localStorage.setItem(STRATEGY_ALERTS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('tv-strategy-alert-created', { detail: rec }));
    } catch { /* ignore storage errors */ }
    onClose();
  };

  return createPortal(
    <div
      style={TV_FONT}
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-transparent p-4 pointer-events-none"
    >
      <div
        style={{ transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }}
        className="pointer-events-auto flex w-full max-w-[410px] flex-col overflow-visible rounded-[14px] border border-[#e0e3eb] bg-white shadow-[0_14px_44px_rgba(19,23,34,0.18)]"
      >
        {/* MAIN VIEW */}
        {view === 'main' && (
          <>
            <div
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                dragStartRef.current = { mx: e.clientX, my: e.clientY, x: dragOffset.x, y: dragOffset.y };
              }}
              className="flex items-center justify-between px-5 pt-4 pb-3 cursor-grab active:cursor-grabbing select-none"
            >
              <div className="flex items-center gap-2 text-[19px] font-semibold text-[#131722]">
                <span>Create alert on</span>
                <span className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[15px] font-semibold text-[#131722] hover:bg-[#f0f3fa]">
                  <span>{symbol}</span>
                  <svg width="12" height="12" viewBox="0 0 18 18"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span title="Strategy order fill alert" className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#ff9800] text-[11px] font-bold leading-none text-white">!</span>
                <button
                  type="button"
                  onClick={onClose}
                  title="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18"><path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" /></svg>
                </button>
              </div>
            </div>

            <div className="px-5 pb-4 space-y-3">
              {/* Condition */}
              <div className="grid grid-cols-[96px_1fr_20px] items-center gap-2.5">
                <span className="text-[14px] text-[#787b86]">Condition</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setIntOpen(false); setExpOpen(false); setCondOpen((v) => !v); }}
                    className={cn(
                      'flex h-[36px] w-full items-center justify-between gap-2 rounded-[8px] border bg-white px-3 text-[14px] text-[#131722] cursor-pointer',
                      condOpen ? 'border-[#131722]' : 'border-[#ebebeb] hover:border-[#b2b5be]',
                    )}
                  >
                    <span className="truncate">{condition}</span>
                    <svg width="16" height="16" viewBox="0 0 18 18" className="shrink-0"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                  </button>
                  {condOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onMouseDown={() => setCondOpen(false)} />
                      <div className="absolute inset-x-0 top-[40px] z-20 rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_10px_28px_rgba(19,23,34,0.18)]">
                        {[
                          { id: 'Price', right: '' },
                          { id: strategyLabel, right: 'v12.0' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => { setCondition(opt.id); setCondOpen(false); }}
                            className={cn(
                              'flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-[14px] cursor-pointer',
                              condition === opt.id ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            <span className="truncate">{opt.id}</span>
                            {opt.right && <span className={cn('text-[12px]', condition === opt.id ? 'text-white/75' : 'text-[#787b86]')}>{opt.right}</span>}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16" className="text-[#b2b5be]">
                  <path fill="currentColor" fillRule="evenodd" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-1-4a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm2.83-3.52c-.49.43-.97.85-1.06 1.52H8.26c.08-1.18.74-1.69 1.32-2.13.49-.38.92-.71.92-1.37C10.5 6.67 9.82 6 9 6s-1.5.67-1.5 1.5V8H6v-.5a3 3 0 1 1 6 0c0 .96-.6 1.48-1.17 1.98Z" />
                </svg>
              </div>

              {/* Interval */}
              <div className="grid grid-cols-[96px_1fr_20px] items-center gap-2.5">
                <span className="text-[14px] text-[#787b86]">Interval</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setCondOpen(false); setExpOpen(false); setIntOpen((v) => !v); }}
                    className={cn(
                      'flex h-[36px] w-full items-center justify-between gap-2 rounded-[8px] border bg-white px-3 text-[14px] text-[#131722] cursor-pointer',
                      intOpen ? 'border-[#131722]' : 'border-[#ebebeb] hover:border-[#b2b5be]',
                    )}
                  >
                    <span>{interval}</span>
                    <span className="flex items-center gap-1.5">
                      {interval === 'Same as chart' && <span className="text-[12.5px] text-[#787b86]">1 hour</span>}
                      <svg width="16" height="16" viewBox="0 0 18 18"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                    </span>
                  </button>
                  {intOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onMouseDown={() => setIntOpen(false)} />
                      <div className="absolute inset-x-0 top-[40px] z-20 max-h-[290px] overflow-y-auto rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_10px_28px_rgba(19,23,34,0.18)]">
                        <button
                          type="button"
                          onClick={() => { setIntervalVal('Same as chart'); setIntOpen(false); }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-[14px] cursor-pointer',
                            interval === 'Same as chart' ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                          )}
                        >
                          <span>Same as chart</span>
                          <span className={cn('text-[12px]', interval === 'Same as chart' ? 'text-white/75' : 'text-[#787b86]')}>1 hour</span>
                        </button>
                        {([
                          ['sec', 'SECONDS', ['1 second', '5 seconds', '15 seconds', '30 seconds']],
                          ['min', 'MINUTES', ['1 minute', '5 minutes', '15 minutes', '30 minutes']],
                          ['hrs', 'HOURS', ['1 hour', '2 hours', '3 hours', '4 hours']],
                          ['days', 'DAYS', ['1 day', '1 week', '1 month']],
                        ] as const).map(([key, label, items]) => (
                          <div key={key} className="mt-1 border-t border-[#f0f3fa] pt-1">
                            <button
                              type="button"
                              onClick={() => setIntGroups((g) => ({ ...g, [key]: !g[key] }))}
                              className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-[#787b86] hover:text-[#131722] cursor-pointer"
                            >
                              <span>{label}</span>
                              <svg width="14" height="14" viewBox="0 0 18 18" className={cn('transition-transform', intGroups[key] && 'rotate-180')}>
                                <path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" />
                              </svg>
                            </button>
                            {intGroups[key] && items.map((it) => (
                              <button
                                key={it}
                                type="button"
                                onClick={() => { setIntervalVal(it); setIntOpen(false); }}
                                className={cn(
                                  'flex w-full items-center rounded-[6px] px-2.5 py-1.5 text-left text-[14px] cursor-pointer',
                                  interval === it ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                                )}
                              >
                                {it}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <span />
              </div>

              {/* + Add condition (disabled for strategy alerts like TV) */}
              <div className="grid grid-cols-[96px_1fr_20px] items-center gap-2.5">
                <span />
                <div className="flex items-center gap-2 text-[14px] text-[#b2b5be]">
                  <span>+ Add condition</span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="15" height="15">
                    <path fill="currentColor" fillRule="evenodd" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-1-4a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm2.83-3.52c-.49.43-.97.85-1.06 1.52H8.26c.08-1.18.74-1.69 1.32-2.13.49-.38.92-.71.92-1.37C10.5 6.67 9.82 6 9 6s-1.5.67-1.5 1.5V8H6v-.5a3 3 0 1 1 6 0c0 .96-.6 1.48-1.17 1.98Z" />
                  </svg>
                </div>
                <span />
              </div>

              <div className="h-px bg-[#ebebeb] my-2" />

              {/* Expiration */}
              <div className="grid grid-cols-[96px_1fr] items-center gap-2.5">
                <span className="text-[14px] text-[#787b86]">Expiration</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setCondOpen(false); setIntOpen(false); setExpOpen((v) => !v); }}
                    className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                  >
                    <span>{expText}</span>
                    <svg width="14" height="14" viewBox="0 0 18 18"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                  </button>
                  {expOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onMouseDown={() => setExpOpen(false)} />
                      <div className="absolute left-0 top-[34px] z-20 w-[240px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_10px_28px_rgba(19,23,34,0.18)]">
                        {([
                          ['open', 'Open-ended', "Won't expire"],
                          ['eod', 'End of day', '23:59'],
                          ['1w', '1 week', ''],
                          ['1m', '1 month', ''],
                        ] as const).map(([id, label, sub]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => { setExpMode(id); setExpOpen(false); }}
                            className={cn(
                              'flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-[14px] cursor-pointer',
                              expMode === id ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            <span>{label}</span>
                            {sub && <span className={cn('text-[12px]', expMode === id ? 'text-white/75' : 'text-[#787b86]')}>{sub}</span>}
                          </button>
                        ))}
                        <div className="mt-1 border-t border-[#f0f3fa] pt-1">
                          <label className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                            <span>Custom date</span>
                            <input
                              type="datetime-local"
                              value={customExp}
                              onChange={(e) => {
                                setCustomExp(e.target.value.replace('T', ' '));
                                setExpMode('custom');
                                setExpOpen(false);
                              }}
                              className="sr-only"
                            />
                            <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="2.5" y="3.5" width="13" height="12" rx="2" />
                              <path d="M5.5 2v3M12.5 2v3M2.5 7h13" />
                            </svg>
                          </label>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Message */}
              <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2.5">
                <span className="text-[14px] text-[#787b86]">Message</span>
                <button
                  type="button"
                  onClick={() => setView('message')}
                  className="flex min-w-0 w-full items-center justify-between gap-2 overflow-hidden rounded-[6px] px-1.5 py-1 text-left text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span className="min-w-0 flex-1 truncate">{message}</span>
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="M6 3.5 10.5 8 6 12.5" />
                  </svg>
                </button>
              </div>

              {/* Notifications */}
              <div className="grid grid-cols-[96px_1fr] items-center gap-2.5">
                <span className="text-[14px] text-[#787b86]">Notifications</span>
                <button
                  type="button"
                  onClick={() => setView('notifications')}
                  className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-left text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <span>{notifSummary}</span>
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d="M6 3.5 10.5 8 6 12.5" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#f0f3fa] px-5 py-3">
              <button type="button" onClick={onClose} className="h-[34px] rounded-[8px] border border-[#e0e3eb] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleCreate} className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer">
                Create
              </button>
            </div>
          </>
        )}

        {/* EDIT MESSAGE VIEW */}
        {view === 'message' && (
          <>
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setView('main')} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
                </button>
                <span className="text-[19px] font-semibold text-[#131722]">Edit message</span>
              </div>
              <button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18"><path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" /></svg>
              </button>
            </div>
            <div className="px-5 pb-4 space-y-3">
              <div className="space-y-1">
                <span className="text-[13px] text-[#787b86]">Alert name</span>
                <input
                  type="text"
                  value={alertName}
                  onChange={(e) => setAlertName(e.target.value)}
                  className="h-[36px] w-full rounded-[8px] border border-[#e0e3eb] px-3 text-[14px] text-[#131722] outline-none focus:border-[#2962ff]"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[13px] text-[#787b86]">Message</span>
                <textarea
                  ref={taRef}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full resize-none rounded-[8px] border border-[#e0e3eb] p-3 text-[14px] text-[#131722] outline-none focus:border-[#2962ff]"
                />
              </div>
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhOpen((v) => !v)}
                  className="h-[30px] rounded-[7px] border border-[#e0e3eb] bg-white px-3 text-[13px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  Add placeholder
                </button>
                {phOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onMouseDown={() => setPhOpen(false)} />
                    <div className="absolute bottom-[36px] left-0 z-20 max-h-[200px] w-[240px] overflow-y-auto rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_10px_28px_rgba(19,23,34,0.18)]">
                      {PLACEHOLDERS.map((ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => {
                            const el = taRef.current;
                            if (el) {
                              const s = el.selectionStart ?? message.length;
                              const e = el.selectionEnd ?? message.length;
                              setMessage(message.slice(0, s) + ph + message.slice(e));
                            } else {
                              setMessage((m) => `${m} ${ph}`);
                            }
                            setPhOpen(false);
                          }}
                          className="flex w-full rounded-[6px] px-2.5 py-1.5 text-left text-[13px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
                        >
                          {ph}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#f0f3fa] px-5 py-3">
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] border border-[#e0e3eb] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer">
                Apply
              </button>
            </div>
          </>
        )}

        {/* NOTIFICATIONS VIEW */}
        {view === 'notifications' && (
          <>
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setView('main')} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
                </button>
                <span className="text-[19px] font-semibold text-[#131722]">Notifications</span>
              </div>
              <button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="18" height="18"><path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" /></svg>
              </button>
            </div>
            <div className="px-5 pb-4 space-y-3.5">
              <TvCheck checked={notif.app} onChange={(v) => setNotif((n) => ({ ...n, app: v }))} label="Notify in app" desc="Provides a push notification in the mobile app." hasHelp />
              <TvCheck checked={notif.toast} onChange={(v) => setNotif((n) => ({ ...n, toast: v }))} label="Show toast notification" desc="Displays an onsite notification in the page corner." />
              <TvCheck checked={notif.email} onChange={(v) => setNotif((n) => ({ ...n, email: v }))} label="Send email" desc="Provides an email notification to your account address." />
              <TvCheck checked={notif.webhook} onChange={(v) => setNotif((n) => ({ ...n, webhook: v }))} label="Webhook URL" desc="Sends a POST request to your specified URL when triggered." hasHelp />
              {notif.webhook && (
                <input
                  type="url"
                  placeholder="https://..."
                  value={notif.webhookUrl}
                  onChange={(e) => setNotif((n) => ({ ...n, webhookUrl: e.target.value }))}
                  className="ml-[28px] h-[34px] w-[calc(100%-28px)] rounded-[8px] border border-[#e0e3eb] px-3 text-[13.5px] outline-none focus:border-[#2962ff]"
                />
              )}
              <TvCheck checked={notif.sound} onChange={(v) => setNotif((n) => ({ ...n, sound: v }))} label="Play sound" desc="Plays an audio cue when your alert triggers." />
              <TvCheck checked={notif.plainText} onChange={(v) => setNotif((n) => ({ ...n, plainText: v }))} label="Send plain text" desc="Sends plain text to an alternative email." hasHelp />

              <div className="border-t border-[#f0f3fa] pt-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[14px] font-medium text-[#131722]">Notification schedule</span>
                  <div className="relative w-[170px]">
                    <button
                      type="button"
                      onClick={() => setSchedOpen((v) => !v)}
                      className="flex h-[34px] w-full items-center justify-between rounded-[8px] border border-[#ebebeb] bg-white px-3 text-[14px] text-[#131722] cursor-pointer"
                    >
                      <span>{notif.schedule}</span>
                      <svg width="15" height="15" viewBox="0 0 18 18"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                    </button>
                    {schedOpen && (
                      <>
                        <div className="fixed inset-0 z-10" onMouseDown={() => setSchedOpen(false)} />
                        <div className="absolute bottom-[38px] right-0 z-20 w-full rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_10px_28px_rgba(19,23,34,0.18)]">
                          {(['24/7', 'Market hours', 'Weekdays'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => { setNotif((n) => ({ ...n, schedule: s })); setSchedOpen(false); }}
                              className={cn(
                                'flex w-full rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px] cursor-pointer',
                                notif.schedule === s ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                              )}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-1 text-[12px] text-[#787b86]">Notifications are muted outside this schedule.</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#f0f3fa] px-5 py-3">
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] border border-[#e0e3eb] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer">
                Apply
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
