'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type TvRightRailPanel =
  | 'watchlist'
  | 'alerts'
  | 'objectTree'
  | 'ai'
  | 'journal'
  | null;

interface TvRightRailProps {
  active: TvRightRailPanel;
  onSelect: (panel: Exclude<TvRightRailPanel, null>) => void;
}

function RailBtn({
  title,
  active,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        'flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[8px] transition-colors cursor-pointer',
        active
          ? 'bg-[#f2f2f2] text-[#131722]'
          : 'text-[#131722] hover:bg-[#f2f2f2]',
      )}
    >
      {children}
    </button>
  );
}

/** TradingView 44px right-side widget rail (verbatim SVGs from tv-journal-spec.json). */
export default function TvRightRail({ active, onSelect }: TvRightRailProps) {
  return (
    <aside
      aria-label="Chart widgets"
      className="flex h-full w-[45px] shrink-0 flex-col items-center justify-between bg-white py-1 select-none"
      style={{ fontFamily: '"Trebuchet MS", Arial, sans-serif' }}
    >
      <div className="flex flex-col items-center gap-[2px]">
        <RailBtn
          title="Watchlist, details, and news"
          active={active === 'watchlist'}
          onClick={() => onSelect('watchlist')}
        >
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <path
              fill="currentColor"
              d="M30 10a3 3 0 0 1 3 3v17l-.004.154a3 3 0 0 1-2.842 2.842L30 33H14l-.155-.004A3 3 0 0 1 11 30V13a3 3 0 0 1 3-3zm-16 1a2 2 0 0 0-2 2v17a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V13a2 2 0 0 0-2-2zm14 16H16v-1h12zm0-5H16v-1h12zm0-5H16v-1h12z"
            />
          </svg>
        </RailBtn>

        <RailBtn
          title="Alerts"
          active={active === 'alerts'}
          onClick={() => onSelect('alerts')}
        >
          <svg viewBox="0 0 44 44" width="44" height="44">
            <path
              fill="currentColor"
              d="M35 14.66 29.16 9l-.7.72 5.84 5.66.7-.72ZM9 14.66 14.84 9l.7.72-5.84 5.66-.7-.72ZM22 16v7h-5v1h6v-8h-1Z"
            />
            <path
              fill="currentColor"
              fillRule="evenodd"
              d="M22 33a11 11 0 1 0 0-22 11 11 0 0 0 0 22Zm0-1a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z"
            />
          </svg>
        </RailBtn>

        <RailBtn
          title="Object tree and data window"
          active={active === 'objectTree'}
          onClick={() => onSelect('objectTree')}
        >
          <svg viewBox="0 0 44 44" width="44" height="44">
            <path
              fill="currentColor"
              d="M21.34 12.13a1 1 0 0 1 .98 0l10.41 5.93a1 1 0 0 1 0 1.73l-10.4 5.93a1 1 0 0 1-.99 0L10.78 19.8a1 1 0 0 1 0-1.75l10.56-5.92Zm.49.87-10.56 5.93 10.56 5.93 10.4-5.93L21.84 13ZM33.5 24.86l-11.66 6.8L10 25l.5-.87 11.33 6.38L32.99 24l.5.87Z"
            />
          </svg>
        </RailBtn>
      </div>

      <div className="flex flex-col items-center gap-[2px]">
        <RailBtn
          title="AI Copilot"
          active={active === 'ai'}
          onClick={() => onSelect('ai')}
        >
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <defs>
              <linearGradient
                gradientUnits="userSpaceOnUse"
                x1="10.69"
                x2="33.31"
                y1="33.31"
                y2="10.69"
                id="tv-ai-copilot-grad"
              >
                <stop offset="0" stopColor="currentColor" />
                <stop offset=".22" stopColor="#d65bd2" />
                <stop offset=".36" stopColor="#7846f0" />
                <stop offset=".5" stopColor="#6450dc" />
                <stop offset=".64" stopColor="#5064ff" />
                <stop offset=".78" stopColor="#3c8cc8" />
                <stop offset="1" stopColor="currentColor" />
              </linearGradient>
              <mask width="44" height="44" x="0" y="0" maskUnits="userSpaceOnUse" id="tv-ai-copilot-mask">
                <path
                  stroke="#fff"
                  strokeLinejoin="round"
                  d="m22 10.5-1.53 4.15a9.9 9.9 0 0 1-5.82 5.82L10.5 22l4.15 1.53c2.7 1 4.82 3.13 5.82 5.82L22 33.5l1.53-4.15c1-2.7 3.13-4.82 5.82-5.82L33.5 22l-4.15-1.53a9.9 9.9 0 0 1-5.82-5.82Z"
                />
              </mask>
            </defs>
            <g mask="url(#tv-ai-copilot-mask)">
              <path fill="url(#tv-ai-copilot-grad)" d="M0 0h44v44H0z" />
            </g>
          </svg>
        </RailBtn>

        <RailBtn title="Screeners" onClick={() => onSelect('watchlist')}>
          <svg viewBox="0 0 44 44" width="44" height="44" fill="currentColor">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M22 8a14 14 0 1 0 0 28 14 14 0 0 0 0-28ZM9 22a13 13 0 0 1 22.03-9.35L27.5 16.2a8 8 0 1 0 .68.73l3.55-3.55A13 13 0 1 1 9 22Zm17.79-5.1a7 7 0 1 0 .68.74l-3.62 3.6A2 2 0 0 1 22 24a2 2 0 1 1 1.25-3.56l3.54-3.54Z"
            />
          </svg>
        </RailBtn>

        <RailBtn title="Pine Screener" onClick={() => onSelect('objectTree')}>
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <path
              fill="currentColor"
              d="M35.903 35.205A.501.501 0 0 1 35.5 36h-13a.501.501 0 0 1-.403-.795l2.363-3.228.807.59L23.485 35h11.03l-1.782-2.434.807-.59zM22 8c7.732 0 14 6.268 14 14 0 1.762-.326 3.447-.92 5h-1.077A13 13 0 0 0 35 22c0-3.41-1.315-6.512-3.463-8.831l-3.54 3.54A7.97 7.97 0 0 1 30 22h-1a6.97 6.97 0 0 0-1.71-4.583l-3.57 3.568c.177.298.28.644.28 1.015a2 2 0 1 1-.986-1.722l3.568-3.568A7 7 0 1 0 22 29v1a8 8 0 1 1 5.29-13.998l3.54-3.54A12.95 12.95 0 0 0 22 9C14.82 9 9 14.82 9 22c0 6.843 5.288 12.451 12 12.962v1C13.735 35.45 8 29.397 8 22c0-7.732 6.268-14 14-14m6.986 15.56a.5.5 0 0 1 .396.177l4.94 5.85a.502.502 0 0 1-.116.745l-3.089 1.95a.5.5 0 0 1-.589-.04l-2.869-2.417-3.433 1.206a.501.501 0 0 1-.565-.774l4.94-6.5.078-.081a.5.5 0 0 1 .307-.116m-3.521 5.976 2.133-.748.063-.018a.5.5 0 0 1 .425.107l2.807 2.364 2.294-1.448-4.167-4.935z"
            />
          </svg>
        </RailBtn>

        <RailBtn title="Calendars" onClick={() => onSelect('journal')}>
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <path
              fill="currentColor"
              d="M17 12h10v-2h1v2h3a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H13a3 3 0 0 1-2.996-2.846L10 31V15a3 3 0 0 1 3-3h3v-2h1zm-6 19a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V20H11zm2-18a2 2 0 0 0-2 2v4h22v-4a2 2 0 0 0-2-2h-3v2h-1v-2H17v2h-1v-2z"
            />
          </svg>
        </RailBtn>

        <RailBtn
          title="Trading Journal"
          active={active === 'journal'}
          onClick={() => onSelect('journal')}
        >
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <path
              fill="currentColor"
              d="M31 10a3 3 0 0 1 3 3v7h-1v-7a2 2 0 0 0-2-2H13a2 2 0 0 0-2 2v18a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2v-1h1v1a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3zm-2.689 15.254 3.686 2.972-.314.39-.314.389-3.372-2.719-3.371 2.719-.627-.78L27.998 25zm9.372-2.865.314.39-3.685 2.971-.314.254-3.999-3.226.627-.779 3.371 2.719 3.372-2.719zM24 24h-9v-1h9zm5-6H15v-1h14z"
            />
          </svg>
        </RailBtn>

        <div className="my-1 h-px w-6 bg-[#ebebeb]" />

        <RailBtn title="Help">
          <svg viewBox="0 0 44 44" width="44" height="44" fill="none">
            <path
              fill="currentColor"
              d="M22 8c7.732 0 14 6.268 14 14s-6.268 14-14 14S8 29.732 8 22 14.268 8 22 8m0 1C14.82 9 9 14.82 9 22s5.82 13 13 13 13-5.82 13-13S29.18 9 22 9m.201 18.01A2.016 2.016 0 0 1 24 29l-.01.204A2.017 2.017 0 0 1 22 31l-.201-.01a2.02 2.02 0 0 1-1.788-1.785L20 29c0-1.104.917-2 2-2zM22 28c-.537 0-1 .455-1 1s.462 1 1 1 1-.455 1-1-.462-1-1-1m.31-15C24.9 13 27 15.1 27 17.69a4.31 4.31 0 0 1-2.195 3.754l-.872.492a2.81 2.81 0 0 0-1.433 2.45V25h-1v-.614c0-1.377.743-2.647 1.942-3.322l.872-.49A3.31 3.31 0 0 0 26 17.688 3.69 3.69 0 0 0 22.31 14H22a4 4 0 0 0-4 4h-1a5 5 0 0 1 5-5z"
            />
          </svg>
        </RailBtn>
      </div>
    </aside>
  );
}
