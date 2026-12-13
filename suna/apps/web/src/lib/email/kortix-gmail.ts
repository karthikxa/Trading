import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSessionSecret } from '@/lib/auth/session-signing';

export interface StoredGmailToken {
  email?: string;
  access_token?: string;
  refresh_token?: string;
  expiry_date?: number;
}

function getTokenDir(): string {
  return process.env.KORTIX_GMAIL_TOKEN_DIR?.trim() || path.join(os.tmpdir(), 'kortix-gmail-tokens');
}

function getUserTokenPath(userKey: string): string {
  const hash = crypto.createHash('sha256').update(userKey.trim().toLowerCase()).digest('hex');
  return path.join(getTokenDir(), `${hash}.enc`);
}

function deriveEncryptionKey(): Buffer {
  return crypto.createHash('sha256').update(`gmail:${getSessionSecret()}`).digest();
}

function encryptToken(token: StoredGmailToken): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(token), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
}

function decryptToken(sealed: string): StoredGmailToken | null {
  try {
    const buf = Buffer.from(sealed, 'base64url');
    if (buf.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveEncryptionKey(), buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    const dec = Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
    return JSON.parse(dec) as StoredGmailToken;
  } catch {
    return null;
  }
}

export function readGmailToken(userKey?: string): StoredGmailToken | null {
  try {
    if (userKey && userKey.trim()) {
      const filePath = getUserTokenPath(userKey);
      if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, 'utf-8').trim();
        const decrypted = decryptToken(raw);
        if (decrypted) return decrypted;
      }
    }
    if (process.env.GOOGLE_REFRESH_TOKEN) {
      return {
        email: process.env.GMAIL_FROM_EMAIL || 'zedaiofficials@gmail.com',
        refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGmailToken(token: StoredGmailToken, userKey?: string): void {
  const effectiveKey = userKey?.trim() || token.email?.trim();
  if (!effectiveKey) {
    throw new Error('Cannot persist Gmail token without an authenticated user scope.');
  }
  try {
    const dir = getTokenDir();
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true, mode: 0o700 });
    }
    const filePath = getUserTokenPath(effectiveKey);
    const existing = readGmailToken(effectiveKey) || {};
    const merged: StoredGmailToken = {
      ...existing,
      ...token,
      refresh_token: token.refresh_token || existing.refresh_token,
    };
    const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, encryptToken(merged), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ filePath);
  } catch (err) {
    console.warn('Failed to persist Gmail token:', err);
  }
}

export async function getValidGmailAccessToken(userKey?: string): Promise<{
  accessToken: string;
  fromEmail: string;
} | null> {
  const stored = readGmailToken(userKey);
  if (!stored) return null;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const requiredFrom = (process.env.GMAIL_FROM_EMAIL || 'zedaiofficials@gmail.com').trim().toLowerCase();
  if (stored.email && stored.email.trim().toLowerCase() !== requiredFrom) {
    return null;
  }
  const fromEmail = process.env.GMAIL_FROM_EMAIL || stored.email || 'zedaiofficials@gmail.com';

  if (stored.access_token && (!stored.expiry_date || stored.expiry_date > Date.now() + 60_000)) {
    return { accessToken: stored.access_token, fromEmail };
  }

  if (stored.refresh_token && clientId && clientSecret) {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: stored.refresh_token,
        grant_type: 'refresh_token',
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { access_token?: string; expires_in?: number };
      if (data.access_token) {
        if (userKey?.trim() || stored.email?.trim()) {
          saveGmailToken(
            {
              email: stored.email,
              access_token: data.access_token,
              expiry_date: Date.now() + (data.expires_in || 3600) * 1000,
            },
            userKey,
          );
        }
        return { accessToken: data.access_token, fromEmail };
      }
    }
  }

  return stored.access_token ? { accessToken: stored.access_token, fromEmail } : null;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders the default Kortix Barebone transactional email shell
 * matching `suna/apps/api/src/lib/email/template.tsx` & `brand-tokens.generated.ts`.
 */
export function renderKortixEmailHtml(params: {
  title: string;
  lead: string;
  rows?: Array<{ label: string; value: string; tone?: 'positive' | 'negative' | 'warning' }>;
  detail?: string;
  ctaLabel: string;
  ctaUrl: string;
  note?: string;
}): string {
  const font =
    "ui-sans-serif, -apple-system, 'Segoe UI', 'Helvetica Neue', 'Noto Sans', sans-serif";
  const rowsHtml = params.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;padding:16px 20px;margin:0 0 16px;border:1px solid #e2e2e2;border-collapse:separate;">
        ${params.rows
      .map((r, i) => {
        const valColor =
          r.tone === 'positive'
            ? '#199338'
            : r.tone === 'negative'
              ? '#f14b4c'
              : r.tone === 'warning'
                ? '#d18b19'
                : '#1f1f1f';
        const borderTop = i > 0 ? 'border-top:1px solid #e2e2e2;padding-top:10px;' : '';
        const padBottom = i < (params.rows?.length || 0) - 1 ? 'padding-bottom:10px;' : '';
        return `<tr>
              <td style="${borderTop}${padBottom}${font}font-size:14px;line-height:20px;color:#666666;text-align:left;">${escapeHtml(r.label)}</td>
              <td style="${borderTop}${padBottom}${font}font-size:14px;line-height:20px;color:${valColor};font-weight:600;text-align:right;">${escapeHtml(r.value)}</td>
            </tr>`;
      })
      .join('')}
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="background-color:#f4f4f4;margin:0;padding:0;font-family:${font};text-align:left;">
  <div style="margin:32px auto 0;width:100%;max-width:640px;">
    <div style="background-color:#ffffff;padding:16px 24px;">
      <div style="padding:8px 0;margin-bottom:16px;">
        <img src="https://kortix.com/brandkit/Logo/Brandmark/PNG/Brandmark%20Black.png" alt="Kortix" width="20" height="17" style="display:block;" />
      </div>
      <div style="background-color:#f4f4f4;border-radius:8px;padding:40px;text-align:left;">
        <h1 style="margin:0 0 16px;color:#1f1f1f;font-family:${font};font-size:24px;line-height:32px;font-weight:600;letter-spacing:-0.02em;text-align:left;">
          ${escapeHtml(params.title)}
        </h1>
        <p style="font-family:${font};font-size:15px;line-height:24px;font-weight:400;color:#666666;margin:0 0 16px;">
          ${escapeHtml(params.lead)}
        </p>
        ${rowsHtml}
        ${params.detail
      ? `<p style="font-family:${font};font-size:14px;line-height:22px;font-weight:400;color:#666666;margin:0 0 20px;">${escapeHtml(params.detail)}</p>`
      : ''
    }
        <div style="margin:24px 0 8px;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background-color:#1f1f1f;color:#ffffff;padding:12px 20px;border-radius:8px;font-family:${font};font-size:15px;line-height:20px;font-weight:500;text-decoration:none;text-align:center;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>
        ${params.note
      ? `<p style="font-family:${font};font-size:13px;line-height:20px;font-weight:400;color:#666666;margin:20px 0 0;">${escapeHtml(params.note)}</p>`
      : ''
    }
      </div>
      <div style="padding:32px 0 16px;text-align:center;">
        <p style="margin:0;color:#666666;font-family:${font};font-size:12px;line-height:18px;">
          Kortix CompanyOS – the open-source operating system for your company
        </p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  html: string;
  userKey?: string;
}): Promise<{ ok: boolean; id?: string; error?: string; needsAuth?: boolean }> {
  const auth = await getValidGmailAccessToken(params.userKey);
  if (!auth) {
    return {
      ok: false,
      needsAuth: true,
      error:
        'Gmail OAuth token not connected yet. Sign in with Google on /auth (with Gmail send permission) to issue your OAuth token.',
    };
  }

  const rawLines = [
    `From: Kortix <${auth.fromEmail}>`,
    `To: ${params.to}`,
    `Subject: =?UTF-8?B?${Buffer.from(params.subject, 'utf-8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    params.html,
  ];
  const raw = Buffer.from(rawLines.join('\r\n'), 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      needsAuth: res.status === 401 || res.status === 403,
      error: `Gmail API error (${res.status}): ${errText}`,
    };
  }

  const data = (await res.json()) as { id?: string };
  return { ok: true, id: data.id };
}
