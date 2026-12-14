import { NextResponse } from 'next/server';

export interface CalendarApiEntry {
  id: string;
  dateGroup: string;
  time: string;
  timestampMs: number;
  event: string;
  importance: 'High' | 'Medium' | 'Low';
  coverage: 'india' | 'global';
  country: string;
  previous: string;
  actual: string;
  forecast: string;
  actualTone: 'positive' | 'negative' | 'neutral';
  unit: string;
  upcoming: boolean;
  comment?: string;
  source?: string;
  sourceUrl?: string;
}

interface TvCalendarRawItem {
  id?: string | number;
  title?: string;
  country?: string;
  comment?: string;
  source?: string;
  source_url?: string;
  actual?: number | string | null;
  previous?: number | string | null;
  forecast?: number | string | null;
  unit?: string | null;
  importance?: number;
  date?: string;
}

function decodeHtml(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDateGroupIst(d: Date): string {
  const weekday = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const day = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit' });
  const month = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', month: 'short' });
  const year = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric' });
  return `${weekday}, ${day} ${month} ${year}`;
}

function formatTime12hIst(d: Date): string {
  return d
    .toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .toLowerCase();
}

function parseDateGroupToMs(dateGroup: string): number {
  const cleaned = dateGroup.replace(/^[A-Za-z]+,\s*/, '').trim();
  const parsed = Date.parse(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeEventKey(dateGroup: string, title: string): string {
  const normTitle = title
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${dateGroup.toLowerCase()}::${normTitle}`;
}

async function fetchTradingViewCalendar(
  fromIso: string,
  toIso: string,
  countries?: string,
): Promise<CalendarApiEntry[]> {
  try {
    const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(
      fromIso,
    )}&to=${encodeURIComponent(toIso)}${countries ? `&countries=${encodeURIComponent(countries)}` : ''}`;

    const res = await fetch(url, {
      headers: {
        Origin: 'https://in.tradingview.com',
        Referer: 'https://in.tradingview.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
      next: { revalidate: 300 },
    });

    if (!res.ok) return [];
    const payload = (await res.json()) as { result?: TvCalendarRawItem[] };
    const rawItems = Array.isArray(payload?.result) ? payload.result : [];
    const now = Date.now();
    const entries: CalendarApiEntry[] = [];

    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      const title = String(item.title || '').trim();
      const dateStr = String(item.date || '').trim();
      const ts = Date.parse(dateStr);
      if (!title || Number.isNaN(ts)) continue;

      const d = new Date(ts);
      const impNum = typeof item.importance === 'number' ? item.importance : 0;
      const importance: 'High' | 'Medium' | 'Low' =
        impNum >= 1 ? 'High' : impNum <= -1 ? 'Low' : 'Medium';

      const country = String(item.country || '').toUpperCase();
      const coverage: 'india' | 'global' = country === 'IN' ? 'india' : 'global';

      const hasActual = item.actual !== null && item.actual !== undefined && String(item.actual) !== '';
      const hasPrev = item.previous !== null && item.previous !== undefined && String(item.previous) !== '';
      const hasForecast =
        item.forecast !== null && item.forecast !== undefined && String(item.forecast) !== '';

      const actual = hasActual ? String(item.actual) : '-';
      const previous = hasPrev ? String(item.previous) : '-';
      const forecast = hasForecast ? String(item.forecast) : '-';

      let actualTone: 'positive' | 'negative' | 'neutral' = 'neutral';
      if (hasActual && (hasForecast || hasPrev)) {
        const actNum = Number(item.actual);
        const refNum = Number(hasForecast ? item.forecast : item.previous);
        if (Number.isFinite(actNum) && Number.isFinite(refNum)) {
          actualTone = actNum > refNum ? 'positive' : actNum < refNum ? 'negative' : 'neutral';
        }
      }

      entries.push({
        id: `tv-cal-${item.id ?? i}`,
        dateGroup: formatDateGroupIst(d),
        time: formatTime12hIst(d),
        timestampMs: ts,
        event: title,
        importance,
        coverage,
        country,
        previous,
        actual,
        forecast,
        actualTone,
        unit: String(item.unit || ''),
        upcoming: !hasActual || ts > now,
        comment: item.comment ? String(item.comment).trim() : '',
        source: item.source ? String(item.source).trim() : 'TradingView',
        sourceUrl: item.source_url ? String(item.source_url).trim() : '',
      });
    }

    return entries;
  } catch {
    return [];
  }
}

async function fetchZerodhaCalendar(): Promise<CalendarApiEntry[]> {
  try {
    const res = await fetch('https://zerodha.com/markets/calendar/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const entries: CalendarApiEntry[] = [];
    const rowRegex =
      /<tr\s+class="entry"\s+data-tag="([^"]*)"\s+data-country="([^"]*)"\s+data-date="([^"]*)">([\s\S]*?)<\/tr>/gi;

    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = rowRegex.exec(html)) !== null) {
      const [, tag, country, rawDateGroup, inner] = match;
      const eventMatch = inner.match(/<td\s+class="event-name"[^>]*>([\s\S]*?)<\/td>/i);
      const impMatch = inner.match(/<span\s+class="importance\s+([hml])"[^>]*>([\s\S]*?)<\/span>/i);
      const prevMatch = inner.match(/<td\s+class="prev"[^>]*>([\s\S]*?)<\/td>/i);
      const actualMatch = inner.match(/<td\s+class="actual([^"]*)"[^>]*>([\s\S]*?)<\/td>/i);
      const unitMatch = inner.match(/<td\s+class="unit"[^>]*>([\s\S]*?)<\/td>/i);
      if (!eventMatch) continue;

      const eventRaw = eventMatch[1].replace(/<[^>]+>/g, ' ');
      const event = decodeHtml(eventRaw).replace(/\s*\bRemind\s+me\b\s*/gi, '').trim();
      if (!event) continue;

      const dateGroup = decodeHtml(rawDateGroup);
      const impCode = (impMatch?.[1] || 'm').toLowerCase();
      const importance: 'High' | 'Medium' | 'Low' =
        impCode === 'h' ? 'High' : impCode === 'l' ? 'Low' : 'Medium';

      const coverage: 'india' | 'global' = tag.toLowerCase().startsWith('india') ? 'india' : 'global';
      const previous = decodeHtml(prevMatch?.[1] || '-') || '-';
      const actual = decodeHtml(actualMatch?.[2] || '-') || '-';
      const actualClass = (actualMatch?.[1] || '').toLowerCase();
      const actualTone: 'positive' | 'negative' | 'neutral' = actualClass.includes('actual-up')
        ? 'positive'
        : actualClass.includes('actual-down')
          ? 'negative'
          : 'neutral';
      const unit = decodeHtml(unitMatch?.[1] || '') || '';
      const upcoming = actual === '-' || actual === '';
      const ts = parseDateGroupToMs(dateGroup);

      entries.push({
        id: `zc-${idx++}`,
        dateGroup,
        time: 'NA',
        timestampMs: ts,
        event,
        importance,
        coverage,
        country: country.toUpperCase(),
        previous,
        actual,
        forecast: '-',
        actualTone,
        unit,
        upcoming,
        comment: '',
        source: 'Zerodha Markets',
        sourceUrl: 'https://zerodha.com/markets/calendar/',
      });
    }

    return entries;
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const now = Date.now();
    const fromIso = new Date(now - 30 * 86400_000).toISOString();
    const toIso = new Date(now + 30 * 86400_000).toISOString();

    const [tvIndia, tvGlobal, zerodhaEntries] = await Promise.all([
      fetchTradingViewCalendar(fromIso, toIso, 'IN'),
      fetchTradingViewCalendar(fromIso, toIso),
      fetchZerodhaCalendar(),
    ]);

    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const merged: CalendarApiEntry[] = [];

    const pushEntry = (entry: CalendarApiEntry) => {
      const key = normalizeEventKey(entry.dateGroup, entry.event);
      if (seenIds.has(entry.id) || seenKeys.has(key)) return;
      seenIds.add(entry.id);
      seenKeys.add(key);
      merged.push(entry);
    };

    // TradingView first (carries exact timestamp, forecast, comment, official sourceUrl)
    for (const e of tvIndia) pushEntry(e);
    for (const e of tvGlobal) pushEntry(e);
    // Zerodha next (adds all India-specific high-frequency indicators & extra dates)
    for (const e of zerodhaEntries) pushEntry(e);

    merged.sort((a, b) => a.timestampMs - b.timestampMs);

    return NextResponse.json({
      source: 'economic-calendar.tradingview.com + zerodha.com/markets/calendar',
      count: merged.length,
      entries: merged,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch calendar', entries: [] },
      { status: 500 },
    );
  }
}
