import { NextRequest, NextResponse } from 'next/server';
import { isAllowedDashboardEmail } from '@/lib/auth/allowed-emails';
import { GOOGLE_SESSION_COOKIE, verifyGoogleSession } from '@/lib/auth/session-signing';

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(GOOGLE_SESSION_COOKIE)?.value;
  if (!raw) {
    return NextResponse.json({ user: null });
  }

  const parsed = await verifyGoogleSession(raw);
  if (!parsed || !isAllowedDashboardEmail(parsed.email)) {
    return NextResponse.json({ user: null });
  }

  return NextResponse.json({
    user: {
      id: parsed.id || parsed.email,
      email: parsed.email,
      name: parsed.name || parsed.email.split('@')[0],
      picture: parsed.picture || null,
    },
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(GOOGLE_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
