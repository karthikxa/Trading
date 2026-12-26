'use client';

import React, { useState } from 'react';
import { TV_EMOJI_CATEGORY_SVGS, TV_TWEMOJI_LIST } from './tvEmojiData';
import { cn } from '@/lib/utils';

interface Props {
  onPickEmoji: (char: string, src: string) => void;
  onPickMarker: (id: string) => void;
}

const FONT = '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';

export default function TvEmojiPicker({ onPickEmoji, onPickMarker }: Props) {
  const [catIdx, setCatIdx] = useState(0);
  const [bottomTab, setBottomTab] = useState<'emojis' | 'stickers' | 'icons'>('emojis');
  const [recent, setRecent] = useState<Array<{ src: string; char: string }>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('tv_recent_emojis_v1') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });

  const handlePick = (item: { src: string; char: string }) => {
    const next = [item, ...recent.filter((r) => r.src !== item.src)].slice(0, 16);
    setRecent(next);
    try {
      localStorage.setItem('tv_recent_emojis_v1', JSON.stringify(next));
    } catch { /* ignore */ }
    onPickEmoji(item.char, item.src);
  };

  return (
    <div
      style={{
        fontFamily: FONT,
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="flex w-[354px] max-h-[calc(100vh-120px)] flex-col rounded-[12px] border border-[#e0e3eb] bg-white shadow-[0_8px_28px_rgba(0,0,0,0.14)] overflow-hidden"
    >
      {/* Top 9 TradingView category tabs */}
      <div className="flex items-center justify-between border-b border-[#ebebeb] px-1 pt-1 shrink-0">
        {TV_EMOJI_CATEGORY_SVGS.map((svg, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setCatIdx(idx)}
            className={cn(
              'flex h-[38px] flex-1 items-center justify-center rounded-t-[6px] border-b-2 transition-colors cursor-pointer',
              catIdx === idx
                ? 'border-[#2962ff] text-[#131722] bg-[#f8f9fd]'
                : 'border-transparent text-[#787b86] hover:text-[#131722] hover:bg-[#f0f3fa]',
            )}
          >
            <span
              className="flex items-center justify-center [&_svg]:w-[22px] [&_svg]:h-[22px]"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </button>
        ))}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 min-h-[260px]">
        {bottomTab === 'icons' ? (
          <div className="flex flex-col gap-1">
            <div className="px-1 pb-1 text-[11px] font-medium tracking-wide text-[#787b86] uppercase">
              Markers
            </div>
            {[
              { id: 'arrowmarkup', label: 'Arrow Mark Up' },
              { id: 'arrowmarkdown', label: 'Arrow Mark Down' },
              { id: 'flagmark', label: 'Flag Mark' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onPickMarker(m.id)}
                className="flex w-full items-center rounded-[6px] px-3 py-2 text-[14px] text-[#131722] hover:bg-[#f0f3fa] cursor-pointer text-left"
              >
                {m.label}
              </button>
            ))}
          </div>
        ) : (
          <>
            {recent.length > 0 && (
              <div className="mb-3">
                <div className="px-1 pb-1.5 text-[11px] font-medium tracking-wide text-[#787b86] uppercase">
                  Recently used
                </div>
                <div className="grid grid-cols-8 gap-0.5">
                  {recent.map((item) => (
                    <button
                      key={`r-${item.src}`}
                      type="button"
                      onClick={() => handlePick(item)}
                      className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] cursor-pointer"
                    >
                      <img src={item.src} alt={item.char} className="size-[26px] object-contain" loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="px-1 pb-1.5 text-[11px] font-medium tracking-wide text-[#787b86] uppercase">
              {bottomTab === 'stickers' ? 'Stickers' : 'Smiles & People'}
            </div>
            <div className="grid grid-cols-8 gap-0.5">
              {TV_TWEMOJI_LIST.map((item) => (
                <button
                  key={item.src}
                  type="button"
                  onClick={() => handlePick(item)}
                  className="flex h-[38px] w-[38px] items-center justify-center rounded-[6px] hover:bg-[#f0f3fa] cursor-pointer"
                >
                  <img src={item.src} alt={item.char} className="size-[26px] object-contain" loading="lazy" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom Tabs: Emojis | Stickers | Icons */}
      <div className="flex items-center justify-around border-t border-[#ebebeb] bg-white px-2 shrink-0">
        {([
          ['emojis', 'Emojis'],
          ['stickers', 'Stickers'],
          ['icons', 'Icons'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setBottomTab(id)}
            className={cn(
              'h-[42px] px-4 text-[14px] font-medium border-b-2 transition-colors cursor-pointer',
              bottomTab === id
                ? 'border-[#2962ff] text-[#2962ff]'
                : 'border-transparent text-[#787b86] hover:text-[#131722]',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
