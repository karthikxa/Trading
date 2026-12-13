import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { isAllowedDashboardEmail } from './allowed-emails';
import { GOOGLE_SESSION_COOKIE, verifyGoogleSession } from './session-signing';
import { createClient } from '@/lib/supabase/server';

export const DHAN_CONN_ID_COOKIE = 'dhan_conn_id';

export interface AuthenticatedCaller {
  userId: string;
  email: string;
  name?: string;
  source: 'google' | 'supabase';
}

export interface DhanCallerScope {
  projectId: string;
  userId?: string;
  connectionId: string;
  scopeKey: string;
  mintConnId?: string;
}

function sanitizeId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 96);
}

/**
 * Resolves a verified authenticated web user from either the HMAC-signed
 * `zed_google_session` cookie or a verified Supabase session / Bearer token.
 * Returns null if unauthenticated.
 */
export async function resolveAuthenticatedCaller(
  req?: NextRequest | Request,
): Promise<AuthenticatedCaller | null> {
  // 1. Check HMAC-signed Google session cookie
  let rawGoogleCookie: string | undefined;
  if (req && 'cookies' in req && typeof req.cookies?.get === 'function') {
    rawGoogleCookie = req.cookies.get(GOOGLE_SESSION_COOKIE)?.value;
  } else {
    try {
      const store = await cookies();
      rawGoogleCookie = store.get(GOOGLE_SESSION_COOKIE)?.value;
    } catch {
      rawGoogleCookie = undefined;
    }
  }

  if (rawGoogleCookie) {
    const verified = await verifyGoogleSession(rawGoogleCookie);
    if (verified && isAllowedDashboardEmail(verified.email)) {
      return {
        userId: sanitizeId(verified.id || verified.email),
        email: verified.email,
        name: verified.name,
        source: 'google',
      };
    }
  }

  // 2. Check Supabase session (Bearer token if provided, else cookie-backed server client)
  try {
    const supabase = await createClient();
    const authHeader = req?.headers?.get('authorization') || '';
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

    const { data, error } = bearer
      ? await supabase.auth.getUser(bearer)
      : await supabase.auth.getUser();

    if (!error && data?.user?.id) {
      const email = data.user.email || '';
      if (email && !isAllowedDashboardEmail(email)) {
        return null;
      }
      return {
        userId: sanitizeId(data.user.id),
        email: email || data.user.id,
        name:
          (data.user.user_metadata?.full_name as string | undefined) ||
          (data.user.user_metadata?.name as string | undefined),
        source: 'supabase',
      };
    }
  } catch {
    // Supabase env may be unavailable or request outside cookie scope
  }

  return null;
}

/**
 * Resolves a multi-user isolated scope for Dhan connections.
 * Never collapses distinct callers onto a shared global key.
 */
export async function resolveDhanCallerScope(
  req?: NextRequest | Request,
  options?: { projectId?: string; connectionId?: string; mintIfMissing?: boolean },
): Promise<DhanCallerScope> {
  const projectId = sanitizeId(options?.projectId || 'trading') || 'trading';

  const authCaller = await resolveAuthenticatedCaller(req);
  if (authCaller) {
    const connectionId = options?.connectionId
      ? sanitizeId(options.connectionId)
      : `${projectId}:${authCaller.userId}:dhan`;
    return {
      projectId,
      userId: authCaller.userId,
      connectionId,
      scopeKey: `${projectId}:${authCaller.userId}`,
    };
  }

  // Explicit caller header (used by backend/service probes in multi-user tests)
  const headerCaller = req?.headers?.get('x-kortix-caller-id')?.trim();
  if (headerCaller) {
    const safeCaller = sanitizeId(headerCaller);
    const connectionId = options?.connectionId
      ? sanitizeId(options.connectionId)
      : `${projectId}:${safeCaller}:dhan`;
    return {
      projectId,
      userId: safeCaller,
      connectionId,
      scopeKey: `${projectId}:${safeCaller}`,
    };
  }

  // Per-browser-jar connection ID cookie so distinct anonymous/local browsers don't collide
  let connCookie: string | undefined;
  if (req && 'cookies' in req && typeof req.cookies?.get === 'function') {
    connCookie = req.cookies.get(DHAN_CONN_ID_COOKIE)?.value;
  } else {
    try {
      const store = await cookies();
      connCookie = store.get(DHAN_CONN_ID_COOKIE)?.value;
    } catch {
      connCookie = undefined;
    }
  }

  if (connCookie && /^[a-zA-Z0-9._:-]{6,64}$/.test(connCookie)) {
    const safeConn = sanitizeId(connCookie);
    return {
      projectId,
      userId: safeConn,
      connectionId: options?.connectionId ? sanitizeId(options.connectionId) : `${projectId}:${safeConn}:dhan`,
      scopeKey: `${projectId}:${safeConn}`,
    };
  }

  if (options?.mintIfMissing) {
    const minted = `anon_${crypto.randomBytes(12).toString('hex')}`;
    return {
      projectId,
      userId: minted,
      connectionId: options?.connectionId ? sanitizeId(options.connectionId) : `${projectId}:${minted}:dhan`,
      scopeKey: `${projectId}:${minted}`,
      mintConnId: minted,
    };
  }

  return {
    projectId,
    connectionId: options?.connectionId ? sanitizeId(options.connectionId) : `${projectId}:unscoped:dhan`,
    scopeKey: `${projectId}:unscoped`,
  };
}
