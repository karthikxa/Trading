import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import {
  DHAN_CONN_ID_COOKIE,
  resolveDhanCallerScope,
  type DhanCallerScope,
} from '@/lib/auth/caller';
import { getSessionSecret } from '@/lib/auth/session-signing';
import {
  getDhanConnectionRecord,
  markDhanDisconnected,
  TWENTY_FOUR_HOURS_MS,
  upsertDhanConnection,
} from './db';

export const SESSION_COOKIE = 'dhan_session';
export const DISCONNECTED_COOKIE = 'dhan_disconnected';
export const CONSENT_COOKIE = 'dhan_consent';

export type DhanAuthMethod = 'consent' | 'totp' | 'auto' | 'manual';

export interface DhanSession {
  clientId: string;
  accessToken: string;
  expiryTime?: string;
  name?: string;
  authMethod?: DhanAuthMethod;
  connectedAt?: string;
  userId?: string;
  scopeKey?: string;
  connectionId?: string;
  projectId?: string;
}

function getKey(): Buffer {
  return crypto.createHash('sha256').update(getSessionSecret()).digest();
}

function seal(obj: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

function unseal<T>(token: string): T | null {
  try {
    const buf = Buffer.from(token, 'base64url');
    if (buf.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    const dec = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
    return JSON.parse(dec) as T;
  } catch {
    return null;
  }
}

function isDhanCallerScope(value: unknown): value is DhanCallerScope {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'scopeKey' in value &&
      'connectionId' in value &&
      'projectId' in value,
  );
}

async function readCookieValue(
  name: string,
  req?: NextRequest | Request,
): Promise<string | undefined> {
  if (req && 'cookies' in req && typeof req.cookies?.get === 'function') {
    return req.cookies.get(name)?.value;
  }
  try {
    const store = await cookies();
    return store.get(name)?.value;
  } catch {
    return undefined;
  }
}

/** Parses Dhan expiry timestamps (typically IST without offset or ISO string). */
export function parseExpiryMs(expiryTime?: string): number | null {
  if (!expiryTime || typeof expiryTime !== 'string') return null;
  const trimmed = expiryTime.trim();
  if (!trimmed) return null;

  // Already carries explicit timezone (Z or +HH:MM / -HH:MM)
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = new Date(trimmed).getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  // ISO-like without tz: YYYY-MM-DD HH:mm:ss or YYYY-MM-DDTHH:mm:ss
  const isoCandidate = trimmed.includes('T') ? `${trimmed}+05:30` : `${trimmed.replace(' ', 'T')}+05:30`;
  let ms = new Date(isoCandidate).getTime();
  if (!Number.isNaN(ms)) return ms;

  // Human-readable IST e.g. "May 22, 2025 14:30:00"
  ms = new Date(`${trimmed} GMT+0530`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export async function saveSession(
  session: DhanSession,
  scopeOrReq?: DhanCallerScope | NextRequest | Request,
): Promise<DhanSession> {
  const scope = isDhanCallerScope(scopeOrReq)
    ? scopeOrReq
    : await resolveDhanCallerScope(scopeOrReq, {
        projectId: session.projectId || 'trading',
        mintIfMissing: true,
      });

  const connectedAt = session.connectedAt || new Date().toISOString();
  const connectedMs = new Date(connectedAt).getTime();
  const exact24hIso = new Date((Number.isNaN(connectedMs) ? Date.now() : connectedMs) + TWENTY_FOUR_HOURS_MS).toISOString();

  // Enforce exact 24h auto-disconnect ceiling even if Dhan token reports a longer expiry
  const tokenExpMs = parseExpiryMs(session.expiryTime);
  const twentyFourHourExpMs = new Date(exact24hIso).getTime();
  const effectiveExpMs =
    tokenExpMs !== null ? Math.min(tokenExpMs, twentyFourHourExpMs) : twentyFourHourExpMs;

  const payload: DhanSession = {
    ...session,
    connectedAt,
    expiryTime: new Date(effectiveExpMs).toISOString(),
    projectId: scope.projectId,
    userId: scope.userId,
    scopeKey: scope.scopeKey,
    connectionId: scope.connectionId,
  };

  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, seal(payload), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24,
    });

    if (scope.mintConnId) {
      cookieStore.set(DHAN_CONN_ID_COOKIE, scope.mintConnId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    // Explicit login clears any previous disconnect marker
    cookieStore.delete({ name: DISCONNECTED_COOKIE, path: '/' });
  } catch {
    // Non-cookie request context (e.g. background task)
  }

  await upsertDhanConnection({
    projectId: scope.projectId,
    userId: scope.userId,
    connectionId: scope.connectionId,
    clientId: payload.clientId,
    name: payload.name,
    authMethod: payload.authMethod || 'totp',
    connectedAt: payload.connectedAt,
    expiresAt: payload.expiryTime,
  });

  // Start unattended historical journal backfill as soon as the connector is connected.
  void import('./journal-backfill').then(({ startDhanJournalBackfill }) => startDhanJournalBackfill(payload)).catch(() => {});

  return payload;
}

export async function getSession(
  scopeOrReq?: DhanCallerScope | NextRequest | Request,
): Promise<DhanSession | null> {
  const req = isDhanCallerScope(scopeOrReq) ? undefined : scopeOrReq;
  const scope = isDhanCallerScope(scopeOrReq)
    ? scopeOrReq
    : await resolveDhanCallerScope(req);

  const disconnectedFlag = await readCookieValue(DISCONNECTED_COOKIE, req);
  if (disconnectedFlag === '1') {
    return null;
  }

  const raw = await readCookieValue(SESSION_COOKIE, req);
  if (!raw) return null;

  const session = unseal<DhanSession>(raw);
  if (!session || !session.accessToken || !session.clientId) return null;

  // Enforce strict per-caller isolation: never accept another user's cookie
  if (scope.userId && session.userId && session.userId !== scope.userId) {
    return null;
  }

  const now = Date.now();

  // Enforce exact 24h auto-disconnect from connectedAt
  if (session.connectedAt) {
    const connMs = new Date(session.connectedAt).getTime();
    if (!Number.isNaN(connMs) && now >= connMs + TWENTY_FOUR_HOURS_MS) {
      await markDhanDisconnected(scope, 'expired');
      return null;
    }
  }

  const expMs = parseExpiryMs(session.expiryTime);
  if (expMs !== null && now >= expMs) {
    await markDhanDisconnected(scope, 'expired');
    return null;
  }

  // Verify against Supabase DB state (handles remote disconnect / 24h expiry)
  const dbRecord = await getDhanConnectionRecord(scope);
  if (dbRecord && dbRecord.status !== 'active') {
    return null;
  }

  return session;
}

export async function clearSession(
  markDisconnected = false,
  scopeOrReq?: DhanCallerScope | NextRequest | Request,
): Promise<void> {
  const req = isDhanCallerScope(scopeOrReq) ? undefined : scopeOrReq;
  const scope = isDhanCallerScope(scopeOrReq)
    ? scopeOrReq
    : await resolveDhanCallerScope(req);

  try {
    const cookieStore = await cookies();
    cookieStore.delete({ name: SESSION_COOKIE, path: '/' });
    if (markDisconnected) {
      cookieStore.set(DISCONNECTED_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  } catch {
    // Non-cookie request context
  }

  await markDhanDisconnected(scope, markDisconnected ? 'disconnected' : 'expired');
}

export async function isExplicitlyDisconnected(
  req?: NextRequest | Request,
): Promise<boolean> {
  return (await readCookieValue(DISCONNECTED_COOKIE, req)) === '1';
}

export function getDhanEnvCapabilities() {
  const hasAutoAuthEnv = Boolean(
    process.env.DHAN_CLIENT_ID?.trim() &&
      process.env.DHAN_PIN?.trim() &&
      process.env.DHAN_TOTP_SECRET?.trim(),
  );
  const hasConsentEnv = Boolean(
    process.env.DHAN_APP_ID?.trim() && process.env.DHAN_APP_SECRET?.trim(),
  );
  return {
    hasAutoAuthEnv,
    hasConsentEnv,
  };
}
