import { NextResponse } from 'next/server';

export interface ZerodhaCalendarEntry {
  id: string;
  dateGroup: string;
  time: string;
  event: string;
  importance: 'High' | 'Medium' | 'Low';
  coverage: 'india' | 'global';
  country: string;
  previous: string;
  actual: string;
  actualTone: 'positive' | 'negative' | 'neutral';
  unit: string;
  upcoming: boolean;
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

function parseZerodhaCalendarHtml(html: string): ZerodhaCalendarEntry[] {
  const entries: ZerodhaCalendarEntry[] = [];
  const rowRegex =
    /<tr\s+class="entry"\s+data-tag="([^"]*)"\s+data-country="([^"]*)"\s+data-date="([^"]*)">([\s\S]*?)<\/tr>/gi;

  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = rowRegex.exec(html)) !== null) {
    const [, tag, country, dateGroup, inner] = match;
    const eventMatch = inner.match(/<td\s+class="event-name"[^>]*>([\s\S]*?)<\/td>/i);
    const impMatch = inner.match(/<span\s+class="importance\s+([hml])"[^>]*>([\s\S]*?)<\/span>/i);
    const prevMatch = inner.match(/<td\s+class="prev"[^>]*>([\s\S]*?)<\/td>/i);
    const actualMatch = inner.match(/<td\s+class="actual([^"]*)"[^>]*>([\s\S]*?)<\/td>/i);
    const unitMatch = inner.match(/<td\s+class="unit"[^>]*>([\s\S]*?)<\/td>/i);

    if (!eventMatch) continue;

    // Strip any nested icon/button tags and "Remind me" text inside event-name
    const eventRaw = eventMatch[1].replace(/<[^>]+>/g, ' ');
    const event = decodeHtml(eventRaw).replace(/\s*\bRemind\s+me\b\s*/gi, '').trim();
    if (!event) continue;
    const timeMatch = inner.match(/<td\s+class="time"[^>]*>([\s\S]*?)<\/td>/i);
    const time = decodeHtml(timeMatch?.[1] || '') || 'NA';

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

    entries.push({
      id: `zc-${idx++}`,
      dateGroup: decodeHtml(dateGroup),
      time,
      event,
      importance,
      coverage,
      country: country.toUpperCase(),
      previous,
      actual,
      actualTone,
      unit,
      upcoming,
    });
  }

  return entries;
}

export async function GET() {
  try {
    const res = await fetch('https://zerodha.com/markets/calendar/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      next: { revalidate: 600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${res.status}`, entries: [] },
        { status: 502 },
      );
    }

    const html = await res.text();
    const entries = parseZerodhaCalendarHtml(html);

    return NextResponse.json({
      source: 'zerodha.com/markets/calendar',
      count: entries.length,
      entries,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch calendar', entries: [] },
      { status: 500 },
    );
  }
}
