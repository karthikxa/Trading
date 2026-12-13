import { NextRequest, NextResponse } from 'next/server';
import { ALLOWED_DASHBOARD_EMAILS } from '@/lib/auth/allowed-emails';
import { resolveAuthenticatedCaller } from '@/lib/auth/caller';
import {
  readGmailToken,
  renderKortixEmailHtml,
  sendGmailMessage,
} from '@/lib/email/kortix-gmail';

export async function GET(req: NextRequest) {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    return NextResponse.json({ connected: false, email: null }, { status: 401 });
  }
  const token = readGmailToken(caller.userId);
  return NextResponse.json({
    connected: Boolean(token?.refresh_token || token?.access_token),
    email: token?.email || null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      return NextResponse.json(
        { ok: false, error: 'Authentication required' },
        { status: 401 },
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      type?: 'test' | 'news' | 'price' | 'invite';
      to?: string;
      broadcast?: boolean;
      event?: string;
      importance?: string;
      previous?: string;
      actual?: string;
      unit?: string;
      releaseDate?: string;
      symbol?: string;
      price?: number | string;
      targetPrice?: number | string;
      condition?: 'above' | 'below';
    };

    const recipients = body.to
      ? [body.to.trim()]
      : body.broadcast
        ? [...ALLOWED_DASHBOARD_EMAILS]
        : [caller.email.trim()];
    const to = recipients[0];
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      req.nextUrl.origin ||
      'http://localhost:3000';

    let subject = 'Kortix Trading Desk — Test Alert';
    let html = '';

    if (body.type === 'news') {
      const eventName = body.event || 'RBI Policy Rate';
      subject = `News Alert: ${eventName} (${body.importance || 'High'})`;
      html = renderKortixEmailHtml({
        title: `Economic News Alert: ${eventName}`,
        lead: `Scheduled macroeconomic release alert from your Kortix News Calendar.`,
        rows: [
          { label: 'Event', value: eventName },
          {
            label: 'Importance',
            value: body.importance || 'Medium',
            tone:
              body.importance === 'High'
                ? 'negative'
                : body.importance === 'Medium'
                  ? 'warning'
                  : 'positive',
          },
          { label: 'Previous', value: `${body.previous ?? '-'}${body.unit ? ` ${body.unit}` : ''}` },
          { label: 'Actual', value: `${body.actual ?? '-'}${body.actual && body.actual !== '-' && body.unit ? ` ${body.unit}` : ''}` },
          { label: 'Release Date', value: body.releaseDate || 'Upcoming' },
        ],
        ctaLabel: 'Open News Calendar',
        ctaUrl: `${baseUrl}/projects/trading?tab=news`,
        note: 'You received this alert because you enabled the bell notification on this event.',
      });
    } else if (body.type === 'price') {
      const symbol = (body.symbol || 'NIFTY').toUpperCase();
      const cond = body.condition === 'below' ? 'dropped below' : 'crossed above';
      subject = `Price Alert: ${symbol} ${cond} ₹${body.targetPrice ?? body.price ?? '--'}`;
      html = renderKortixEmailHtml({
        title: `${symbol} Price Alert Triggered`,
        lead: `${symbol} has ${cond} your target threshold of ₹${body.targetPrice ?? '--'}.`,
        rows: [
          { label: 'Symbol', value: symbol },
          { label: 'Current Price', value: `₹${body.price ?? '--'}`, tone: body.condition === 'below' ? 'negative' : 'positive' },
          { label: 'Target Level', value: `₹${body.targetPrice ?? '--'}` },
        ],
        ctaLabel: `Open ${symbol} Chart`,
        ctaUrl: `${baseUrl}/projects/trading?tab=chart&symbol=${encodeURIComponent(symbol)}`,
        note: 'Automated stock price alert from your Kortix Trading Desk.',
      });
    } else if (body.type === 'invite') {
      subject = 'You are invited to Kortix Trading Desk';
      html = renderKortixEmailHtml({
        title: 'Workspace Invitation',
        lead: 'You have been invited to access the Kortix Trading Desk workspace.',
        rows: [
          { label: 'Account', value: to },
          { label: 'Sender', value: 'zedaiofficials@gmail.com' },
          { label: 'Access', value: 'Authorized', tone: 'positive' },
        ],
        ctaLabel: 'Sign In to Workspace',
        ctaUrl: `${baseUrl}/auth`,
        note: 'Sent from your company service mailbox (zedaiofficials@gmail.com).',
      });
    } else {
      subject = 'Kortix Trading Desk — Gmail Alert Test';
      html = renderKortixEmailHtml({
        title: 'Gmail Alerts Connected',
        lead: 'Your Kortix Trading Desk is configured to send Economic News and Stock Price alerts directly to your Gmail.',
        rows: [
          { label: 'Recipient', value: to },
          { label: 'News Alerts', value: 'Enabled', tone: 'positive' },
          { label: 'Stock Price Alerts', value: 'Enabled', tone: 'positive' },
        ],
        detail:
          'Whenever you toggle a bell alert in the News Calendar or a stock crosses your target price, you will receive an email formatted in this Kortix shell.',
        ctaLabel: 'Open Trading Desk',
        ctaUrl: `${baseUrl}/projects/trading?tab=overview`,
        note: 'Sent via your configured Google OAuth credentials.',
      });
    }

    const results = await Promise.all(
      recipients.map((recipient) =>
        sendGmailMessage({ to: recipient, subject, html, userKey: caller.userId }),
      ),
    );
    const failed = results.find((r) => !r.ok);
    if (failed) {
      return NextResponse.json(failed, { status: failed.needsAuth ? 401 : 500 });
    }
    return NextResponse.json({
      ok: true,
      id: results[0]?.id,
      from: 'zedaiofficials@gmail.com',
      to: recipients,
      subject,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to send email' },
      { status: 500 },
    );
  }
}
