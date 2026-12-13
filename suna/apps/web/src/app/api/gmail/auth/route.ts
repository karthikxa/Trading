import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthenticatedCaller } from '@/lib/auth/caller';

export async function GET(req: NextRequest) {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json({ error: 'GOOGLE_CLIENT_ID is not configured' }, { status: 500 });
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const redirectUri = `${origin.replace(/\/+$/, '')}/auth/callback`;
  const loginHint = process.env.GMAIL_FROM_EMAIL || 'zedaiofficials@gmail.com';
  const state = Buffer.from(
    JSON.stringify({ gmailConnect: true, callerUserId: caller.userId }),
    'utf-8',
  ).toString('base64url');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email',
    access_type: 'offline',
    prompt: 'select_account consent',
    login_hint: loginHint,
    state,
  });

  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
