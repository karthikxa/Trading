import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthenticatedCaller } from '@/lib/auth/caller';
import { saveGmailToken } from '@/lib/email/kortix-gmail';

export async function GET(req: NextRequest) {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const code = req.nextUrl.searchParams.get('code');
  const error = req.nextUrl.searchParams.get('error');
  const origin = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '');

  if (error || !code) {
    return NextResponse.redirect(
      `${origin}/projects/trading?tab=news&gmail_error=${encodeURIComponent(error || 'missing_code')}`,
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `${origin}/api/gmail/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'Google OAuth credentials missing' }, { status: 500 });
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    return NextResponse.json({ error: `Token exchange failed: ${errText}` }, { status: 500 });
  }

  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  let email = process.env.GMAIL_FROM_EMAIL || 'zedaiofficials@gmail.com';
  if (tokens.access_token) {
    try {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (userRes.ok) {
        const info = (await userRes.json()) as { email?: string };
        if (info.email) email = info.email;
      }
    } catch {}
  }

  saveGmailToken(
    {
      email,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: Date.now() + (tokens.expires_in || 3600) * 1000,
    },
    caller.userId,
  );

  return NextResponse.redirect(`${origin}/projects/trading?tab=news&gmail_connected=1`);
}
