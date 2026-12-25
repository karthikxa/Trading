'use client';

import React, { useEffect, useRef, useState, useId, useMemo, useCallback } from 'react';
import { MessageSquare, Send, Sparkles, Trash2, X } from 'lucide-react';
import { Badge } from '@kortix-components/badge';
import { Button } from '@kortix-components/button';
import { Input } from '@kortix-components/input';
import { Separator } from '@kortix-components/separator';
import { cn } from '@kortix/ui';
import { resolveTradingViewSymbol } from './symbol-resolver';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface TvLiveChartProps {
  symbol: string;
  height?: number | string;
  className?: string;
  theme?: 'light' | 'dark';
  details?: boolean;
  watchlist?: string[];
  onExpand?: () => void;
  onSymbolChange?: (symbol: string) => void;
}

interface DhanLiveTick {
  symbol: string;
  cleanSymbol: string;
  price: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  action?: string;
  message?: string;
  timestamp: number;
}

function toTvEmbedSymbol(fullSymbol: string): string {
  const upper = fullSymbol.trim().toUpperCase();
  if (!upper || upper === 'XAUUSD' || upper === 'GOLD') return 'OANDA:XAUUSD';
  if (upper === 'XAUTUSD') return 'CRYPTO:XAUTUSD';
  if (upper === 'NSE:NIFTY' || upper === 'NSE:NIFTY50' || upper === 'NSE:BANKNIFTY') {
    return 'BSE:SENSEX';
  }
  if (upper.startsWith('NSE:')) {
    return `BSE:${upper.slice(4)}`;
  }
  return upper;
}

export default function TvLiveChart({
  symbol,
  height = 560,
  className = '',
  theme = 'light',
  details = true,
  watchlist = [
    'OANDA:XAUUSD',
    'CRYPTO:XAUTUSD',
    'FX:EURUSD',
    'FX:GBPUSD',
    'FX:USDJPY',
    'BINANCE:BTCUSDT',
    'BINANCE:ETHUSDT',
    'NASDAQ:AAPL',
    'NASDAQ:NVDA',
  ],
  onExpand,
  onSymbolChange,
}: TvLiveChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '_');
  const containerId = `tv_chart_${rawId}`;
  const lastMountedSymbolRef = useRef<string>('');

  const [currentSymbol, setCurrentSymbol] = useState<string>(symbol);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [chartInterval, setChartInterval] = useState<string>('15');
  const [countdownLabel, setCountdownLabel] = useState<string>('');
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  useEffect(() => {
    const intervalSeconds = (tf: string): number => {
      if (tf === '30S') return 30;
      if (tf === '1') return 60;
      if (tf === '5') return 300;
      if (tf === '15') return 900;
      if (tf === '60') return 3600;
      return 900;
    };
    const updateCountdown = () => {
      const step = intervalSeconds(chartInterval);
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = step - (nowSec % step);
      const mins = Math.floor(rem / 60);
      const secs = rem % 60;
      setCountdownLabel(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    updateCountdown();
    const id = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(id);
  }, [chartInterval]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(typeof window !== 'undefined' && window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    const res = resolveTradingViewSymbol(symbol);
    setCurrentSymbol(res.fullSymbol);
  }, [symbol]);

  useEffect(() => {
    const handleSelectedStock = (e: Event) => {
      const custom = e as CustomEvent<{ symbol: string; name?: string; exchange?: string }>;
      if (custom.detail?.symbol) {
        const res = resolveTradingViewSymbol(custom.detail.symbol, custom.detail.name, custom.detail.exchange);
        setCurrentSymbol(res.fullSymbol);
        if (onSymbolChange) {
          onSymbolChange(res.fullSymbol);
        }
      }
    };
    window.addEventListener('selected-stock-symbol', handleSelectedStock);
    return () => window.removeEventListener('selected-stock-symbol', handleSelectedStock);
  }, [onSymbolChange]);

  const resolved = useMemo(() => resolveTradingViewSymbol(currentSymbol), [currentSymbol]);
  const embedSymbol = useMemo(() => toTvEmbedSymbol(resolved.fullSymbol), [resolved.fullSymbol]);

  const sendChartChat = useCallback(
    async (rawText?: string) => {
      const prompt = (rawText ?? chatInput).trim();
      if (!prompt || chatLoading) return;
      if (!rawText) setChatInput('');

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: prompt,
      };
      const nextHistory = [...chatMessages, userMsg];
      setChatMessages(nextHistory);
      setChatLoading(true);

      try {
        const systemPrompt =
          `You are Kortix Chart Agent analyzing ${embedSymbol} on the ${chartInterval === '30S' ? '30s' : chartInterval === '60' ? '1h' : `${chartInterval}m`} chart (Asia/Kolkata IST). ` +
          `Give concise, structured Smart Money Concepts (SMC) analysis: Liquidity Pools (BSL/SSL), Order Blocks (Bullish/Bearish OB), Fair Value Gaps (FVG), Points of Interest (POI), and invalidation levels. ` +
          `Be direct and clearly note when exact live price isn't in context.`;

        const res = await fetch('/api/llm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'zed',
            messages: [
              { role: 'system', content: systemPrompt },
              ...nextHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            ],
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          reply?: string;
          choices?: Array<{ message?: { content?: string } }>;
          error?: string;
        };
        const reply =
          json?.reply ||
          json?.choices?.[0]?.message?.content ||
          json?.error ||
          'No response from Render LLM server.';

        setChatMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', content: reply },
        ]);
      } catch (err) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            content: err instanceof Error ? err.message : 'Failed to reach Render LLM server.',
          },
        ]);
      } finally {
        setChatLoading(false);
      }
    },
    [chatInput, chatLoading, chatMessages, embedSymbol, chartInterval],
  );
  const isIndian =
    resolved.exchange === 'NSE' ||
    resolved.exchange === 'BSE' ||
    ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'SENSEX'].includes(resolved.cleanSymbol);

  // TradingView Advanced Chart widget configuration with full side watchlist and screener
  const widgetConfig = useMemo(() => {
    return {
      autosize: true,
      symbol: embedSymbol,
      interval: 'D',
      timezone: isIndian ? 'Asia/Kolkata' : 'Etc/UTC',
      theme: theme,
      style: '1',
      locale: 'en',
      enable_publishing: false,
      allow_symbol_change: true,
      calendar: true,
      support_host: 'https://www.tradingview.com',
      hide_top_toolbar: false,
      hide_side_toolbar: false,
      withdateranges: true,
      details: isMobile ? false : details,
      hotlist: isMobile ? false : true,
      news: isMobile ? [] : ['headlines'],
      watchlist: isMobile ? [] : watchlist,
      container_id: containerId,
    };
  }, [resolved.fullSymbol, isIndian, theme, details, watchlist, containerId, isMobile]);

  // Mount TradingView <tv-advanced-chart> Web Component
  useEffect(() => {
    if (!containerRef.current || typeof window === 'undefined') return;

    const moduleSrc = 'https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js';
    if (!document.querySelector(`script[src="${moduleSrc}"]`)) {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = moduleSrc;
      document.head.appendChild(script);
    }

    const container = containerRef.current;
    container.innerHTML = '';

    const el = document.createElement('tv-advanced-chart');
    el.setAttribute('symbol', embedSymbol);
    el.setAttribute('interval', chartInterval === '30S' ? '1' : chartInterval);
    el.setAttribute('timezone', 'Asia/Kolkata');
    el.setAttribute('theme', theme);
    el.setAttribute('locale', 'en');
    el.setAttribute('allow-symbol-change', '');
    el.setAttribute('show-drawing-toolbar', '');
    el.setAttribute('show-date-ranges', '');
    if (details && !isMobile) {
      el.setAttribute('show-details', '');
    }
    el.style.display = 'block';
    el.style.width = '100%';
    el.style.height = '100%';

    container.appendChild(el);

    return () => {
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [embedSymbol, chartInterval, theme, details, isMobile]);

  return (
    <div
      className={cn(
        'relative w-full h-full flex flex-col overflow-hidden bg-background select-none',
        className
      )}
      style={{
        height: height === '100%' ? '100%' : height,
        minHeight: typeof height === 'number' ? `${height}px` : height,
      }}
    >
      {/* MAIN CHART + RIGHT KORTIX CHAT PANEL */}
      <div className="relative flex flex-1 w-full h-full min-h-0 overflow-hidden bg-background">
        <div className="relative flex-1 h-full min-w-0 overflow-hidden bg-background">
          <div ref={containerRef} className="tradingview-widget-container w-full h-full" />
          {/* Live Candle Countdown Timer Pill */}
          <div className="pointer-events-auto absolute bottom-2 right-16 z-20 flex items-center gap-1 rounded-lg border border-border/70 bg-card/95 px-2 py-1 text-[11px] font-medium shadow-xs backdrop-blur-xs">
            {(['30S', '1', '5', '15', '60'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setChartInterval(tf)}
                className={cn(
                  'rounded px-1.5 py-0.5 transition-colors cursor-pointer',
                  chartInterval === tf
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {tf === '30S' ? '30s' : tf === '60' ? '1h' : `${tf}m`}
              </button>
            ))}
            <span className="ml-1 font-mono font-semibold tabular-nums text-foreground">
              {countdownLabel}
            </span>
          </div>

          {/* Floating Chart AI Chat Trigger on Right */}
          {!chatOpen && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label="Open Chart AI Agent"
              onClick={() => setChatOpen(true)}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 h-9 gap-1.5 rounded-full border-border/80 bg-card/95 px-3 shadow-md backdrop-blur-xs hover:bg-accent cursor-pointer"
            >
              <MessageSquare className="size-4 text-primary" />
              <span className="text-xs font-medium">Chart AI</span>
            </Button>
          )}
        </div>

        {/* Kortix Chart Agent Slide-over Side Panel */}
        {chatOpen && (
          <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-border/70 bg-card font-sans select-text">
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                <span className="text-xs font-semibold text-foreground">Chart Agent</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                  zed
                </Badge>
              </div>
              <div className="flex items-center gap-1">
                {chatMessages.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Clear chat"
                    onClick={() => setChatMessages([])}
                    className="size-7 cursor-pointer"
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close Chart AI Agent"
                  onClick={() => setChatOpen(false)}
                  className="size-7 cursor-pointer"
                >
                  <X className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>

            {/* Quick SMC Prompts */}
            <div className="flex flex-wrap gap-1.5 border-b border-border/50 px-3 py-2">
              {[
                'Find Liquidity & BSL/SSL',
                'Identify Order Blocks & POI',
                'FVG & Entry Setup',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendChartChat(q)}
                  disabled={chatLoading}
                  className="rounded-full border border-border/70 bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 text-xs">
              {chatMessages.length === 0 ? (
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-[11px] text-muted-foreground space-y-1.5">
                  <div className="font-medium text-foreground">
                    Active: {embedSymbol} ({chartInterval === '30S' ? '30s' : chartInterval === '60' ? '1h' : `${chartInterval}m`})
                  </div>
                  <p>
                    Ask for Liquidity sweeps, Order Blocks, FVG, or POI levels using the Render LLM server.
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'rounded-xl px-3 py-2 leading-relaxed whitespace-pre-wrap',
                      msg.role === 'user'
                        ? 'ml-6 bg-primary text-primary-foreground'
                        : 'mr-2 border border-border/60 bg-muted/40 text-foreground',
                    )}
                  >
                    {msg.content}
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="mr-6 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                  Thinking via Render LLM…
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <Separator />

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChartChat();
              }}
              className="flex items-center gap-2 p-2.5"
            >
              <Input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about OB, Liquidity, POI…"
                aria-label="Ask Chart Agent"
                className="h-8 flex-1 rounded-lg border-border/70 bg-background text-xs shadow-none"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send message"
                disabled={!chatInput.trim() || chatLoading}
                className="size-8 shrink-0 rounded-lg cursor-pointer"
              >
                <Send className="size-3.5" />
              </Button>
            </form>
          </aside>
        )}
      </div>

      {/* Top right quick launcher */}
      {onExpand && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={onExpand}
            className="flex size-7 items-center justify-center rounded-lg bg-card/95 backdrop-blur-xs text-muted-foreground hover:text-foreground hover:bg-muted/90 transition-colors cursor-pointer group shadow-2xs border border-border/70"
            title="See chart in fullscreen"
            aria-label="Expand full screen chart"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 18 18"
              width="15"
              height="15"
              fill="none"
              className="stroke-current text-zinc-700 group-hover:text-zinc-950 transition-colors"
            >
              <path
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.5 3.5H4a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1h9.5a1 1 0 0 0 1-1V9.5M10.5 3.5h4v4M14.5 3.5 8.5 9.5"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

