import crypto from 'node:crypto';
import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { config } from '../config';
import { supabaseAuth } from '../middleware/auth';

export const GOOGLE_SESSION_COOKIE = 'zed_google_session';

export interface VerifiedGoogleSession {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  exp?: number;
}

function readEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (proc?.['env']?.[key] ?? '').trim();
}

export function sanitizeCallerId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 96);
}

/**
 * Resolves the HMAC session-signing secret in the exact same order as
 * `apps/web/src/lib/auth/session-signing.ts`, plus legacy trading aliases.
 * Never falls back to an empty/placeholder secret.
 */
export function resolveSessionSecret(): string {
  return (
    readEnv('SESSION_SECRET') ||
    readEnv('API_KEY_SECRET') ||
    readEnv('SUPABASE_SERVICE_ROLE_KEY') ||
    readEnv('SUPABASE_SERVICE_KEY') ||
    readEnv('GOOGLE_CLIENT_SECRET') ||
    readEnv('DHAN_APP_SECRET') ||
    readEnv('ZED_SESSION_SECRET') ||
    readEnv('GOOGLE_SESSION_SECRET')
  );
}

function extractGoogleSessionCookie(cookieHeader: string | undefined | null): string | null {
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const match = cookieHeader.match(/(?:^|;\s*)zed_google_session=([^;]+)/);
  if (!match || !match[1]) return null;
  const trimmed = match[1].trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Verifies an HMAC-SHA256 signed `zed_google_session` cookie (`${payloadB64}.${sigB64}`).
 * Fails closed when no signing secret is configured or when signature/expiry is invalid.
 */
export function verifyGoogleSessionCookie(
  cookieHeader: string | undefined | null,
): VerifiedGoogleSession | null {
  const rawCookie = extractGoogleSessionCookie(cookieHeader);
  if (!rawCookie) return null;

  let raw = '';
  try {
    raw = decodeURIComponent(rawCookie);
  } catch {
    return null;
  }

  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0 || dotIdx === raw.length - 1) return null;
  const payloadB64 = raw.slice(0, dotIdx);
  const sigB64 = raw.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64 || sigB64.includes('.')) return null;

  const secret = resolveSessionSecret();
  if (!secret) return null;

  const expected = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      id?: unknown;
      email?: unknown;
      name?: unknown;
      picture?: unknown;
      exp?: unknown;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      parsed.exp !== undefined &&
      (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp) || parsed.exp <= Date.now())
    ) {
      return null;
    }

    const email = typeof parsed.email === 'string' ? parsed.email.trim() : '';
    const rawId = typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id.trim() : email;
    if (!rawId) return null;

    return {
      id: sanitizeCallerId(rawId),
      email,
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      picture: typeof parsed.picture === 'string' ? parsed.picture : undefined,
      exp: typeof parsed.exp === 'number' ? parsed.exp : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Caller authentication middleware for `/v1/trading/*` and `workspace-bridge`:
 * 1. If `Authorization` header is present -> delegates strictly to `supabaseAuth`.
 * 2. Else if `zed_google_session` cookie is present -> verifies HMAC-SHA256 signature & expiry
 *    (rejects with 401 if invalid, expired, or no signing secret is configured).
 * 3. Else if `RENDER !== 'true'` -> local workspace / test mode using `x-kortix-caller-id` or `'default'`.
 * 4. Else (`RENDER === 'true'` and unauthenticated) -> fails closed via `supabaseAuth` (401).
 */
export async function tradingCallerAuth(c: Context, next: Next): Promise<void | Response> {
  const authHeader = c.req.header('Authorization');
  if (authHeader && authHeader.trim()) {
    return supabaseAuth(c, next);
  }

  const cookieHeader = c.req.header('cookie') || '';
  if (extractGoogleSessionCookie(cookieHeader)) {
    const session = verifyGoogleSessionCookie(cookieHeader);
    if (!session) {
      throw new HTTPException(401, { message: 'Invalid or expired session cookie' });
    }
    c.set('userId', sanitizeCallerId(session.id));
    c.set('userEmail', session.email);
    c.set('authType', 'jwt');
    await next();
    return;
  }

  if (readEnv('RENDER') !== 'true') {
    const rawCallerId = c.req.header('x-kortix-caller-id') || '';
    const callerId = rawCallerId.trim() ? sanitizeCallerId(rawCallerId) || 'default' : 'default';
    c.set('userId', callerId);
    c.set('userEmail', '');
    c.set('authType', 'jwt');
    await next();
    return;
  }

  if (config.KORTIX_LOCAL_DEV || !config.NODE_ENV_EXPLICIT || config.NODE_ENV === 'development') {
    throw new HTTPException(401, { message: 'Missing Authorization header' });
  }
  return supabaseAuth(c, next);
}
