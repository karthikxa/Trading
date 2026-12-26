'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

const BROKERS = [
  { id: 'delta', name: 'Delta Exchange', rating: '4.5', badge: 'FEATURED', logo: 'https://static.tradingview.com/static/bundles/delta.82c670706ec56d6f5640.svg' },
  { id: 'kotak', name: 'Kotak Neo', rating: '4.3', star: true, logo: 'https://static.tradingview.com/static/bundles/kotak.652959054e1f56c72b72.svg' },
  { id: 'dhan', name: 'Dhan', rating: '4.7', logo: 'https://static.tradingview.com/static/bundles/dhan.374b9a0553b601666032.svg' },
  { id: 'upstox', name: 'Upstox', rating: '4.6', logo: 'https://static.tradingview.com/static/bundles/upstox.7d511b604e90ca171f9d.svg' },
  { id: 'fyers', name: 'Fyers', rating: '4.5', logo: 'https://static.tradingview.com/static/bundles/fyers.3815636937428eb291a0.svg' },
  { id: 'coinswitch', name: 'CoinSwitch', rating: '4.4', logo: 'https://static.tradingview.com/static/bundles/coinswitch.f37b1f0d1365afb34d6b.svg' },
  { id: 'angel', name: 'Angel One', rating: '4.4', logo: 'https://static.tradingview.com/static/bundles/angelone.c54e61fe644856369186.svg' },
  { id: 'aliceblue', name: 'Alice Blue', rating: '4.3', logo: 'https://static.tradingview.com/static/bundles/aliceblue.d259f04c6d71729549a3.svg' },
  { id: 'indmoney', name: 'INDmoney', rating: '4.3', logo: 'https://static.tradingview.com/static/bundles/indstocks.39850e729ecc07c7158e.svg' },
  { id: 'ibkr', name: 'Interactive Brokers', rating: '4.1', logo: 'https://static.tradingview.com/static/bundles/ibkr.6841121c4a780f84aa77.svg' },
  { id: 'bajaj', name: 'Bajaj Broking', rating: '4.0', logo: 'https://static.tradingview.com/static/bundles/bajaj.ca798c0948663a744bfe.svg' },
  { id: 'phonepe', name: 'PhonePe Invest', rating: '3.7', logo: 'https://static.tradingview.com/static/bundles/sharemarket.6f566234d6bbf835ac82.svg' },
  { id: 'paytm', name: 'Paytm Money', rating: '3.6', logo: 'https://static.tradingview.com/static/bundles/paytm.57ebdc7576dc5abd1d8b.svg' },
  { id: 'motilal', name: 'Motilal Oswal', rating: '3.6', logo: 'https://static.tradingview.com/static/bundles/motilaloswal.c93ed520a9a53def71b2.svg' },
] as const;

interface TvBrokersModalProps {
  open: boolean;
  onClose: () => void;
  onSelectPaper: () => void;
  onSelectReplay: () => void;
  onConnectBroker: (brokerId: string, brokerName: string) => void;
}

interface BrokerStatus {
  dhanConnected: boolean;
  dhanClientId?: string;
}

export default function TvBrokersModal({
  open,
  onClose,
  onSelectPaper,
  onSelectReplay,
  onConnectBroker,
}: TvBrokersModalProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<BrokerStatus>({ dhanConnected: false });
  const [selected, setSelected] = useState<(typeof BROKERS)[number] | null>(null);
  const [dontRemember, setDontRemember] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const sync = () => {
      fetch('/api/dhan/auth/status', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          if (!active) return;
          setStatus({ dhanConnected: Boolean(d?.connected), dhanClientId: d?.clientId });
        })
        .catch(() => {});
    };
    sync();
    window.addEventListener('dhan-token-updated', sync);
    return () => {
      active = false;
      window.removeEventListener('dhan-token-updated', sync);
    };
  }, [open]);

  if (!open) return null;

  const list = BROKERS.filter((b) => !q.trim() || b.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        textTransform: 'none',
        fontVariant: 'normal',
        fontVariantCaps: 'normal',
        fontFeatureSettings: '"smcp" 0, "c2sc" 0',
      }}
      className="fixed inset-0 z-[210] flex items-center justify-center bg-black/25 p-4"
    >
      <div className="relative flex h-[618px] max-h-[88vh] w-[704px] max-w-full flex-col overflow-hidden rounded-[12px] bg-white shadow-[0_16px_48px_rgba(19,23,34,0.18)]">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
          </svg>
        </button>

        <div className="flex-1 overflow-y-auto px-6 pt-7 pb-5">
          {/* Practice risk-free */}
          <h3 className="mb-4 text-[18px] font-semibold text-[#131722]">Practice risk-free</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem('tv_active_broker_v1', 'paper');
                  window.dispatchEvent(new CustomEvent('tv-broker-updated', { detail: { id: 'paper', name: 'Paper Trading' } }));
                } catch {}
                onSelectPaper();
                onClose();
              }}
              className="flex h-[113px] items-center gap-4 rounded-[12px] border border-[#ebebeb] px-5 text-left hover:border-[#d1d4dc] hover:bg-[#f8f9fd] transition-colors cursor-pointer"
            >
              <img
                src="/favicon.svg"
                alt="Paper Trading"
                className="h-12 w-12 shrink-0 rounded-[10px] object-contain"
              />
              <span className="flex flex-col">
                <span className="text-[14px] font-semibold text-[#131722]">Paper Trading</span>
                <span className="text-[12px] text-[#787b86]">Brokerage simulator</span>
                <span className="text-[12px] text-[#787b86]">by Zed</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => { onSelectReplay(); onClose(); }}
              className="flex h-[113px] items-center gap-4 rounded-[12px] border border-[#ebebeb] px-5 text-left hover:border-[#d1d4dc] hover:bg-[#f8f9fd] transition-colors cursor-pointer"
            >
              <img
                src="https://static.tradingview.com/static/bundles/replay-broker.c89db18f40570aa1a1c5.svg"
                alt="Replay Trading"
                className="h-12 w-12 shrink-0 rounded-[10px]"
              />
              <span className="flex flex-col">
                <span className="text-[14px] font-semibold text-[#131722]">Replay Trading</span>
                <span className="text-[12px] text-[#787b86]">Simulator</span>
                <span className="text-[12px] text-[#787b86]">on historical data</span>
              </span>
            </button>
          </div>

          {/* Trade with your broker */}
          <div className="mt-7 mb-4 flex items-center justify-between gap-3">
            <h3 className="text-[18px] font-semibold text-[#131722]">Trade with your broker</h3>
            {searchOpen ? (
              <input
                autoFocus
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onBlur={() => { if (!q) setSearchOpen(false); }}
                placeholder="Search broker..."
                className="h-8 w-[180px] rounded-[8px] border border-[#d1d4dc] px-3 text-[13px] outline-none focus:border-[#2962ff]"
              />
            ) : (
              <button
                type="button"
                title="Search brokers"
                onClick={() => setSearchOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {list.map((b) => {
              const isConnected = b.id === 'dhan' && status.dhanConnected;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelected(b)}
                  className={`relative flex h-[152px] flex-col items-center justify-center rounded-[12px] border px-3 hover:bg-[#f8f9fd] transition-colors cursor-pointer ${
                    isConnected ? 'border-[#089981] bg-[#089981]/[0.03]' : 'border-[#ebebeb] hover:border-[#d1d4dc]'
                  }`}
                >
                  {isConnected ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-[#089981] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-white">
                      CONNECTED
                    </span>
                  ) : 'badge' in b && b.badge ? (
                    <span className="absolute left-2 top-2 rounded bg-[#1f1f1f] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-white">
                      {b.badge}
                    </span>
                  ) : null}
                  {'star' in b && b.star && (
                    <span className="absolute right-2.5 top-2.5 text-[14px] text-[#f59e0b]">★</span>
                  )}
                  <img
                    src={b.logo}
                    alt={b.name}
                    className="mb-3 h-12 w-12 shrink-0 rounded-[10px] object-contain"
                  />
                  <span className="text-[13px] font-medium text-[#131722]">{b.name}</span>
                  <span className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-[#131722]">
                    <span>★</span>
                    <span>{b.rating}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer synced with Connectors page */}
        <div className="flex items-center justify-between border-t border-[#ebebeb] px-6 py-3.5">
          <Link
            href="/projects/trading/admin/connectors"
            onClick={onClose}
            className="flex items-center gap-2 text-[14px] font-medium text-[#131722] hover:text-[#2962ff] cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.9 5.03" strokeLinecap="round" />
              <path d="M14 11a5 5 0 0 0-7.07 0L4.81 13.1a5 5 0 1 0 7.07 7.07l1.22-1.22" strokeLinecap="round" />
            </svg>
            <span>Manage connectors</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 text-[14px] font-medium text-[#787b86] hover:text-[#131722] cursor-pointer"
          >
            <span>Need a broker?</span>
          </button>
        </div>

        {/* Broker Connect Confirmation Modal */}
        {selected && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setSelected(null);
            }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 p-4"
          >
            <div className="relative w-[388px] max-w-full rounded-[12px] bg-white p-6 shadow-[0_12px_40px_rgba(19,23,34,0.22)]">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelected(null)}
                className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full text-[#131722] hover:bg-[#f0f3fa] cursor-pointer"
              >
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 4l10 10M14 4L4 14" strokeLinecap="round" />
                </svg>
              </button>

              <div className="flex items-center gap-3.5">
                <img
                  src={selected.logo}
                  alt={selected.name}
                  className="h-12 w-12 shrink-0 rounded-[10px] object-contain"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[17px] font-semibold text-[#131722]">{selected.name}</span>
                    {selected.id === 'dhan' && status.dhanConnected && (
                      <span className="rounded bg-[#089981] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-white">
                        Connected
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[13px]">
                    <span className="font-semibold text-[#131722]">★ {selected.rating}</span>
                    <Link
                      href="/projects/trading/admin/connectors"
                      onClick={() => { setSelected(null); onClose(); }}
                      className="text-[#2962ff] hover:underline"
                    >
                      Learn More ›
                    </Link>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDontRemember((v) => !v)}
                className="mt-5 flex items-center gap-2.5 text-[13.5px] text-[#131722] cursor-pointer"
              >
                <span
                  className={`flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border ${
                    dontRemember ? 'border-[#1f1f1f] bg-[#1f1f1f] text-white' : 'border-[#b2b5be] bg-white'
                  }`}
                >
                  {dontRemember && (
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2.3 6.3 5 8.8 9.7 3.2" />
                    </svg>
                  )}
                </span>
                <span>Don&apos;t remember me</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!dontRemember) {
                    try {
                      localStorage.setItem('tv_active_broker_v1', selected.id);
                      window.dispatchEvent(new CustomEvent('tv-broker-updated', { detail: { id: selected.id, name: selected.name } }));
                    } catch {}
                  }
                  const { id, name } = selected;
                  setSelected(null);
                  onConnectBroker(id, name);
                  onClose();
                }}
                className="mt-4 flex h-[40px] w-full items-center justify-center rounded-[8px] bg-[#1f1f1f] text-[14px] font-medium text-white hover:bg-[#000000] transition-colors cursor-pointer"
              >
                Connect
              </button>

              <p className="mt-3 text-[12px] leading-[17px] text-[#787b86]">
                By clicking &ldquo;Connect&rdquo; I confirm that I&apos;ve read the{' '}
                <span className="text-[#2962ff]">warning</span> and{' '}
                <span className="text-[#2962ff]">terms of use</span> and accept all risks.
              </p>

              <div className="mt-5 border-t border-[#f0f0f0] pt-3.5 text-center text-[12.5px] text-[#787b86]">
                Cannot connect to broker?{' '}
                <Link
                  href="/projects/trading/admin/connectors"
                  onClick={() => { setSelected(null); onClose(); }}
                  className="text-[#2962ff] hover:underline"
                >
                  Let us know.
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
