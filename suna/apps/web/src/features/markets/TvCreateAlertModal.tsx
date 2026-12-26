'use client';

import React, { useEffect, useRef, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  symbol: string;
  initialPrice?: number | null;
  onClose: () => void;
  onCreated?: (alert: { symbol: string; condition: string; value: number; message: string }) => void;
}

const FONT = '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';
const PCTS = [-5, -3, -1, 0, 1, 3, 5];

const PRIMARY_OPS = ['Crossing', 'Crossing up', 'Crossing down'];
const MORE_OPS = [
  'Greater than',
  'Less than',
  'Entering channel',
  'Exiting channel',
  'Inside channel',
  'Outside channel',
  'Moving up',
  'Moving down',
  'Moving up %',
  'Moving down %',
];

function Chevron({ open }: { open?: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className={cn('shrink-0 transition-transform', open && 'rotate-180')}
    >
      <path d="M3 4.5l3 3 3-3" />
    </svg>
  );
}

export default function TvCreateAlertModal({ open, symbol, initialPrice, onClose, onCreated }: Props) {
  const basePrice = initialPrice && Number.isFinite(initialPrice) ? initialPrice : 100;
  const [view, setView] = useState<'main' | 'notifications'>('main');
  const [condition, setCondition] = useState('Price');
  const [operator, setOperator] = useState('Crossing');
  const [showMoreOps, setShowMoreOps] = useState(false);
  const [mode, setMode] = useState('Value');
  const [value, setValue] = useState(String(basePrice));
  const [trigger, setTrigger] = useState<'once' | 'every'>('once');
  const [message, setMessage] = useState(`${symbol} Crossing ${basePrice}`);
  const [openDd, setOpenDd] = useState<'condition' | 'operator' | 'mode' | 'trigger' | null>(null);

  // Notifications state
  const [notifApp, setNotifApp] = useState(true);
  const [notifToast, setNotifToast] = useState(true);
  const [notifEmail, setNotifEmail] = useState(false);
  const [notifWebhook, setNotifWebhook] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [notifSound, setNotifSound] = useState(false);
  const [notifPlain, setNotifPlain] = useState(false);
  const [notifSchedule, setNotifSchedule] = useState('24/7');

  // Dragging state (hand cursor)
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setView('main');
    setOpenDd(null);
    setOffset({ x: 0, y: 0 });
    const p = initialPrice && Number.isFinite(initialPrice) ? initialPrice : basePrice;
    const fmt = p >= 1000 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(5);
    setValue(fmt);
    setMessage(`${symbol} ${operator} ${fmt}`);
  }, [open, symbol, initialPrice, operator, basePrice]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openDd) setOpenDd(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, openDd, onClose]);

  if (!open) return null;

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
    setDragging(true);
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setOffset({ x: d.ox + (ev.clientX - d.sx), y: d.oy + (ev.clientY - d.sy) });
    };
    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const exp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const expText = exp.toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const notifSummary = [
    notifApp && 'App',
    notifToast && 'Toast',
    notifEmail && 'Email',
    notifWebhook && 'Webhook',
    notifSound && 'Sound',
  ].filter(Boolean).join(', ') || 'None';

  const handleCreate = () => {
    const num = Number(value.replace(/,/g, '')) || basePrice;
    const record = {
      symbol,
      condition,
      operator,
      mode,
      value: num,
      trigger,
      message,
      notifications: { app: notifApp, toast: notifToast, email: notifEmail, webhook: notifWebhook ? webhookUrl : '', sound: notifSound, plainText: notifPlain, schedule: notifSchedule },
      createdAt: Date.now(),
    };
    try {
      const prev = JSON.parse(localStorage.getItem('tv_alerts_v1') || '[]');
      localStorage.setItem('tv_alerts_v1', JSON.stringify([record, ...(Array.isArray(prev) ? prev : [])].slice(0, 100)));
    } catch { /* ignore */ }
    onCreated?.({ symbol, condition: `${condition} ${operator}`, value: num, message });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-transparent pointer-events-none"
      style={{
        fontFamily: FONT,
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
    >
      <div
        className="pointer-events-auto w-[460px] max-w-[94vw] rounded-[16px] border border-[#e0e3eb] bg-white shadow-[0_12px_36px_rgba(0,0,0,0.14)] overflow-visible"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        onClick={() => openDd && setOpenDd(null)}
      >
        {/* Draggable Header */}
        <div
          onPointerDown={startDrag}
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          className="flex items-center justify-between px-6 pt-5 pb-3 select-none"
        >
          {view === 'main' ? (
            <div className="flex items-center gap-2 text-[20px] font-semibold text-[#131722]">
              <span>Create alert on</span>
              <TvSymbolIcon symbol={symbol} size={20} />
              <span className="inline-flex items-center gap-1 text-[15px] font-medium">
                {symbol}
                <Chevron />
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[20px] font-semibold text-[#131722]">
              <button
                type="button"
                onClick={() => setView('main')}
                className="flex size-8 items-center justify-center rounded-md hover:bg-[#f0f3fa] cursor-pointer text-lg"
              >
                ‹
              </button>
              <span>Notifications</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-md text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-xl leading-none"
          >
            ×
          </button>
        </div>

        {view === 'main' ? (
          <>
            {/* Main Body */}
            <div className="px-6 py-2 flex flex-col gap-3">
              <div className="grid grid-cols-[100px_1fr] items-start gap-3">
                <span className="pt-2 text-[14px] text-[#787b86]">Condition</span>
                <div className="flex flex-col gap-2.5">
                  {/* Condition custom dropdown */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenDd((d) => (d === 'condition' ? null : 'condition'))}
                      className={cn(
                        'flex h-[38px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] text-[#131722] cursor-pointer',
                        openDd === 'condition' ? 'border-[#131722]' : 'border-[#d1d4dc]',
                      )}
                    >
                      <span>{condition}</span>
                      <Chevron open={openDd === 'condition'} />
                    </button>
                    {openDd === 'condition' && (
                      <div className="absolute left-0 right-0 top-[42px] z-30 rounded-[8px] border border-[#e0e3eb] bg-white p-1 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
                        {['Price', 'Volume', 'RSI (14)', 'EMA (20)'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => { setCondition(opt); setOpenDd(null); }}
                            className={cn(
                              'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                              condition === opt ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Operator custom dropdown with SHOW MORE */}
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenDd((d) => (d === 'operator' ? null : 'operator'))}
                      className={cn(
                        'flex h-[38px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] text-[#131722] cursor-pointer',
                        openDd === 'operator' ? 'border-[#131722]' : 'border-[#d1d4dc]',
                      )}
                    >
                      <span>{operator}</span>
                      <Chevron open={openDd === 'operator'} />
                    </button>
                    {openDd === 'operator' && (
                      <div className="absolute left-0 right-0 top-[42px] z-30 max-h-[340px] overflow-y-auto rounded-[8px] border border-[#e0e3eb] bg-white p-1 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
                        {PRIMARY_OPS.map((op) => (
                          <button
                            key={op}
                            type="button"
                            onClick={() => { setOperator(op); setOpenDd(null); }}
                            className={cn(
                              'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                              operator === op ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            {op}
                          </button>
                        ))}
                        <div className="my-1 h-px bg-[#ebebeb]" />
                        <button
                          type="button"
                          onClick={() => setShowMoreOps((v) => !v)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-[6px] px-3 py-1.5 text-[11px] font-medium tracking-wide text-[#787b86] hover:bg-[#f0f3fa] cursor-pointer',
                            showMoreOps && 'outline outline-1 outline-[#2962ff]',
                          )}
                        >
                          <span>SHOW MORE</span>
                          <Chevron open={showMoreOps} />
                        </button>
                        {showMoreOps && MORE_OPS.map((op) => (
                          <button
                            key={op}
                            type="button"
                            onClick={() => { setOperator(op); setOpenDd(null); }}
                            className={cn(
                              'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                              operator === op ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                            )}
                          >
                            {op}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mode custom dropdown + Value input */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setOpenDd((d) => (d === 'mode' ? null : 'mode'))}
                        className={cn(
                          'flex h-[38px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] text-[#131722] cursor-pointer',
                          openDd === 'mode' ? 'border-[#2962ff]' : 'border-[#d1d4dc]',
                        )}
                      >
                        <span>{mode}</span>
                        <Chevron open={openDd === 'mode'} />
                      </button>
                      {openDd === 'mode' && (
                        <div className="absolute left-0 right-0 top-[42px] z-30 rounded-[8px] border border-[#e0e3eb] bg-white p-1 shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
                          {['Value', 'Percent'].map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => { setMode(opt); setOpenDd(null); }}
                              className={cn(
                                'flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] cursor-pointer text-left',
                                mode === opt ? 'bg-[#1f1f1f] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
                              )}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className="h-[38px] rounded-[8px] border border-[#2962ff] bg-white px-3 text-[14px] text-[#131722] tabular-nums outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[12px] text-[#131722] pt-0.5">
                    {PCTS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const next = basePrice * (1 + pct / 100);
                          const fmt = next >= 1000 ? next.toFixed(2) : next >= 1 ? next.toFixed(4) : next.toFixed(5);
                          setValue(fmt);
                        }}
                        className="rounded px-1 py-0.5 hover:bg-[#f0f3fa] tabular-nums cursor-pointer"
                      >
                        {pct > 0 ? `+${pct}%` : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="my-1 h-px bg-[#ebebeb]" />

              {/* Trigger custom rich dropdown */}
              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#787b86]">Trigger</span>
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setOpenDd((d) => (d === 'trigger' ? null : 'trigger'))}
                    className="inline-flex items-center gap-1.5 font-medium text-[#131722] cursor-pointer"
                  >
                    <span>{trigger === 'once' ? 'Once only' : 'Every time'}</span>
                    <Chevron open={openDd === 'trigger'} />
                  </button>
                  {openDd === 'trigger' && (
                    <div className="absolute left-0 top-[26px] z-30 w-[290px] rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
                      {[
                        { id: 'once' as const, title: 'Once only', desc: 'Triggers once when condition is met' },
                        { id: 'every' as const, title: 'Every time', desc: 'Triggers once per minute while condition remains met' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => { setTrigger(opt.id); setOpenDd(null); }}
                          className={cn(
                            'flex w-full flex-col rounded-[8px] px-3 py-2.5 text-left cursor-pointer',
                            trigger === opt.id ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                          )}
                        >
                          <span className="text-[14px] font-semibold">{opt.title}</span>
                          <span className={cn('text-[12px] leading-snug mt-0.5', trigger === opt.id ? 'text-white/80' : 'text-[#787b86]')}>{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#787b86]">Expiration</span>
                <span className="font-medium text-[#131722]">{expText}</span>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#787b86]">Message</span>
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full truncate rounded px-1 py-0.5 font-medium text-[#131722] hover:bg-[#f5f5f5] outline-none"
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#787b86]">Notifications</span>
                <button
                  type="button"
                  onClick={() => setView('notifications')}
                  className="w-fit font-medium text-[#131722] hover:text-[#2962ff] cursor-pointer"
                >
                  {notifSummary} ›
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 px-6 py-5">
              <button
                type="button"
                onClick={onClose}
                className="h-[36px] rounded-[8px] border border-[#d1d4dc] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f5f5f5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreate}
                className="h-[36px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#333333] cursor-pointer"
              >
                Create
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Notifications Sub-View */}
            <div className="px-6 py-2 flex flex-col gap-3.5 text-[14px]">
              {[
                { label: 'Notify in app', desc: 'Provides a push notification in the mobile app.', checked: notifApp, set: setNotifApp },
                { label: 'Show toast notification', desc: 'Displays an onsite notification in the page corner.', checked: notifToast, set: setNotifToast },
                { label: 'Send email', desc: 'Provides an email notification to the address specified in your account settings.', checked: notifEmail, set: setNotifEmail },
                { label: 'Webhook URL', desc: 'Sends a POST request to your specified URL when your alert triggers.', checked: notifWebhook, set: setNotifWebhook },
                { label: 'Play sound', desc: 'Plays an audio cue when your alert triggers.', checked: notifSound, set: setNotifSound },
                { label: 'Send plain text', desc: 'Sends plain text to an alternative email.', checked: notifPlain, set: setNotifPlain },
              ].map((row) => (
                <div key={row.label} className="flex flex-col gap-1">
                  <label className="flex items-center gap-2.5 font-medium text-[#131722] cursor-pointer">
                    <input type="checkbox" checked={row.checked} onChange={(e) => row.set(e.target.checked)} className="size-4 accent-[#131722]" />
                    <span>{row.label}</span>
                  </label>
                  <span className="pl-[26px] text-[12px] text-[#787b86] leading-snug">{row.desc}</span>
                  {row.label === 'Webhook URL' && notifWebhook && (
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://..."
                      className="ml-[26px] mt-1 h-[34px] rounded-[6px] border border-[#d1d4dc] px-3 text-[13px] outline-none focus:border-[#2962ff]"
                    />
                  )}
                </div>
              ))}
              <div className="my-1 h-px bg-[#ebebeb]" />
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-[#131722]">Notification schedule</span>
                <select
                  value={notifSchedule}
                  onChange={(e) => setNotifSchedule(e.target.value)}
                  className="h-[34px] rounded-[8px] border border-[#d1d4dc] bg-white px-3 text-[14px] text-[#131722] outline-none"
                >
                  <option value="24/7">24/7</option>
                  <option value="Regular session">Regular session</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 px-6 py-5">
              <button type="button" onClick={() => setView('main')} className="h-[36px] rounded-[8px] border border-[#d1d4dc] bg-white px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f5f5f5] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={() => setView('main')} className="h-[36px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#333333] cursor-pointer">
                Apply
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
