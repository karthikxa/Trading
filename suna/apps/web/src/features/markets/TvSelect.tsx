'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export interface TvSelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface TvSelectProps<T extends string = string> {
  value: T;
  options: readonly (T | TvSelectOption<T>)[];
  onChange: (value: T) => void;
  className?: string;
  menuWidth?: number;
}

export default function TvSelect<T extends string = string>({
  value,
  options,
  onChange,
  className,
  menuWidth,
}: TvSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 160, openUp: false });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const normalized: TvSelectOption<T>[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt as T, label: opt } : opt,
  );
  const current = normalized.find((o) => o.value === value) ?? normalized[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const estH = normalized.length * 36 + 12;
      const openUp = window.innerHeight - r.bottom < estH && r.top > estH;
      setPos({
        left: r.left,
        top: openUp ? r.top - 6 : r.bottom + 6,
        width: menuWidth ?? Math.max(r.width, 148),
        openUp,
      });
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={cn(
          'inline-flex h-[34px] items-center justify-between gap-2 rounded-[8px] border border-[#d1d4dc] bg-white px-3 text-[14px] font-normal text-[#131722] outline-none transition-colors hover:border-[#a3a6af] cursor-pointer',
          open && 'border-[#2962ff]',
          className,
        )}
      >
        <span className="truncate">{current?.label ?? value}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className={cn('shrink-0 text-[#131722] transition-transform', open && 'rotate-180')}
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              left: Math.min(pos.left, window.innerWidth - pos.width - 8),
              top: pos.openUp ? undefined : pos.top,
              bottom: pos.openUp ? window.innerHeight - pos.top : undefined,
              width: pos.width,
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.14)',
              fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
            }}
            className="fixed z-[1000] overflow-hidden rounded-[8px] border border-[#e0e3eb] bg-white py-1.5"
          >
            {normalized.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center px-3 py-[7px] text-left text-[14px] font-normal transition-colors cursor-pointer',
                    active
                      ? 'bg-[#1f1f1f] text-white'
                      : 'text-[#131722] hover:bg-[#f0f3fa]',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
