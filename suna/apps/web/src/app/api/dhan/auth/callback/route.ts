import { NextRequest, NextResponse } from 'next/server';
import { DHAN_CONN_ID_COOKIE, resolveDhanCallerScope } from '@/lib/auth/caller';
import { CONSENT_COOKIE, saveSession } from '@/lib/dhan/session';
import { resetAutoLoginCooldown, setCachedSession } from '@/lib/dhan/autologin';

const RETURN_TO_COOKIE = 'dhan_return_to';

function getPublicOrigin(req: NextRequest): string {
  const fwdHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = fwdHost || req.headers.get('host') || 'localhost:3000';
  const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const proto = isLocal ? 'http' : (fwdProto || 'https');
  return `${proto}://${host}`;
}

function getSafeReturnTo(raw?: string): string {
  const fallback = '/projects/trading/admin/connectors';
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return fallback;
  }
  return raw;
}

function withQueryParam(path: string, key: string, value: string): string {
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);
  const tokenId = req.nextUrl.searchParams.get('tokenId')?.trim();
  const rawReturnTo = req.cookies.get(RETURN_TO_COOKIE)?.value;
  const isPopup = rawReturnTo === '__popup_close__';
  const returnTo = getSafeReturnTo(isPopup ? undefined : rawReturnTo);

  const errorRedirect = (reason: string) => {
    if (isPopup) {
      const htmlRes = new NextResponse(
        `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090b;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><p style="font-size:15px;font-weight:600;color:#f87171">DhanHQ Connection Failed</p><p style="font-size:12px;color:#a1a1aa">${reason}</p></div><script>try{var bc=new BroadcastChannel('dhan-auth-channel');bc.postMessage({type:'dhan-error',reason:${JSON.stringify(reason)}});bc.close();}catch{}try{window.opener&&window.opener.postMessage({type:'dhan-error',reason:${JSON.stringify(reason)}},'*');}catch{}setTimeout(function(){window.close();},300);</script></body></html>`,
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
      htmlRes.cookies.delete({ name: CONSENT_COOKIE, path: '/api/dhan/auth' });
      htmlRes.cookies.delete({ name: RETURN_TO_COOKIE, path: '/api/dhan/auth' });
      return htmlRes;
    }
    const res = NextResponse.redirect(`${origin}${withQueryParam(returnTo, 'dhan', reason)}`);
    res.cookies.delete({ name: CONSENT_COOKIE, path: '/api/dhan/auth' });
    res.cookies.delete({ name: RETURN_TO_COOKIE, path: '/api/dhan/auth' });
    return res;
  };

  if (!tokenId) {
    return errorRedirect('error');
  }

  const appId = process.env.DHAN_APP_ID?.trim() || '';
  const appSecret = process.env.DHAN_APP_SECRET?.trim() || '';
  if (!appId || !appSecret) {
    return errorRedirect('missing_app_config');
  }

  const consumeUrl = `https://auth.dhan.co/app/consumeApp-consent?tokenId=${encodeURIComponent(tokenId)}`;
  const headers = {
    app_id: appId,
    app_secret: appSecret,
    Accept: 'application/json',
  };

  try {
    let res = await fetch(consumeUrl, { method: 'GET', headers, cache: 'no-store' });
    if (res.status === 405) {
      res = await fetch(consumeUrl, { method: 'POST', headers, cache: 'no-store' });
    }

    const rawText = await res.text().catch(() => '');
    let data: any = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!res.ok || !data?.accessToken) {
      console.error('[Dhan Callback] consumeApp-consent failed:', res.status, rawText.slice(0, 300));
      return errorRedirect('error');
    }

    const scope = await resolveDhanCallerScope(req, { mintIfMissing: true });
    const session = {
      clientId: String(data.dhanClientId),
      accessToken: String(data.accessToken),
      expiryTime: data.expiryTime ? String(data.expiryTime) : undefined,
      name: data.dhanClientName ? String(data.dhanClientName) : undefined,
      authMethod: 'consent' as const,
    };

    const saved = await saveSession(session, scope);
    setCachedSession(saved, scope.scopeKey);
    resetAutoLoginCooldown(scope.scopeKey);
    // Start the journal backfill after the in-memory session is available so the
    // first historical/chart pass runs immediately after the connector callback.
    const { startDhanJournalBackfill } = await import('@/lib/dhan/journal-backfill');
    startDhanJournalBackfill(saved);
    const { startDhanServerFeed } = await import('@/lib/dhan/server-market-feed');
    startDhanServerFeed(saved);
    const { startDhanServerOrderFeed } = await import('@/lib/dhan/server-order-feed');
    startDhanServerOrderFeed(saved);

    if (isPopup) {
      const payload = JSON.stringify({
        type: 'dhan-connected',
        clientId: saved.clientId,
        name: saved.name || null,
      });
      const htmlRes = new NextResponse(
        `<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#09090b;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><p style="font-size:15px;font-weight:600;color:#00B386">DhanHQ Connected!</p><p style="font-size:12px;color:#a1a1aa">Syncing live account...</p></div><script>try{var bc=new BroadcastChannel('dhan-auth-channel');bc.postMessage(${payload});bc.close();}catch{}try{window.opener&&window.opener.postMessage(${payload},'*');}catch{}window.close();</script></body></html>`,
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
      htmlRes.cookies.delete({ name: CONSENT_COOKIE, path: '/api/dhan/auth' });
      htmlRes.cookies.delete({ name: RETURN_TO_COOKIE, path: '/api/dhan/auth' });
      if (scope.mintConnId) {
        htmlRes.cookies.set(DHAN_CONN_ID_COOKIE, scope.mintConnId, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          secure: process.env.NODE_ENV === 'production',
          maxAge: 60 * 60 * 24 * 30,
        });
      }
      return htmlRes;
    }

    const okRedirect = NextResponse.redirect(`${origin}${withQueryParam(returnTo, 'dhan', 'connected')}`);
    okRedirect.cookies.delete({ name: CONSENT_COOKIE, path: '/api/dhan/auth' });
    okRedirect.cookies.delete({ name: RETURN_TO_COOKIE, path: '/api/dhan/auth' });
    if (scope.mintConnId) {
      okRedirect.cookies.set(DHAN_CONN_ID_COOKIE, scope.mintConnId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return okRedirect;
  } catch (err) {
    console.error('[Dhan Callback] Exception:', err);
    return errorRedirect('error');
  }
}
