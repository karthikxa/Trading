import { NextRequest, NextResponse } from 'next/server';
import { DHAN_CONN_ID_COOKIE, resolveDhanCallerScope } from '@/lib/auth/caller';
import {
  clearSession,
  getDhanEnvCapabilities,
  getSession,
  isExplicitlyDisconnected,
} from '@/lib/dhan/session';
import { getDhanConnectionRecord, saveDhanDashboardSnapshot } from '@/lib/dhan/db';
import {
  getCachedSession,
  getLastAutoLoginError,
  resetAutoLoginCooldown,
  setCachedSession,
} from '@/lib/dhan/autologin';

export async function GET(req: NextRequest) {
  const includeSnapshot = req.nextUrl.searchParams.get('includeSnapshot') === '1';
  const scope = await resolveDhanCallerScope(req);
  const [cookieSession, disconnected, dbRecord] = await Promise.all([
    getSession(scope),
    isExplicitlyDisconnected(req),
    includeSnapshot ? getDhanConnectionRecord(scope) : Promise.resolve(null),
  ]);
  const session = disconnected ? null : cookieSession ?? getCachedSession(scope.scopeKey);
  const caps = getDhanEnvCapabilities();

  const snapshot =
    includeSnapshot && dbRecord
      ? {
          funds: dbRecord.snapshot_funds,
          positions: dbRecord.snapshot_positions,
          summary: dbRecord.snapshot_summary,
          lastSyncedAt: dbRecord.last_synced_at,
          lastClientId: dbRecord.client_id,
        }
      : undefined;

  if (!session) {
    return NextResponse.json(
      {
        connected: false,
        disconnected,
        ...caps,
        lastAutoLoginError: getLastAutoLoginError(scope.scopeKey),
        ...(snapshot ? { snapshot } : {}),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      connected: true,
      clientId: session.clientId,
      name: session.name || null,
      expiryTime: session.expiryTime || null,
      authMethod: session.authMethod || 'totp',
      connectedAt: session.connectedAt || null,
      disconnected: false,
      ...caps,
      ...(snapshot ? { snapshot } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const scope = await resolveDhanCallerScope(req, { mintIfMissing: true });
    const body = (await req.json()) as {
      funds?: unknown;
      positions?: unknown[];
      summary?: Record<string, unknown>;
      tradingGoal?: { targetAmount: number; targetDate: string };
      startingCapital?: number;
    };
    await saveDhanDashboardSnapshot(scope, {
      funds: body.funds,
      positions: body.positions,
      summary: body.summary,
      tradingGoal: body.tradingGoal,
      startingCapital: body.startingCapital,
    });
    const res = NextResponse.json({ ok: true });
    if (scope.mintConnId) {
      res.cookies.set(DHAN_CONN_ID_COOKIE, scope.mintConnId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const scope = await resolveDhanCallerScope(req);
  // Reconcile all executions before deliberately clearing the caller's Dhan session.
  // This protects the journal when the user disconnects near session expiry.
  const session = (await getSession(scope)) ?? getCachedSession(scope.scopeKey);
  if (session) {
    const { runDhanJournalBackfillNow } = await import('@/lib/dhan/journal-backfill');
    await runDhanJournalBackfillNow(session);
  }
  await clearSession(true, scope);
  setCachedSession(null, scope.scopeKey);
  resetAutoLoginCooldown(scope.scopeKey);
  return NextResponse.json({ ok: true, connected: false });
}
