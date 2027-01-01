'use client';

import React, { useEffect, useRef, useState } from 'react';
import TvSymbolIcon from './TvSymbolIcon';
import TvSelect from './TvSelect';
import { cn } from '@/lib/utils';

interface EditAlertData {
  symbol: string;
  condition: string;
  operator?: string;
  value: number;
  message: string;
  createdAt?: number;
}

interface Props {
  open: boolean;
  symbol: string;
  initialPrice?: number | null;
  editAlert?: EditAlertData | null;
  onClose: () => void;
  onCreated?: (alert: { symbol: string; condition: string; value: number; message: string }) => void;
}

const FONT = '"Trebuchet MS", Arial, sans-serif';
const PCTS = [-5, -3, -1, 0, 1, 3, 5];

const OP_ICON: Record<string, React.ReactNode> = {
  Crossing: (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M16 5h5.3L5 21.3l.7.7L22 5.7V11h1V4h-7zM5.7 6l6.23 6.22-.7.7L5 6.7zm15.6 17-7.25-7.24.7-.7L22 22.28V17h1v7h-7v-1z" />
    </svg>
  ),
  'Crossing up': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M23 6.5V6h-7v1h5.3L7 21.3l.7.7L22 7.7V13h1zM5 17h4.17l-1 1H5zm18 1h-9.17l1-1H23z" />
    </svg>
  ),
  'Crossing down': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M23 21.49v.5h-7v-1h5.3L6 5.71l.72-.7L22 20.27v-5.3h1zM5 11h4.17l-1-1H5zm18-1h-9.17l1 1H23z" />
    </svg>
  ),
  'Greater than': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M12 8h5.3L9 16.3l.7.7L18 8.7V14h1V7h-7zm11 13H5v1h18z" />
    </svg>
  ),
  'Less than': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M12 20h5.3L9 11.7l.7-.7 8.3 8.3V14h1v7h-7zM23 7H5V6h18z" />
    </svg>
  ),
  'Entering channel': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M9 9h4.3L8 3.7l.7-.7L14 8.3V4h1v6H9zm-4 4v-1h18v1zm18 3v-1H5v1zM9 19h4.3L8 24.3l.7.7 5.3-5.3V24h1v-6H9z" />
    </svg>
  ),
  'Exiting channel': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M9 4h4.3L8 9.3l.7.7L14 4.7V9h1V3H9zm0 20h4.3L8 18.7l.7-.7 5.3 5.3V19h1v6H9zM5 12h18v1H5zm18 3H5v1h18z" />
    </svg>
  ),
  'Inside channel': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M5 4h18v1H5zm8.49 2.98-4.5 4.3.7.72 3.3-3.16v10.3L9.7 16l-.69.72 4.49 4.29L18 16.72l-.68-.72-3.33 3.15V8.84L17.32 12l.68-.72zM23 23H5v1h18z" />
    </svg>
  ),
  'Outside channel': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M9 8.28 13.5 4l4.5 4.28-.68.72-3.32-3.16V12H23v1H5v-1h7.99V5.84L9.69 9zM9.7 19l-.7.72L13.5 24l4.5-4.28-.68-.72-3.32 3.16V16H23v-1H5v1h7.99v6.15z" />
    </svg>
  ),
  'Moving up': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M19.3 8H11V7h10v10h-1V8.7L7.7 21l-.7-.7z" />
    </svg>
  ),
  'Moving down': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path d="M7.7 7 20 19.3V11h1v10H11v-1h8.3L7 7.7z" />
    </svg>
  ),
  'Moving up %': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path fillRule="evenodd" d="M14 3 7.68 8.24l.64.76L14 4.27 19.68 9l.64-.76zm-2 11.36a2 2 0 1 1-4 0 2 2 0 0 1 4 0m1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0m-3.5 8.08L17.69 11l.81.58L10.32 23zM20 20a2 2 0 1 1-4 0 2 2 0 0 1 4 0m1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0" />
    </svg>
  ),
  'Moving down %': (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="currentColor" className="shrink-0">
      <path fillRule="evenodd" d="M9.5 16.44 17.69 5l.81.58-8.17 11.44zM12 8.36a2 2 0 1 1-4 0 2 2 0 0 1 4 0m1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0M14 24l-6-4.8.62-.77L14 22.78l5.38-4.35.62.78zm6-10a2 2 0 1 1-4 0 2 2 0 0 1 4 0m1 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0" />
    </svg>
  ),
};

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
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      width="18"
      height="18"
      fill="none"
      className={cn('shrink-0 text-[#707070] transition-transform', open && 'rotate-180')}
    >
      <path fill="currentColor" d="m14.078 7.827-.99-1.128L9 10.29 4.911 6.7l-.99 1.128L9 12.285z" />
    </svg>
  );
}

export default function TvCreateAlertModal({ open, symbol, initialPrice, editAlert, onClose, onCreated }: Props) {
  const basePrice = initialPrice && Number.isFinite(initialPrice) ? initialPrice : 100;
  const [view, setView] = useState<'main' | 'notifications' | 'message' | 'customDate'>('main');
  const [condition, setCondition] = useState('Price');
  const [operator, setOperator] = useState('Crossing');
  const [showMoreOps, setShowMoreOps] = useState(false);
  const [mode] = useState('Value');
  const [value, setValue] = useState(String(basePrice));
  const [trigger, setTrigger] = useState<'once' | 'every'>('once');
  const [expMode, setExpMode] = useState<'open' | 'eod' | 'week' | 'month' | 'custom'>('month');
  const [customDate, setCustomDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [customTime, setCustomTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [calOffset, setCalOffset] = useState(0);
  const [alertName, setAlertName] = useState('');
  const [message, setMessage] = useState(`${symbol} Crossing ${basePrice}`);
  const [openDd, setOpenDd] = useState<'symbol' | 'preset' | 'condition' | 'operator' | 'mode' | 'trigger' | 'expiration' | 'placeholder' | null>(null);
  const [phOpen, setPhOpen] = useState<Record<string, boolean>>({ GENERAL: true, 'SYMBOL DATA': false, CURRENCY: false });
  const msgAreaRef = useRef<HTMLTextAreaElement | null>(null);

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
    if (editAlert) {
      setCondition(editAlert.condition.split(' ')[0] || 'Price');
      setOperator(editAlert.operator || 'Crossing');
      setValue(String(editAlert.value));
      setMessage(editAlert.message);
      return;
    }
    const p = initialPrice && Number.isFinite(initialPrice) ? initialPrice : basePrice;
    const fmt = p >= 1000 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(5);
    setValue(fmt);
    setMessage(`${symbol} ${operator} ${fmt}`);
  }, [open, symbol, initialPrice, operator, basePrice, editAlert]);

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
      const list = Array.isArray(prev) ? prev : [];
      const next = editAlert
        ? list.map((a: EditAlertData) => (a.createdAt === editAlert.createdAt && a.symbol === editAlert.symbol ? { ...a, ...record, createdAt: editAlert.createdAt } : a))
        : [record, ...list].slice(0, 100);
      localStorage.setItem('tv_alerts_v1', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('tv-alerts-updated'));
    } catch { /* ignore */ }
    onCreated?.({ symbol, condition: `${condition} ${operator}`, value: num, message });
    onClose();
  };

  const handleDeleteEdit = () => {
    if (!editAlert) return;
    try {
      const prev = JSON.parse(localStorage.getItem('tv_alerts_v1') || '[]');
      const list = Array.isArray(prev) ? prev : [];
      const next = list.filter((a: EditAlertData) => !(a.createdAt === editAlert.createdAt && a.symbol === editAlert.symbol));
      localStorage.setItem('tv_alerts_v1', JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('tv-alerts-updated'));
    } catch { /* ignore */ }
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
        className="pointer-events-auto w-[480px] max-w-[94vw] rounded-[20px] bg-white shadow-[0_0_2px_0_#dbdbdb,0_3px_9px_0_#ebebeb] overflow-visible"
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
            <div className="flex items-center gap-2 text-[20px] font-semibold leading-[28px] text-[#000000]">
              <span>{editAlert ? 'Edit alert on' : 'Create alert on'}</span>
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setOpenDd((d) => (d === 'symbol' ? null : 'symbol'))}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[8px] px-1.5 py-0.5 text-[16px] font-normal leading-[24px] text-[#000000] hover:bg-[#ebebeb] cursor-pointer',
                    openDd === 'symbol' && 'bg-[#ebebeb]',
                  )}
                >
                  <TvSymbolIcon symbol={symbol} size={20} />
                  <span>{symbol}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18" fill="none" className={cn('transition-transform', openDd === 'symbol' && 'rotate-180')}>
                    <path fill="currentColor" d="m14.078 7.827-.99-1.128L9 10.29 4.911 6.7l-.99 1.128L9 12.285z" />
                  </svg>
                </button>
                {openDd === 'symbol' && (
                  <div className="absolute left-0 top-[36px] z-40 min-w-[140px] rounded-[10px] bg-white p-[6px] shadow-[0_6px_20px_rgba(0,0,0,0.14)] border border-[#ebebeb]">
                    <button
                      type="button"
                      onClick={() => setOpenDd(null)}
                      className="flex h-[32px] w-full items-center gap-2 rounded-[6px] bg-[#222222] px-2.5 text-[14px] font-normal text-white cursor-pointer"
                    >
                      <TvSymbolIcon symbol={symbol} size={18} />
                      <span>{symbol}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[20px] font-semibold leading-[28px] text-[#000000]">
              <button
                type="button"
                onClick={() => { setView('main'); setOpenDd(null); }}
                aria-label="Back"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#ebebeb] cursor-pointer"
              >
                <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11.5 4.5 7 9l4.5 4.5" />
                </svg>
              </button>
              <span>{view === 'notifications' ? 'Notifications' : view === 'customDate' ? 'Set custom date' : 'Edit message'}</span>
            </div>
          )}
          <div className="flex items-center gap-1">
            {view === 'main' && (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  title="Alert presets"
                  onClick={() => setOpenDd((d) => (d === 'preset' ? null : 'preset'))}
                  className={cn(
                    'flex h-[34px] w-[34px] items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#ebebeb] cursor-pointer',
                    openDd === 'preset' && 'bg-[#ebebeb]',
                  )}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="22" height="22" fill="none">
                    <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M8 6a2 2 0 00-2 2v3a2 2 0 002 2h3a2 2 0 002-2V8a2 2 0 00-2-2H8zm3 1H8a1 1 0 00-1 1v3a1 1 0 001 1h3a1 1 0 001-1V8a1 1 0 00-1-1zM8 15a2 2 0 00-2 2v3a2 2 0 002 2h3a2 2 0 002-2v-3a2 2 0 00-2-2H8zm3 1H8a1 1 0 00-1 1v3a1 1 0 001 1h3a1 1 0 001-1v-3a1 1 0 00-1-1zM15 8a2 2 0 012-2h3a2 2 0 012 2v3a2 2 0 01-2 2h-3a2 2 0 01-2-2V8zm2-1h3a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1V8a1 1 0 011-1z" />
                    <path fill="currentColor" d="M18 19h-3v-1h3v-3h1v3h3v1h-3v3h-1v-3z" />
                  </svg>
                </button>
                {openDd === 'preset' && (
                  <div className="absolute right-0 top-[38px] z-40 w-[228px] rounded-[10px] border border-[#ebebeb] bg-white py-[6px] shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          localStorage.setItem('tv_alert_preset_v1', JSON.stringify({ condition, operator, trigger, expMode, notifApp, notifToast, notifEmail, notifSound, notifSchedule }));
                        } catch { /* ignore */ }
                        setOpenDd(null);
                      }}
                      className="flex h-[34px] w-full items-center gap-1.5 px-2 text-[14px] font-normal leading-[20px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" className="shrink-0">
                        <g fill="none">
                          <path stroke="currentColor" d="M11 20.5H7.5a5 5 0 1 1 .42-9.98 7.5 7.5 0 0 1 14.57 2.1 4 4 0 0 1-1 7.877H18" />
                          <path stroke="currentColor" d="M14.5 24V12.5M11 16l3.5-3.5L18 16" />
                        </g>
                      </svg>
                      <span>Save alert preset…</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCondition('Price');
                        setOperator('Crossing');
                        setTrigger('once');
                        setExpMode('month');
                        setAlertName('');
                        setOpenDd(null);
                      }}
                      className="flex h-[34px] w-full items-center gap-1.5 px-2 text-[14px] font-normal leading-[20px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28" fill="none" className="shrink-0">
                        <path fill="currentColor" d="M8.7 7l2.65 2.65-.7.7L6.79 6.5l3.86-3.85.7.7L8.71 6H14a9 9 0 1 1-9 9h1a8 8 0 1 0 8-8H8.7z" />
                      </svg>
                      <span>Reset changes</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] text-[#000000] hover:bg-[#ebebeb] cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="14" height="14">
                <path stroke="currentColor" strokeWidth="1.2" d="m1.5 1.5 11 11m0-11-11 11" vectorEffect="non-scaling-stroke" />
              </svg>
            </button>
          </div>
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
                        'flex h-[34px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] font-normal leading-[18px] text-[#000000] cursor-pointer',
                        openDd === 'condition' ? 'border-[#000000]' : 'border-[#ebebeb]',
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
                              condition === opt ? 'bg-[#222222] text-white font-medium' : 'text-[#131722] hover:bg-[#f0f3fa]',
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
                        'flex h-[34px] w-full items-center justify-between rounded-[8px] border bg-white px-3 text-[14px] font-normal leading-[18px] text-[#000000] cursor-pointer',
                        openDd === 'operator' ? 'border-[#000000]' : 'border-[#ebebeb]',
                      )}
                    >
                      <span className="inline-flex items-center gap-2">
                        {OP_ICON[operator]}
                        {operator}
                      </span>
                      <Chevron open={openDd === 'operator'} />
                    </button>
                    {openDd === 'operator' && (
                      <div className="absolute left-0 right-0 top-[38px] z-30 rounded-[10px] border border-[#e0e3eb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
                        {PRIMARY_OPS.map((op) => (
                          <button
                            key={op}
                            type="button"
                            onClick={() => { setOperator(op); setOpenDd(null); }}
                            className={cn(
                              'flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[14px] cursor-pointer text-left',
                              operator === op ? 'bg-[#222222] text-white font-medium' : 'text-[#000000] hover:bg-[#f2f2f2]',
                            )}
                          >
                            {OP_ICON[op]}
                            <span>{op}</span>
                          </button>
                        ))}
                        <div className="my-1.5 h-px bg-[#ebebeb]" />
                        <button
                          type="button"
                          onClick={() => setShowMoreOps((v) => !v)}
                          className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[11px] font-normal tracking-[0.4px] text-[#707070] hover:bg-[#f2f2f2] cursor-pointer"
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
                              'flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[14px] cursor-pointer text-left',
                              operator === op ? 'bg-[#222222] text-white font-medium' : 'text-[#000000] hover:bg-[#f2f2f2]',
                            )}
                          >
                            {OP_ICON[op]}
                            <span>{op}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Full-width Value input with up/down steppers */}
                  <div className="flex h-[34px] items-center rounded-[8px] border border-[#ebebeb] bg-white pl-3 pr-1 focus-within:border-[#000000]">
                    <input
                      type="text"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className="w-full bg-transparent text-[14px] font-normal leading-[18px] text-[#000000] tabular-nums outline-none"
                    />
                    <div className="flex flex-col">
                      <button
                        type="button"
                        aria-label="Increase value"
                        onClick={() => {
                          const cur = Number(value.replace(/,/g, '')) || basePrice;
                          const step = cur >= 1000 ? 1 : cur >= 1 ? 0.001 : 0.0001;
                          const next = cur + step;
                          setValue(next >= 1000 ? next.toFixed(2) : next >= 1 ? next.toFixed(4) : next.toFixed(5));
                        }}
                        className="flex h-[15px] w-[24px] items-center justify-center rounded-[3px] text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer"
                      >
                        <svg viewBox="0 0 18 18" width="16" height="16" className="rotate-180"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                      </button>
                      <button
                        type="button"
                        aria-label="Decrease value"
                        onClick={() => {
                          const cur = Number(value.replace(/,/g, '')) || basePrice;
                          const step = cur >= 1000 ? 1 : cur >= 1 ? 0.001 : 0.0001;
                          const next = Math.max(0, cur - step);
                          setValue(next >= 1000 ? next.toFixed(2) : next >= 1 ? next.toFixed(4) : next.toFixed(5));
                        }}
                        className="flex h-[15px] w-[24px] items-center justify-center rounded-[3px] text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer"
                      >
                        <svg viewBox="0 0 18 18" width="16" height="16"><path fill="currentColor" d="M3.92 7.83 9 12.29l5.08-4.46-1-1.13L9 10.29l-4.09-3.6-.99 1.14Z" /></svg>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[12px] leading-[16px] text-[#000000] pt-0.5">
                    {PCTS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const next = basePrice * (1 + pct / 100);
                          const fmt = next >= 1000 ? next.toFixed(2) : next >= 1 ? next.toFixed(4) : next.toFixed(5);
                          setValue(fmt);
                        }}
                        className="h-[24px] rounded-[6px] px-[3px] hover:bg-[#f0f3fa] tabular-nums cursor-pointer"
                      >
                        {pct > 0 ? `+${pct}%` : `${pct}%`}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[14px] font-normal leading-[18px] text-[#2962ff] hover:opacity-85 cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="18" height="18"><path fill="currentColor" d="M9.5 4.5h-1v4h-4v1h4v4h1v-4h4v-1h-4v-4Z" /></svg>
                      <span>Add condition</span>
                    </button>
                    <svg viewBox="0 0 18 18" width="16" height="16" className="shrink-0 text-[#b2b5be]" aria-hidden="true">
                      <path fill="currentColor" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-.25-5.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0ZM9 4.75a2.25 2.25 0 0 1 2.25 2.25c0 1.07-.75 1.7-1.35 2.13-.42.3-.65.5-.65.87v.25h-1.2V10c0-.88.49-1.33 1.02-1.7.46-.33.83-.6.83-1.3a.9.9 0 1 0-1.8 0H6.9A2.1 2.1 0 0 1 9 4.75Z" />
                    </svg>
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
                    <div className="absolute left-0 top-[28px] z-30 w-[300px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                      {[
                        { id: 'once' as const, title: 'Once only', desc: 'Triggers once when condition is met' },
                        { id: 'every' as const, title: 'Every time', desc: 'Triggers once per minute while condition remains met' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => { setTrigger(opt.id); setOpenDd(null); }}
                          className={cn(
                            'flex w-full items-start gap-2.5 rounded-[8px] px-3 py-2.5 text-left cursor-pointer',
                            trigger === opt.id ? 'bg-[#222222] text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          {opt.id === 'once' ? (
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none" className="mt-0.5 shrink-0">
                              <path fill="currentColor" d="M14 6a9 9 0 1 1 0 18 9 9 0 0 1 0-18m0 1a8 8 0 1 0 0 16 8 8 0 0 0 0-16m.726 12.041h-.988v-7.024h-.073l-2.053 1.422v-.976L13.743 11h.983zM8.643 4.68 3.734 9.997l-.367-.339L3 9.32l4.91-5.317zM25 9.32l-.73.677-4.91-5.317.735-.678z" />
                            </svg>
                          ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="24" height="24" fill="none" className="mt-0.5 shrink-0">
                              <path fill="currentColor" d="M14 6a9 9 0 0 1 0 18 9 9 0 0 1-8-4.879V22H5v-5h5v1H6.582A8.002 8.002 0 0 0 22 15a8 8 0 0 0-15.936-1H5.057C5.554 9.5 9.367 6 14 6m.998 13h-.987v-6.983h-.072l-2.054 1.422v-.976L14.017 11h.981zM8.641 4.68 3.733 9.997 3 9.32l4.907-5.317zm16.356 4.64-.734.677-4.908-5.317.735-.678z" />
                            </svg>
                          )}
                          <span className="flex flex-col">
                            <span className="text-[14px] font-semibold leading-tight">{opt.title}</span>
                            <span className={cn('text-[12px] leading-snug mt-0.5', trigger === opt.id ? 'text-white/80' : 'text-[#707070]')}>{opt.desc}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#707070]">Expiration</span>
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setOpenDd((d) => (d === 'expiration' ? null : 'expiration'))}
                    className="inline-flex items-center gap-1 font-normal text-[#000000] cursor-pointer"
                  >
                    <span>
                      {expMode === 'open'
                        ? 'Open-ended'
                        : expMode === 'eod'
                          ? 'End of day'
                          : expMode === 'week'
                            ? '1 week'
                            : expMode === 'custom'
                              ? `${customDate} at ${customTime}`
                              : expText}
                    </span>
                    <Chevron open={openDd === 'expiration'} />
                  </button>
                  {openDd === 'expiration' && (
                    <div className="absolute left-0 top-[26px] z-30 w-[238px] rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
                      {[
                        { id: 'open' as const, label: 'Open-ended', sub: "Won't expire" },
                        { id: 'eod' as const, label: 'End of day', sub: '23:59' },
                        { id: 'week' as const, label: '1 week', sub: new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) },
                        { id: 'month' as const, label: '1 month', sub: new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => { setExpMode(opt.id); setOpenDd(null); }}
                          className={cn(
                            'flex w-full items-center justify-between rounded-[7px] px-3 py-2 text-[14px] cursor-pointer',
                            expMode === opt.id ? 'bg-[#f2f2f2] font-medium text-[#000000]' : 'text-[#000000] hover:bg-[#f2f2f2]',
                          )}
                        >
                          <span>{opt.label}</span>
                          <span className="text-[12px] text-[#707070]">{opt.sub}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => { setOpenDd(null); setCalOffset(0); setView('customDate'); }}
                        className="mt-1 flex w-full items-center justify-between rounded-[7px] bg-[#222222] px-3 py-2 text-[14px] text-white cursor-pointer"
                      >
                        <span>Custom date</span>
                        <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
                          <rect x="2.5" y="4" width="13" height="11.5" rx="2" />
                          <path d="M2.5 7.5h13M6 2.5v2.5M12 2.5v2.5" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#707070]">Message</span>
                <button
                  type="button"
                  onClick={() => { setView('message'); setOpenDd(null); }}
                  className="inline-flex w-full items-center gap-1 truncate text-left font-normal text-[#000000] hover:text-[#2962ff] cursor-pointer"
                >
                  <span className="truncate">{message}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16" fill="none" className="shrink-0">
                    <path fill="currentColor" d="m7.827 14.078-1.128-.99L10.29 9 6.7 4.911l1.128-.99L12.285 9z" />
                  </svg>
                </button>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-3 text-[14px]">
                <span className="text-[#707070]">Notifications</span>
                <button
                  type="button"
                  onClick={() => setView('notifications')}
                  className="inline-flex w-fit items-center gap-1 font-normal text-[#000000] hover:text-[#2962ff] cursor-pointer"
                >
                  <span>{notifSummary}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="16" height="16" fill="none">
                    <path fill="currentColor" d="m7.827 14.078-1.128-.99L10.29 9 6.7 4.911l1.128-.99L12.285 9z" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2.5 px-6 py-5">
              <div>
                {editAlert && (
                  <button
                    type="button"
                    title="Delete alert"
                    onClick={handleDeleteEdit}
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[#f23645]/60 bg-white text-[#f23645] hover:bg-[#fee2e2]/40 cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="20" height="20">
                      <path fill="currentColor" d="M18 7h5v1h-2.01l-1.33 14.64a1.5 1.5 0 0 1-1.5 1.36H9.84a1.5 1.5 0 0 1-1.49-1.36L7.01 8H5V7h5V6c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v1Zm-6-2a1 1 0 0 0-1 1v1h6V6a1 1 0 0 0-1-1h-4ZM8.02 8l1.32 14.54a.5.5 0 0 0 .5.46h8.33a.5.5 0 0 0 .5-.46L19.99 8H8.02Z" />
                    </svg>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-[11px] text-[14px] font-normal text-[#000000] hover:bg-[#f5f5f5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer"
                >
                  {editAlert ? 'Save' : 'Create'}
                </button>
              </div>
            </div>
          </>
        ) : view === 'customDate' ? (() => {
          const base = new Date();
          const viewDt = new Date(base.getFullYear(), base.getMonth() + calOffset, 1);
          const vy = viewDt.getFullYear();
          const vm = viewDt.getMonth();
          const daysInMonth = new Date(vy, vm + 1, 0).getDate();
          const firstDow = (new Date(vy, vm, 1).getDay() + 6) % 7;
          const mLabel = viewDt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
          const fmtIso = (d: number) => `${vy}-${String(vm + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          return (
            <div className="px-6 pb-5 pt-1 flex flex-col gap-3.5 text-[14px]">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex h-[36px] items-center rounded-[8px] border border-[#2962ff] px-3">
                  <input
                    type="text"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className="w-full bg-transparent text-[14px] text-[#000000] tabular-nums outline-none"
                  />
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="#707070" strokeWidth="1.4" className="shrink-0">
                    <rect x="2.5" y="4" width="13" height="11.5" rx="2" />
                    <path d="M2.5 7.5h13M6 2.5v2.5M12 2.5v2.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="flex h-[36px] items-center rounded-[8px] border border-[#ebebeb] px-3 focus-within:border-[#000000]">
                  <input
                    type="text"
                    value={customTime}
                    onChange={(e) => setCustomTime(e.target.value)}
                    placeholder="HH:MM"
                    className="w-full bg-transparent text-[14px] text-[#000000] tabular-nums outline-none"
                  />
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="#707070" strokeWidth="1.4" className="shrink-0">
                    <circle cx="9" cy="9" r="6.5" />
                    <path d="M9 5.5V9l2.5 1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center justify-between px-1">
                <button type="button" onClick={() => setCalOffset((o) => o - 1)} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer">
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4.5 6.5 9l4.5 4.5" /></svg>
                </button>
                <span className="text-[15px] font-medium text-[#000000]">{mLabel}</span>
                <button type="button" onClick={() => setCalOffset((o) => o + 1)} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#707070] hover:bg-[#f2f2f2] hover:text-[#000000] cursor-pointer">
                  <svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4.5 11.5 9 7 13.5" /></svg>
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 rounded-[6px] bg-[#f2f2f2] py-1 text-center text-[12px] text-[#707070]">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[14px]">
                {Array.from({ length: firstDow }, (_, i) => <div key={`cd-p-${i}`} className="h-[34px]" />)}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const day = i + 1;
                  const iso = fmtIso(day);
                  const isSel = customDate === iso;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setCustomDate(iso)}
                      className={cn(
                        'mx-auto flex h-[34px] w-[34px] items-center justify-center rounded-[8px] tabular-nums cursor-pointer',
                        isSel ? 'bg-[#222222] font-medium text-white' : 'text-[#000000] hover:bg-[#f2f2f2]',
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => { setExpMode('custom'); setView('main'); }}
                className="mt-1 h-[38px] w-full rounded-[8px] bg-[#222222] text-[14px] font-medium text-white hover:bg-[#333333] cursor-pointer"
              >
                Set {customDate}
              </button>
            </div>
          );
        })() : view === 'message' ? (
          <>
            {/* Edit Message Sub-View */}
            <div className="px-6 py-2 flex flex-col gap-3.5 text-[14px]">
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] text-[#707070]">Alert name</label>
                <input
                  type="text"
                  value={alertName}
                  onChange={(e) => setAlertName(e.target.value)}
                  className="h-[34px] w-full rounded-[8px] border border-[#ebebeb] bg-white px-3 text-[14px] text-[#000000] outline-none focus:border-[#000000]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] text-[#707070]">Message</label>
                <textarea
                  ref={msgAreaRef}
                  rows={6}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full resize-none rounded-[8px] border border-[#ebebeb] bg-white px-3 py-2.5 text-[14px] leading-relaxed text-[#000000] outline-none focus:border-[#2962ff]"
                />
              </div>
              <div className="relative flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setOpenDd((d) => (d === 'placeholder' ? null : 'placeholder'))}
                  className={cn(
                    'h-[32px] rounded-[8px] border border-[#ebebeb] bg-white px-3 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer',
                    openDd === 'placeholder' && 'bg-[#f2f2f2]',
                  )}
                >
                  Add placeholder
                </button>
                <svg viewBox="0 0 18 18" width="16" height="16" className="shrink-0 text-[#b2b5be]" aria-hidden="true">
                  <path fill="currentColor" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-.25-5.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0ZM9 4.75a2.25 2.25 0 0 1 2.25 2.25c0 1.07-.75 1.7-1.35 2.13-.42.3-.65.5-.65.87v.25h-1.2V10c0-.88.49-1.33 1.02-1.7.46-.33.83-.6.83-1.3a.9.9 0 1 0-1.8 0H6.9A2.1 2.1 0 0 1 9 4.75Z" />
                </svg>
                {openDd === 'placeholder' && (
                  <div className="absolute bottom-[38px] left-0 z-40 w-[296px] max-h-[340px] overflow-y-auto rounded-[10px] border border-[#ebebeb] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)]">
                    {[
                      {
                        group: 'GENERAL',
                        items: [
                          ['Ticker', '{{ticker}}'],
                          ['Exchange', '{{exchange}}'],
                          ['Interval', '{{interval}}'],
                          ['Time', '{{time}}'],
                          ['Timenow', '{{timenow}}'],
                        ],
                      },
                      {
                        group: 'SYMBOL DATA',
                        items: [
                          ['Open', '{{open}}'],
                          ['Close', '{{close}}'],
                          ['High', '{{high}}'],
                          ['Low', '{{low}}'],
                          ['Volume', '{{volume}}'],
                        ],
                      },
                      {
                        group: 'CURRENCY',
                        items: [
                          ['Quote', '{{syminfo.currency}}'],
                          ['Base', '{{syminfo.basecurrency}}'],
                        ],
                      },
                    ].map((sec, idx) => (
                      <div key={sec.group} className={cn(idx > 0 && 'mt-1 border-t border-[#f0f3fa] pt-1')}>
                        <button
                          type="button"
                          onClick={() => setPhOpen((p) => ({ ...p, [sec.group]: !p[sec.group] }))}
                          className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[11px] font-normal tracking-[0.4px] text-[#707070] hover:bg-[#f2f2f2] cursor-pointer"
                        >
                          <span>{sec.group}</span>
                          <Chevron open={phOpen[sec.group]} />
                        </button>
                        {phOpen[sec.group] && sec.items.map(([lbl, tok]) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => {
                              setMessage((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${tok}`);
                              setOpenDd(null);
                              msgAreaRef.current?.focus();
                            }}
                            className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13.5px] text-[#000000] hover:bg-[#f2f2f2] cursor-pointer"
                          >
                            <span className="font-medium">{lbl}</span>
                            <span className="text-[12.5px] text-[#707070] tabular-nums">{tok}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 px-6 py-5">
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-[11px] text-[14px] font-normal text-[#000000] hover:bg-[#f5f5f5] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] bg-[#222222] px-4 text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer">
                Apply
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Notifications Sub-View */}
            <div className="px-6 py-2 flex flex-col gap-4 text-[14px]">
              {[
                {
                  label: 'Notify in app',
                  help: true,
                  desc: <>Provides a push notification <span className="text-[#2962ff]">in the mobile app</span>.</>,
                  checked: notifApp,
                  set: setNotifApp,
                },
                {
                  label: 'Show toast notification',
                  help: false,
                  desc: 'Displays an onsite notification in the page corner.',
                  checked: notifToast,
                  set: setNotifToast,
                },
                {
                  label: 'Send email',
                  help: false,
                  desc: <>Provides an email notification to the address specified in your <span className="text-[#2962ff]">account settings</span>.</>,
                  checked: notifEmail,
                  set: setNotifEmail,
                },
                {
                  label: 'Webhook URL',
                  help: true,
                  desc: 'Sends a POST request to your specified URL when your alert triggers.',
                  checked: notifWebhook,
                  set: setNotifWebhook,
                },
                {
                  label: 'Play sound',
                  help: false,
                  desc: 'Plays an audio cue when your alert triggers.',
                  checked: notifSound,
                  set: setNotifSound,
                },
                {
                  label: 'Send plain text',
                  help: true,
                  desc: 'Sends plain text to an alternative email.',
                  checked: notifPlain,
                  set: setNotifPlain,
                },
              ].map((row) => (
                <div key={row.label} className="flex flex-col gap-1">
                  <label className="flex items-center gap-2.5 text-[14px] font-medium text-[#000000] cursor-pointer">
                    <input type="checkbox" checked={row.checked} onChange={(e) => row.set(e.target.checked)} className="size-[18px] accent-[#1f1f1f]" />
                    <span>{row.label}</span>
                    {row.help && (
                      <svg viewBox="0 0 18 18" width="16" height="16" className="shrink-0 text-[#b2b5be]" aria-hidden="true">
                        <path fill="currentColor" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-.25-5.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0ZM9 4.75a2.25 2.25 0 0 1 2.25 2.25c0 1.07-.75 1.7-1.35 2.13-.42.3-.65.5-.65.87v.25h-1.2V10c0-.88.49-1.33 1.02-1.7.46-.33.83-.6.83-1.3a.9.9 0 1 0-1.8 0H6.9A2.1 2.1 0 0 1 9 4.75Z" />
                      </svg>
                    )}
                  </label>
                  <span className="text-[12.5px] text-[#707070] leading-snug">{row.desc}</span>
                  {row.label === 'Webhook URL' && notifWebhook && (
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 h-[34px] rounded-[8px] border border-[#ebebeb] px-3 text-[13.5px] outline-none focus:border-[#000000]"
                    />
                  )}
                </div>
              ))}
              <div className="my-0.5 h-px bg-[#ebebeb]" />
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-medium text-[#000000]">
                    Notification schedule
                    <svg viewBox="0 0 18 18" width="16" height="16" className="shrink-0 text-[#b2b5be]" aria-hidden="true">
                      <path fill="currentColor" d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16Zm-.25-5.25a.75.75 0 1 1 1.5 0 .75.75 0 0 1-1.5 0ZM9 4.75a2.25 2.25 0 0 1 2.25 2.25c0 1.07-.75 1.7-1.35 2.13-.42.3-.65.5-.65.87v.25h-1.2V10c0-.88.49-1.33 1.02-1.7.46-.33.83-.6.83-1.3a.9.9 0 1 0-1.8 0H6.9A2.1 2.1 0 0 1 9 4.75Z" />
                    </svg>
                  </span>
                  <div className="flex-1">
                    <TvSelect
                      value={notifSchedule}
                      onChange={setNotifSchedule}
                      options={['24/7', 'Weekdays', 'Standard working hours']}
                    />
                  </div>
                </div>
                <span className="text-[12.5px] text-[#707070]">Notifications are muted outside this schedule.</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 px-6 py-5">
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] border border-[#ebebeb] bg-white px-[11px] text-[14px] font-normal text-[#000000] hover:bg-[#f5f5f5] cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={() => setView('main')} className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-normal text-white hover:bg-[#333333] cursor-pointer">
                Apply
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
