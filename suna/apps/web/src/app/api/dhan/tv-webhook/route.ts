import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      webhookUrl?: string;
      payload?: Record<string, unknown>;
    };

    const rawUrl = (body.webhookUrl || process.env.DHAN_TV_WEBHOOK_URL || '').trim();
    if (!rawUrl) {
      return NextResponse.json(
        { ok: false, error: 'Missing Dhan TradingView Webhook URL' },
        { status: 400 },
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Invalid Webhook URL format' },
        { status: 400 },
      );
    }

    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'tv-webhook.dhan.co') {
      return NextResponse.json(
        { ok: false, error: 'Webhook URL must target https://tv-webhook.dhan.co/' },
        { status: 400 },
      );
    }

    const payload = body.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return NextResponse.json(
        { ok: false, error: 'JSON order payload is required' },
        { status: 400 },
      );
    }

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });

    const text = await upstream.text();
    let parsedResp: unknown = text;
    try {
      parsedResp = JSON.parse(text);
    } catch {}

    return NextResponse.json(
      {
        ok: upstream.ok,
        status: upstream.status,
        response: parsedResp,
      },
      { status: upstream.ok ? 200 : upstream.status },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to send Dhan webhook order',
      },
      { status: 500 },
    );
  }
}
