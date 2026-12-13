/**
 * Shared WebCrypto HMAC-SHA256 signing & verification for `zed_google_session`
 * and session secrets. Runs identically in Edge middleware and Node.js route handlers.
 */

export const GOOGLE_SESSION_COOKIE = 'zed_google_session';

export interface GoogleSessionPayload {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  exp?: number;
}

const encoder = new TextEncoder();

const g = globalThis as unknown as {
  __kortixEphemeralSessionSecret?: string;
};

export function getSessionSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() ||
    process.env.API_KEY_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_KEY?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    process.env.DHAN_APP_SECRET?.trim();
  if (configured) return configured;

  if (!g.__kortixEphemeralSessionSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    g.__kortixEphemeralSessionSecret = hex;
  }
  return g.__kortixEphemeralSessionSecret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64UrlToString(b64url: string): string | null {
  try {
    const padLen = (4 - (b64url.length % 4)) % 4;
    const b64 = b64url.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat(padLen);
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(getSessionSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function signPart(payloadB64Url: string): Promise<string> {
  const key = await importHmacKey();
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64Url));
  return toBase64Url(new Uint8Array(sig));
}

export async function signGoogleSession(payload: GoogleSessionPayload): Promise<string> {
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await signPart(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export async function verifyGoogleSession(
  token: string | undefined | null,
  nowMs: number = Date.now(),
): Promise<GoogleSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const payloadPart = token.slice(0, dotIdx);
  const sigPart = token.slice(dotIdx + 1);
  if (!payloadPart || !sigPart || sigPart.includes('.')) return null;

  try {
    const expectedSig = await signPart(payloadPart);
    if (!safeEqual(sigPart, expectedSig)) return null;

    const jsonStr = fromBase64UrlToString(payloadPart);
    if (!jsonStr) return null;

    const parsed = JSON.parse(jsonStr) as Partial<GoogleSessionPayload>;
    if (!parsed || typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
    if (typeof parsed.exp === 'number' && parsed.exp <= nowMs) return null;

    return {
      id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id : parsed.email,
      email: parsed.email.trim(),
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      picture: typeof parsed.picture === 'string' ? parsed.picture : undefined,
      exp: typeof parsed.exp === 'number' ? parsed.exp : undefined,
    };
  } catch {
    return null;
  }
}
