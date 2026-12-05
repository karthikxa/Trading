import { NextRequest, NextResponse } from 'next/server';
import { isAllowedDashboardEmail } from '@/lib/auth/allowed-emails';

export async function GET(req: NextRequest) {
  const raw = req.cookies.get('zed_google_session')?.value;
  if (!raw) {
    return NextResponse.json({ user: null });
  }

  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf-8')) as {
      id?: string;
      email?: string;
      name?: string;
      picture?: string;
      exp?: number;
    };

    if (!parsed?.email || !isAllowedDashboardEmail(parsed.email)) {
      return NextResponse.json({ user: null });
    }
    if (parsed.exp && parsed.exp <= Date.now()) {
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
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set('zed_google_session', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
