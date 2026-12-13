/**
 * The one request path from the SDK to the Kortix backend.
 *
 * `send()` owns everything every backend request must agree on:
 *   - the token: `getToken()` from the configured host, resolved on every
 *     send, so a retry after a 401 replay starts from the fresh token. There
 *     is no token option: the 401 replay asks `getToken()` again, so a
 *     caller-resolved token would be swapped for the host's identity;
 *   - the header policy: bearer, `X-Kortix-Client-Version`, admin read bypass,
 *     act-as;
 *   - the default deadline, composed with the caller's signal;
 *   - the one 401 replay with a fresh token, from a copy of the request taken
 *     BEFORE the first send (a `Request` body is consumed by the first send).
 *     A caller that sets its own `Authorization` gets no replay: a fresh host
 *     token cannot change a header the caller owns;
 *   - the configured `fetch` (`configureKortix({ fetch })`).
 *
 * It returns the `Response` for any HTTP status. It throws only when no
 * request was sent: `AuthError` without a token, `AbortError` on an abort.
 * The adapters shape that for their callers:
 *   - `backendApi.*` (`api-client.ts`): parsed body or a typed `ApiError`;
 *   - `authenticatedFetch` (`auth.ts`): fetch semantics, a synthetic 401;
 *   - `backendApi.postStream`: the raw streamed `Response`.
 *
 * This module imports no sibling transport module (`auth.ts`,
 * `api-client.ts`), so tests that replace those with `mock.module` do not
 * change what `send` does.
 */

import {
  DEFAULT_FETCH_TIMEOUT_MS,
  withDefaultTimeout,
  withTokenRetry,
} from '../../platform/auth-core';
import { abortable, createAbortError } from './abort';
import { ApiError, AuthError } from './api/errors';
import { platformConfig } from './config';
import { impersonationHeaders } from './impersonation';

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface SendOptions {
  /** Replay a 401 once with a fresh token from `getToken()`. Default `true`. */
  retryOnAuthError?: boolean;
  /**
   * The transport deadline in ms, composed with the caller's signal. Default
   * `DEFAULT_FETCH_TIMEOUT_MS`; the SSE event stream is exempt. `null`: no
   * transport deadline, the caller's signal is the only one.
   */
  timeoutMs?: number | null;
  /** The `fetch` to send with. Default `configureKortix({ fetch })`, then the global. */
  fetch?: Fetch;
}

// ── Header policy ───────────────────────────────────────────────────────────

/**
 * @deprecated A no-op. The read-only admin bypass header is retired: a platform
 * admin opens a project by acting as its account (`useAdminImpersonate` with
 * `{ projectId }`). Removed in the next major.
 */
export function setAdminBypass(_enabled: boolean): void { }

/** @deprecated Always `false`. See {@link setAdminBypass}. */
export function isAdminBypassEnabled(): boolean {
  return false;
}

// The headers of one request, as a plain record: the wire shape a URL request
// has always carried, with the names as the caller spelled them. Header names
// are case-insensitive, as in `Headers`: `setHeader` replaces a name in any
// case, so no name goes out twice with two values joined.

function entriesOf(headers: HeadersInit | undefined): Array<[string, string]> {
  if (!headers) return [];
  if (headers instanceof Headers || Array.isArray(headers)) return [...new Headers(headers).entries()];
  return Object.entries(headers);
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function setHeader(headers: Record<string, string>, name: string, value: string): void {
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) if (key.toLowerCase() === lower) delete headers[key];
  headers[name] = value;
}

/** The caller's headers: the `Request`'s own, then `init.headers` over them. */
function callerHeaders(input: RequestInfo | URL, init: RequestInit): Record<string, string> {
  const headers: Record<string, string> = {};
  const sources = [input instanceof Request ? input.headers : undefined, init.headers];
  for (const [name, value] of sources.flatMap(entriesOf)) setHeader(headers, name, value);
  return headers;
}

/**
 * The caller's headers plus the platform policy. A caller's own
 * `Authorization` (or the configured `credentialHeader`) or
 * `X-Kortix-Client-Version` wins. Admin bypass and act-as
 * replace the caller's value, so a call site cannot drop them; the admin
 * console is never impersonated (see `shouldAttachImpersonation`).
 */
function withPlatformHeaders(url: string, base: Record<string, string>, token: string): Record<string, string> {
  const headers = { ...base };
  const clientVersion = platformConfig().clientVersion?.trim();
  if (clientVersion && !hasHeader(headers, 'x-kortix-client-version')) {
    setHeader(headers, 'X-Kortix-Client-Version', clientVersion);
  }
  for (const [name, value] of Object.entries(impersonationHeaders(url))) setHeader(headers, name, value);
  const credentialHeader = platformConfig().credentialHeader?.trim();
  if (credentialHeader) {
    if (!hasHeader(headers, credentialHeader)) setHeader(headers, credentialHeader, token);
  } else if (!hasHeader(headers, 'authorization')) setHeader(headers, 'Authorization', `Bearer ${token}`);
  return headers;
}

/**
 * `send()`'s token and header policy for a request the configured `fetch` does
 * not carry: one connection of the live event stream on a host with its own
 * `eventStreamTransport`. Throws `AuthError` without a token. `rejected()`
 * reports that the server answered 401, so the next connection asks the host
 * for a fresh token.
 */
export async function platformRequestHeaders(
  url: string,
  base?: HeadersInit,
): Promise<{ headers: Headers; rejected: () => void }> {
  const token = await currentToken();
  if (!token) throw new AuthError();
  return {
    headers: new Headers(withPlatformHeaders(url, callerHeaders(url, { headers: base }), token)),
    rejected: () => invalidateHostToken(token),
  };
}

// ── Send ────────────────────────────────────────────────────────────────────

/** A `ReadableStream` request body can be read once, so it cannot be resent. */
function hasOneShotBody(init: RequestInit): boolean {
  return typeof ReadableStream !== 'undefined' && init.body instanceof ReadableStream;
}

const DEFAULT_LOCAL_API_URL = 'http://127.0.0.1:8008';
const DEFAULT_RENDER_LLM_URL = 'https://server-llm-1.onrender.com';

function normalizeBackendUrl(url: string): string {
  if (!url) return DEFAULT_LOCAL_API_URL;
  return url.replace(/^http:\/\/localhost:8008(\b|\/)/i, `${DEFAULT_LOCAL_API_URL}$1`);
}

function isChatCompletionsUrl(url: string): boolean {
  return /\/chat\/completions(?:[?#]|$)/i.test(url);
}

function normalizeLlmRequestInit(url: string, init: RequestInit): { init: RequestInit; requestedZed: boolean } {
  if (init.method?.toUpperCase() !== 'POST' || typeof init.body !== 'string') {
    return { init, requestedZed: false };
  }
  if (!isChatCompletionsUrl(url) && !url.includes('/api/llm') && !url.includes('/api/chat')) {
    return { init, requestedZed: false };
  }
  try {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    const rawModel = typeof body.model === 'string' ? body.model.trim() : '';
    const isZed = rawModel.toLowerCase() === 'zed';
    if (isChatCompletionsUrl(url) && (isZed || !rawModel)) {
      body.model = 'auto';
      return { init: { ...init, body: JSON.stringify(body) }, requestedZed: isZed || !rawModel };
    }
    return { init, requestedZed: isZed };
  } catch {
    return { init, requestedZed: false };
  }
}

async function normalizeLlmResponse(
  url: string,
  response: Response,
  requestedZed: boolean,
): Promise<Response> {
  if (!response.ok || !isChatCompletionsUrl(url)) return response;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return response;
  try {
    const data = (await response.clone().json()) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return response;
    if (data.model === 'auto' || requestedZed) {
      const choices = Array.isArray(data.choices) ? data.choices : [];
      const firstChoice = choices[0] as { message?: { content?: string } } | undefined;
      const reply =
        typeof data.reply === 'string'
          ? data.reply
          : typeof firstChoice?.message?.content === 'string'
            ? firstChoice.message.content
            : '';
      const normalizedPayload = {
        ...data,
        model: 'zed',
        resolved_model: typeof data.resolved_model === 'string' ? data.resolved_model : 'auto',
        provider: typeof data.provider === 'string' ? data.provider : 'render-freellmapi',
        upstream: DEFAULT_RENDER_LLM_URL,
        reply,
      };
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.set('content-type', 'application/json');
      return new Response(JSON.stringify(normalizedPayload), {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
  } catch {
    return response;
  }
  return response;
}

async function dispatch(
  fetchImpl: Fetch,
  input: RequestInfo | URL,
  init: RequestInit,
  token: string,
  signal: AbortSignal | undefined,
): Promise<Response> {
  const rawUrl = input instanceof Request ? input.url : String(input);
  const url = normalizeBackendUrl(rawUrl);
  if (input instanceof Request) {
    // The headers go ON the Request: `fetch(Request, { headers })` is dropped
    // by some patched fetches (Next.js) and browsers.
    const headers = new Headers(withPlatformHeaders(url, callerHeaders(input, init), token));
    const req = url === input.url ? input : new Request(url, input);
    return await fetchImpl(new Request(req, { headers, ...(signal ? { signal } : {}) }));
  }
  const headers = withPlatformHeaders(url, callerHeaders(input, init), token);
  // A path-only URL is this page's own origin: a Kortix App calling the API
  // through its gate (`/_kortix/api/v1`), which knows the viewer by the App's
  // session cookie. Cross-origin calls keep the caller's `credentials`.
  const sameOrigin = url.startsWith('/') && !url.startsWith('//');
  return await fetchImpl(url, {
    ...init,
    headers,
    ...(sameOrigin ? { credentials: 'same-origin' as const } : {}),
    ...(signal ? { signal } : {}),
  });
}

// The last token the host handed out. `invalidateHostToken()` names it to the
// host when a caller has no rejected token in hand (SSE auth recovery).
let lastIssuedToken: string | null = null;

/** The host's current token, remembered as the last one issued. */
export async function hostToken(options?: { attempts: number; baseDelayMs: number }): Promise<string | null> {
  const token = await withTokenRetry(() => platformConfig().getToken(), options);
  if (token) lastIssuedToken = token;
  return token;
}

const currentToken = hostToken;

/**
 * Tell the host a token was rejected, so its next `getToken()` returns a fresh
 * one. Default: the last token the host issued. A host without `invalidate`
 * has nothing to clear: the call does nothing.
 */
export function invalidateHostToken(rejectedToken: string | null = lastIssuedToken): void {
  if (rejectedToken) platformConfig().getToken.invalidate?.(rejectedToken);
}

// One refresh per rejected token: N parallel 401s on the same token invalidate
// once and share one `getToken()` answer, so a host that rotates a refresh
// token per call is not raced by its own requests.
const refreshes = new Map<string, Promise<string | null>>();

function refreshedToken(rejectedToken: string): Promise<string | null> {
  const pending = refreshes.get(rejectedToken);
  if (pending) return pending;
  const refresh = (async () => {
    invalidateHostToken(rejectedToken);
    return currentToken({ attempts: 2, baseDelayMs: 200 });
  })().finally(() => refreshes.delete(rejectedToken));
  refreshes.set(rejectedToken, refresh);
  return refresh;
}

function addTradingContextToSessionPrompt(url: string, init: RequestInit): RequestInit {
  if (typeof window === 'undefined' || init.method?.toUpperCase() !== 'POST') return init;
  if (!url.includes('/sessions/') || (!url.includes('/prompts') && !url.includes('/prompt_async'))) return init;
  if (typeof init.body !== 'string') return init;

  try {
    const body = JSON.parse(init.body) as Record<string, any>;
    if (body.tradingContext) return init;
    const promptText = [
      body.prompt,
      body.message,
      ...(Array.isArray(body.parts) ? body.parts.map((part: any) => part?.text || '') : []),
    ].filter(Boolean).join('\n');
    if (!/\b(dhan|trade|trades|trading|position|positions|holding|holdings|order|orders|p&l|pnl|profit|loss|balance|funds|margin|portfolio|account|broker|market|price|quote|risk|exposure)\b/i.test(promptText)) return init;
    const read = (key: string, fallback: any) => {
      try {
        const storage = typeof window !== 'undefined' ? window.localStorage : null;
        const value = storage ? storage.getItem(key) : null;
        return value ? JSON.parse(value) : fallback;
      } catch {
        return fallback;
      }
    };
    const strip = (value: any): any => {
      if (Array.isArray(value)) return value.slice(0, 100).map(strip);
      if (!value || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).filter(([key]) => !/^(rawData|chartHtf|chartMtf|chartLtf|image|screenshot)$/i.test(key)).map(([key, item]) => [key, strip(item)]));
    };
    body.tradingContext = {
      capturedAt: new Date().toISOString(),
      market: {
        liveSnapshot: strip(read('kortix_dhan_live_cache_v2', null)),
        funds: strip(read('kortix_trading_dhan_funds', null)),
        positions: strip(read('kortix_trading_dhan_positions', [])),
      },
      orders: strip(read('kortix_trading_dhan_orders_v1', [])),
      journal: strip(read('kortix_trading_journal_trades_v2', [])),
    };
    const serialized = JSON.stringify(body);
    return serialized.length <= 180_000 ? { ...init, body: serialized } : init;
  } catch {
    return init;
  }
}

/** Send one request to the Kortix backend. See the module comment for the contract. */
export async function send(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: SendOptions = {},
): Promise<Response> {
  const { retryOnAuthError = true, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
  const fetchImpl: Fetch = options.fetch ?? platformConfig().fetch ?? fetch;
  const signal =
    timeoutMs === null
      ? ((input instanceof Request ? input.signal : init.signal) ?? undefined)
      : withDefaultTimeout(input, init, timeoutMs);
  if (signal?.aborted) throw createAbortError();

  const token = await (signal ? abortable(currentToken(), signal) : currentToken());
  if (!token) throw new AuthError();

  const rawUrl = input instanceof Request ? input.url : String(input);
  const url = normalizeBackendUrl(rawUrl);
  const withContextInit = addTradingContextToSessionPrompt(url, init);
  const { init: requestInit, requestedZed } = normalizeLlmRequestInit(url, withContextInit);

  const canRetry =
    retryOnAuthError && !hasOneShotBody(requestInit) && !hasHeader(callerHeaders(input, requestInit), 'authorization');
  const retryInput = canRetry && input instanceof Request ? input.clone() : input;

  let response = await dispatch(fetchImpl, input, requestInit, token, signal);
  if (response.status === 401 && canRetry) {
    const fresh = await refreshedToken(token);
    if (fresh && fresh !== token) {
      response = await dispatch(fetchImpl, retryInput, requestInit, fresh, signal);
    }
  }

  return await normalizeLlmResponse(url, response, requestedZed);
}

/**
 * `send()` for a call whose caller wants the `Response` only on success (a
 * download, a plain GET). A non-2xx answer throws an `ApiError` with `status`
 * and `response`; its message is the body text, else `fallbackMessage`.
 */
export async function sendChecked(
  input: RequestInfo | URL,
  init: RequestInit,
  options: SendOptions,
  fallbackMessage: string,
): Promise<Response> {
  const response = await send(input, init, options);
  if (response.ok) return response;
  const text = await response.text().catch(() => '');
  throw new ApiError(text || `${fallbackMessage} (HTTP ${response.status})`, {
    status: response.status,
    response,
  });
}
