'use client';

import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Vela } from '@luxalgo/vela';
import { cn } from '@/lib/utils';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIMES = Array.from({ length: 96 }, (_, i) => {
  const h = String(Math.floor(i / 4)).padStart(2, '0');
  const m = String((i % 4) * 15).padStart(2, '0');
  return `${h}:${m}`;
});

function fmtDateInput(d: Date): string {
  const yr = String(d.getFullYear()).slice(-2);
  return `${SHORT_DAYS[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} '${yr}`;
}

function buildMonthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  // Monday-first index (0=Mo .. 6=Su)
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const TV_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Trebuchet MS", Arial, sans-serif',
  textTransform: 'none',
  fontVariant: 'normal',
  fontVariantCaps: 'normal',
  fontFeatureSettings: '"smcp" 0, "c2sc" 0',
};

export interface TvGoToDateModalProps {
  open: boolean;
  onClose: () => void;
  getChart: () => Vela | null;
  initialTab?: 'date' | 'range';
  onSelectRange?: (fromMs: number, toMs: number) => void;
}

export default function TvGoToDateModal({ open, onClose, getChart, initialTab = 'date', onSelectRange }: TvGoToDateModalProps) {
  const today = useMemo(() => new Date(), []);
  const [tab, setTab] = useState<'date' | 'range'>(initialTab);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selected, setSelected] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [endDate, setEndDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [editingField, setEditingField] = useState<'start' | 'end'>('start');
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:45');
  const [timeMenu, setTimeMenu] = useState<'start' | 'end' | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const cells = buildMonthGrid(viewYear, viewMonth);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  const applyGoTo = () => {
    const [sh, sm] = startTime.split(':').map(Number);
    const from = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), sh || 0, sm || 0).getTime();
    if (tab === 'range' && onSelectRange) {
      const [eh, em] = endTime.split(':').map(Number);
      const to = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), eh || 23, em || 59).getTime();
      onSelectRange(Math.min(from, to), Math.max(from, to));
      onClose();
      return;
    }
    const ch = getChart() as unknown as {
      getVisibleRange?: () => { from: number; to: number } | null;
      setVisibleRange?: (r: { from: number; to: number }) => void;
    } | null;
    if (ch?.setVisibleRange) {
      if (tab === 'range') {
        const [eh, em] = endTime.split(':').map(Number);
        const to = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), eh || 23, em || 59).getTime();
        ch.setVisibleRange({ from: Math.min(from, to), to: Math.max(from, to) });
      } else {
        const vr = ch.getVisibleRange?.();
        const span = vr && vr.to > vr.from ? vr.to - vr.from : 3 * 86_400_000;
        ch.setVisibleRange({ from: from - span * 0.5, to: from + span * 0.5 });
      }
    }
    onClose();
  };

  const isSameDay = (a: Date, y: number, m: number, d: number) =>
    a.getFullYear() === y && a.getMonth() === m && a.getDate() === d;

  const isFuture = (y: number, m: number, d: number) => {
    const cand = new Date(y, m, d).getTime();
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return cand > t;
  };

  const activeDate = editingField === 'start' || tab === 'date' ? selected : endDate;

  return createPortal(
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[320] flex items-center justify-center bg-transparent p-4"
    >
      <div
        ref={modalRef}
        style={{
          ...TV_TEXT_STYLE,
          boxShadow: '0 12px 40px rgba(19, 23, 34, 0.16), 0 0 0 1px rgba(0,0,0,0.04)',
        }}
        className="w-[336px] max-w-full overflow-visible rounded-[16px] bg-white text-[#131722] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h3 className="text-[18px] font-semibold text-[#000000]">Go to</h3>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-5 border-b border-[#f0f0f0] px-5">
          {(['date', 'range'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); setTimeMenu(null); }}
              className={cn(
                'relative pb-2.5 text-[14px] font-medium cursor-pointer transition-colors',
                tab === t ? 'text-[#000000]' : 'text-[#787b86] hover:text-[#131722]',
              )}
            >
              <span>{t === 'date' ? 'Date' : 'Custom range'}</span>
              {tab === t && <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#1f1f1f]" />}
            </button>
          ))}
        </div>

        {/* Date + Time inputs */}
        <div className="space-y-2.5 px-5 pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setEditingField('start'); setTimeMenu(null); }}
              className={cn(
                'flex h-[36px] flex-1 items-center justify-between rounded-[8px] border px-3 text-[13.5px] cursor-pointer',
                editingField === 'start' || tab === 'date' ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
              )}
            >
              <span>{fmtDateInput(selected)}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[#787b86]">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M16 3v4M8 3v4M3 10h18" strokeLinecap="round" />
              </svg>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTimeMenu((m) => (m === 'start' ? null : 'start'))}
                className={cn(
                  'flex h-[36px] w-[108px] items-center justify-between rounded-[8px] border px-3 text-[13.5px] tabular-nums cursor-pointer',
                  timeMenu === 'start' ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
                )}
              >
                <span>{startTime}</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[#787b86]">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" strokeLinecap="round" />
                </svg>
              </button>
              {timeMenu === 'start' && (
                <div
                  style={{ boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }}
                  className="absolute right-0 top-[40px] z-30 max-h-[210px] w-[112px] overflow-y-auto rounded-[8px] border border-[#e0e3eb] bg-white p-1"
                >
                  {TIMES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => { setStartTime(t); setTimeMenu(null); }}
                      className={cn(
                        'flex w-full rounded-[5px] px-2.5 py-1.5 text-[13px] tabular-nums cursor-pointer',
                        startTime === t ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {tab === 'range' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setEditingField('end'); setTimeMenu(null); }}
                className={cn(
                  'flex h-[36px] flex-1 items-center justify-between rounded-[8px] border px-3 text-[13.5px] cursor-pointer',
                  editingField === 'end' ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
                )}
              >
                <span>{fmtDateInput(endDate)}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[#787b86]">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M16 3v4M8 3v4M3 10h18" strokeLinecap="round" />
                </svg>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTimeMenu((m) => (m === 'end' ? null : 'end'))}
                  className={cn(
                    'flex h-[36px] w-[108px] items-center justify-between rounded-[8px] border px-3 text-[13.5px] tabular-nums cursor-pointer',
                    timeMenu === 'end' ? 'border-[#2962ff] ring-1 ring-[#2962ff]' : 'border-[#e0e3eb] hover:border-[#b2b5be]',
                  )}
                >
                  <span>{endTime}</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[#787b86]">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" strokeLinecap="round" />
                  </svg>
                </button>
                {timeMenu === 'end' && (
                  <div
                    style={{ boxShadow: '0 6px 24px rgba(0,0,0,0.14)' }}
                    className="absolute right-0 top-[40px] z-30 max-h-[210px] w-[112px] overflow-y-auto rounded-[8px] border border-[#e0e3eb] bg-white p-1"
                  >
                    {TIMES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => { setEndTime(t); setTimeMenu(null); }}
                        className={cn(
                          'flex w-full rounded-[5px] px-2.5 py-1.5 text-[13px] tabular-nums cursor-pointer',
                          endTime === t ? 'bg-[#1f1f1f] text-white' : 'text-[#131722] hover:bg-[#f0f3fa]',
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2.5">
          <button type="button" onClick={prevMonth} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f0f3fa] cursor-pointer">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M10 3.5 5.5 8 10 12.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <span className="text-[14.5px] font-medium text-[#131722]">
            {MONTHS[viewMonth]} {viewYear}
          </span>
          <button type="button" onClick={nextMonth} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#f0f3fa] cursor-pointer">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 3.5 10.5 8 6 12.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>

        {/* Weekday header */}
        <div className="mx-5 grid grid-cols-7 rounded-[6px] bg-[#f5f6f8] py-1 text-center text-[12px] text-[#787b86]">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => <span key={w}>{w}</span>)}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-y-1 px-5 py-2.5 text-center text-[13.5px]">
          {cells.map((day, i) => {
            if (!day) return <span key={`e-${i}`} />;
            const isSel = isSameDay(activeDate, viewYear, viewMonth, day);
            const isTod = isSameDay(today, viewYear, viewMonth, day);
            const fut = isFuture(viewYear, viewMonth, day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => {
                  const picked = new Date(viewYear, viewMonth, day);
                  if (tab === 'range' && editingField === 'end') setEndDate(picked);
                  else setSelected(picked);
                }}
                className={cn(
                  'mx-auto flex h-[32px] w-[32px] items-center justify-center rounded-[8px] transition-colors cursor-pointer',
                  isSel
                    ? 'bg-[#1f1f1f] font-semibold text-white'
                    : fut
                      ? 'text-[#b2b5be] hover:bg-[#f5f6f8]'
                      : 'text-[#131722] hover:bg-[#f0f3fa]',
                  isTod && !isSel && 'underline decoration-2 underline-offset-4',
                )}
              >
                {day}
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#f0f0f0] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-[34px] rounded-[8px] border border-[#e0e3eb] px-4 text-[14px] font-medium text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={applyGoTo}
            className="h-[34px] rounded-[8px] bg-[#1f1f1f] px-4 text-[14px] font-medium text-white hover:bg-[#000000] cursor-pointer"
          >
            Go to
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
