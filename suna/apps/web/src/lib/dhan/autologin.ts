import type { NextRequest } from 'next/server';
import { resolveDhanCallerScope, type DhanCallerScope } from '@/lib/auth/caller';
import { totp } from './totp';
import {
  saveSession,
  isExplicitlyDisconnected,
  parseExpiryMs,
  type DhanSession,
} from './session';

const MAX_CACHED_SESSIONS = 64;
const cachedSessions = new Map<string, DhanSession>();
const inflightByScope = new Map<string, Promise<DhanSession | null>>();
const cooldownByScope = new Map<string, { until: number; lastError: string | null }>();

const FAILURE_COOLDOWN_MS = 15 * 60 * 1000; // Prevent repeated PIN/TOTP attempts that risk account lock

function normalizeScopeKey(scopeKey?: string): string {
  return scopeKey?.trim() || 'trading:unscoped';
}

function trimMap<T>(map: Map<string, T>, maxEntries = MAX_CACHED_SESSIONS): void {
  while (map.size >= maxEntries) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export function getCachedSession(scopeKey?: string): DhanSession | null {
  const key = normalizeScopeKey(scopeKey);
  const s = cachedSessions.get(key) ?? null;
  if (!s) return null;

  const expMs = parseExpiryMs(s.expiryTime);
  if (expMs !== null && expMs <= Date.now()) {
    cachedSessions.delete(key);
    return null;
  }

  // LRU touch
  cachedSessions.delete(key);
  cachedSessions.set(key, s);
  return s;
}

export function setCachedSession(s: DhanSession | null, scopeKey?: string): void {
  const key = normalizeScopeKey(scopeKey || s?.scopeKey);
  if (!s) {
    cachedSessions.delete(key);
    return;
  }
  if (cachedSessions.has(key)) {
    cachedSessions.delete(key);
  } else {
    trimMap(cachedSessions);
  }
  cachedSessions.set(key, { ...s, scopeKey: key });
}

export function getLastAutoLoginError(scopeKey?: string): string | null {
  return cooldownByScope.get(normalizeScopeKey(scopeKey))?.lastError ?? null;
}

export function getAutoLoginState(scopeKey?: string): {
  lastError: string | null;
  cooldownSecondsLeft: number;
} {
  const entry = cooldownByScope.get(normalizeScopeKey(scopeKey));
  return {
    lastError: entry?.lastError ?? null,
    cooldownSecondsLeft: Math.max(
      0,
      Math.ceil(((entry?.until ?? 0) - Date.now()) / 1000),
    ),
  };
}

export function resetAutoLoginCooldown(scopeKey?: string): void {
  if (scopeKey) {
    cooldownByScope.delete(normalizeScopeKey(scopeKey));
  } else {
    cooldownByScope.clear();
  }
}

/**
 * Zero-touch DhanHQ session refresh using .env.local DHAN_CLIENT_ID + DHAN_PIN + DHAN_TOTP_SECRET.
 * Strictly isolated per caller scope (`scopeKey`) and deduplicated per scope.
 */
export async function autoLogin(options?: {
  force?: boolean;
  scope?: DhanCallerScope;
  req?: NextRequest | Request;
}): Promise<DhanSession | null> {
  const force = Boolean(options?.force);
  const scope =
    options?.scope ??
    (await resolveDhanCallerScope(options?.req, { mintIfMissing: true }));
  const key = normalizeScopeKey(scope.scopeKey);

  if (!force) {
    // Explicit multi-user caller headers must connect explicitly rather than
    // silently inheriting the operator's .env.local Dhan broker account.
    if (options?.req?.headers?.get('x-kortix-caller-id')) {
      return null;
    }
    const cooldown = cooldownByScope.get(key);
    if (cooldown && Date.now() < cooldown.until) {
      return null;
    }
    if (await isExplicitlyDisconnected(options?.req)) {
      return null;
    }
  } else {
    resetAutoLoginCooldown(key);
  }

  let inflight = inflightByScope.get(key);
  if (!inflight) {
    inflight = doLogin(scope).finally(() => {
      inflightByScope.delete(key);
    });
    inflightByScope.set(key, inflight);
  }
  return inflight;
}

async function doLogin(scope: DhanCallerScope): Promise<DhanSession | null> {
  const key = normalizeScopeKey(scope.scopeKey);
  const clientId = process.env.DHAN_CLIENT_ID?.trim();
  const pin = process.env.DHAN_PIN?.trim();
  const secret = process.env.DHAN_TOTP_SECRET?.trim();
  if (!clientId || !pin || !secret) {
    return null;
  }

  try {
    const code = totp(secret);
    const url = new URL('https://auth.dhan.co/app/generateAccessToken');
    url.search = new URLSearchParams({
      dhanClientId: clientId,
      pin,
      totp: code,
    }).toString();

    const res = await fetch(url, { method: 'POST', cache: 'no-store' });
    const rawText = await res.text().catch(() => '');
    let data: Record<string, unknown> = {};
    try {
      data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      data = {};
    }

    if (!res.ok || !data?.accessToken) {
      const sanitizedBody =
        typeof rawText === 'string' && rawText.trim()
          ? rawText.replace(/"accessToken"\s*:\s*"[^"]*"/gi, '"accessToken":"[redacted]"')
          : JSON.stringify({
              errorCode: data?.errorCode,
              errorMessage: data?.errorMessage,
              message: data?.message,
              status: data?.status,
            });
      trimMap(cooldownByScope);
      cooldownByScope.set(key, {
        lastError: `HTTP ${res.status}: ${sanitizedBody}`,
        until: Date.now() + FAILURE_COOLDOWN_MS,
      });
      return null;
    }

    cooldownByScope.delete(key);

    const saved = await saveSession(
      {
        clientId: String(data.dhanClientId || clientId),
        accessToken: String(data.accessToken),
        expiryTime: data.expiryTime ? String(data.expiryTime) : undefined,
        name: data.dhanClientName ? String(data.dhanClientName) : undefined,
        authMethod: 'auto',
      },
      scope,
    );

    setCachedSession(saved, key);
    const { startDhanJournalBackfill } = await import('./journal-backfill');
    startDhanJournalBackfill(saved);
    const { startDhanServerFeed } = await import('./server-market-feed');
    startDhanServerFeed(saved);
    const { startDhanServerOrderFeed } = await import('./server-order-feed');
    startDhanServerOrderFeed(saved);
    return saved;
  } catch (err) {
    trimMap(cooldownByScope);
    cooldownByScope.set(key, {
      lastError: err instanceof Error ? err.message : 'Network error during Dhan login',
      until: Date.now() + FAILURE_COOLDOWN_MS,
    });
    return null;
  }
}
