/**
 * Canonical Render LLM helper for `/api/llm` and `/api/chat`.
 *
 * - Maps `model: "zed"` (case-insensitive) or empty to `"auto"` upstream.
 * - Routes via local `:8008` (`127.0.0.1:8008`) when available and directly
 *   against `FLM_REMOTE_BASE_URL` (default `https://server-llm-1.onrender.com`).
 * - Triggers non-blocking `/v1/models` pre-warm on cold state and applies
 *   `45_000 ms` initial cold-wake timeout (`30_000 ms` steady-state), with max 1
 *   bounded retry on 502/503/504.
 * - Never returns mock/stubbed completions.
 */

export const DEFAULT_RENDER_LLM_BASE_URL = 'https://server-llm-1.onrender.com';
const COLD_WAKE_TIMEOUT_MS = 45_000;
const WARM_STEADY_TIMEOUT_MS = 30_000;
const WARM_TTL_MS = 10 * 60 * 1000;

let lastWarmSuccessAt = 0;
let inflightPrewarm: Promise<void> | null = null;

export function getLocalApiBaseUrl(): string {
  return (
    process.env.KORTIX_API_PROXY_TARGET ||
    process.env.INTERNAL_API_URL ||
    'http://127.0.0.1:8008'
  ).replace(/\/+$/, '');
}

export function getRenderLlmBaseUrl(): string {
  return (process.env.FLM_REMOTE_BASE_URL || DEFAULT_RENDER_LLM_BASE_URL)
    .replace(/\/+$/, '')
    .replace(/\/v1$/, '');
}

export function isZedModelAlias(model?: unknown): boolean {
  if (typeof model !== 'string') return true;
  const trimmed = model.trim().toLowerCase();
  return !trimmed || trimmed === 'zed' || trimmed === 'auto';
}

export function resolveUpstreamModel(model?: unknown): string {
  if (typeof model !== 'string') return 'auto';
  const trimmed = model.trim();
  if (!trimmed || trimmed.toLowerCase() === 'zed') return 'auto';
  return trimmed;
}

export function isRenderWarm(): boolean {
  return lastWarmSuccessAt > 0 && Date.now() - lastWarmSuccessAt < WARM_TTL_MS;
}

export function prewarmRenderLlm(): void {
  if (inflightPrewarm) return;
  const baseUrl = getRenderLlmBaseUrl();
  inflightPrewarm = (async () => {
    try {
      const headers: Record<string, string> = {};
      if (process.env.FLM_REMOTE_API_KEY) {
        headers.Authorization = `Bearer ${process.env.FLM_REMOTE_API_KEY}`;
      }
      const res = await fetch(`${baseUrl}/v1/models`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8_000),
        cache: 'no-store',
      });
      if (res.ok) {
        lastWarmSuccessAt = Date.now();
      }
    } catch {
      // Non-blocking wake ping; ignore failures
    } finally {
      inflightPrewarm = null;
    }
  })();
}

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface RenderLlmResult {
  ok: true;
  id: string;
  model: string;
  resolved_model: string;
  provider: string;
  reply: string;
  choices: Array<{
    index: number;
    message: { role: 'assistant'; content: string };
    finish_reason: string;
  }>;
  usage?: unknown;
}

export interface RenderLlmError {
  ok: false;
  status: 502 | 503 | 504;
  code: 'MODEL_GATEWAY_ERROR' | 'MODEL_UNAVAILABLE' | 'MODEL_TIMEOUT';
  error: string;
}

export interface RenderLlmStream {
  ok: true;
  response: Response;
  model: string;
  resolved_model: string;
  provider: string;
}

function classifyErrorStatus(err: unknown, httpStatus?: number): 502 | 503 | 504 {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  const name = err instanceof Error ? err.name : '';
  if (
    httpStatus === 504 ||
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  ) {
    return 504;
  }
  if (httpStatus === 503) return 503;
  if (httpStatus && httpStatus >= 500) return 502;
  if (msg.includes('econnrefused') || msg.includes('fetch failed')) return 503;
  return 502;
}

async function callSingleCompletionTarget(
  url: string,
  payload: Record<string, unknown>,
  timeoutMs: number,
  includeRemoteKey: boolean,
): Promise<{ ok: true; data: any } | { ok: false; status: number; error: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (includeRemoteKey && process.env.FLM_REMOTE_API_KEY) {
    headers.Authorization = `Bearer ${process.env.FLM_REMOTE_API_KEY}`;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return {
      ok: false,
      status: res.status,
      error: errText.slice(0, 300) || `Upstream returned HTTP ${res.status}`,
    };
  }

  const data = await res.json().catch(() => null);
  const replyText =
    data?.choices?.[0]?.message?.content ??
    data?.reply ??
    '';
  if (typeof replyText !== 'string' || !replyText.trim()) {
    return {
      ok: false,
      status: 502,
      error: 'Upstream returned an empty completion response.',
    };
  }

  return { ok: true, data };
}

export async function invokeRenderChatCompletion(params: {
  messages: ChatCompletionMessage[];
  requestedModel?: unknown;
  temperature?: number;
  max_tokens?: number;
  preferLocalGateway?: boolean;
}): Promise<RenderLlmResult | RenderLlmError> {
  const upstreamModel = resolveUpstreamModel(params.requestedModel);
  const clientModel = isZedModelAlias(params.requestedModel)
    ? 'zed'
    : String(params.requestedModel).trim();

  if (!isRenderWarm()) {
    prewarmRenderLlm();
  }

  const payload: Record<string, unknown> = {
    model: upstreamModel,
    messages: params.messages,
    stream: false,
    ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
    ...(typeof params.max_tokens === 'number' ? { max_tokens: params.max_tokens } : {}),
  };

  const localGatewayUrl = `${getLocalApiBaseUrl()}/v1/chat/completions`;
  const renderUrl = `${getRenderLlmBaseUrl()}/v1/chat/completions`;

  const targets: Array<{ url: string; isLocal: boolean }> = [];
  if (params.preferLocalGateway !== false) {
    targets.push({ url: localGatewayUrl, isLocal: true });
  }
  if (!targets.some((t) => t.url === renderUrl)) {
    targets.push({ url: renderUrl, isLocal: false });
  }

  let lastStatus: 502 | 503 | 504 = 503;
  let lastError = 'No upstream LLM endpoint responded.';

  for (const target of targets) {
    const timeoutMs = isRenderWarm() ? WARM_STEADY_TIMEOUT_MS : COLD_WAKE_TIMEOUT_MS;
    const maxAttempts = target.isLocal ? 1 : 2;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const result = await callSingleCompletionTarget(
          target.url,
          payload,
          target.isLocal ? Math.min(timeoutMs, 35_000) : timeoutMs,
          !target.isLocal,
        );

        if (result.ok) {
          lastWarmSuccessAt = Date.now();
          const data = result.data;
          const reply = String(data?.choices?.[0]?.message?.content ?? data?.reply ?? '').trim();
          const resolvedModel = String(data?.resolved_model || data?.model || upstreamModel);
          const provider = String(
            data?.provider ||
              data?.freellmapi?.provider ||
              (target.isLocal ? 'kortix-gateway' : 'render-freellmapi'),
          );

          return {
            ok: true,
            id: String(data?.id || `chatcmpl_${Date.now()}`),
            model: clientModel,
            resolved_model: upstreamModel === 'auto' ? 'auto' : resolvedModel,
            provider,
            reply,
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: reply },
                finish_reason: String(data?.choices?.[0]?.finish_reason || 'stop'),
              },
            ],
            ...(data?.usage ? { usage: data.usage } : {}),
          };
        }

        lastStatus = classifyErrorStatus(null, result.status);
        lastError = result.error;

        if (
          attempt + 1 < maxAttempts &&
          (result.status === 502 || result.status === 503 || result.status === 504)
        ) {
          prewarmRenderLlm();
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break;
      } catch (err) {
        lastStatus = classifyErrorStatus(err);
        lastError = err instanceof Error ? err.message : String(err);

        if (attempt + 1 < maxAttempts && (lastStatus === 502 || lastStatus === 503 || lastStatus === 504)) {
          prewarmRenderLlm();
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break;
      }
    }
  }

  return {
    ok: false,
    status: lastStatus,
    code:
      lastStatus === 504
        ? 'MODEL_TIMEOUT'
        : lastStatus === 503
          ? 'MODEL_UNAVAILABLE'
          : 'MODEL_GATEWAY_ERROR',
    error: lastError,
  };
}

/**
 * Opens the real upstream SSE response. Callers must consume `response.body`.
 * This is intentionally separate from invokeRenderChatCompletion: parsing the
 * whole response first defeats the purpose of streaming in the chat UI.
 */
export async function openRenderChatCompletionStream(params: {
  messages: ChatCompletionMessage[];
  requestedModel?: unknown;
  temperature?: number;
  max_tokens?: number;
}): Promise<RenderLlmStream | RenderLlmError> {
  const upstreamModel = resolveUpstreamModel(params.requestedModel);
  const payload: Record<string, unknown> = {
    model: upstreamModel,
    messages: params.messages,
    stream: true,
    ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
    ...(typeof params.max_tokens === 'number' ? { max_tokens: params.max_tokens } : {}),
  };
  if (!isRenderWarm()) prewarmRenderLlm();

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (process.env.FLM_REMOTE_API_KEY) {
      headers.Authorization = `Bearer ${process.env.FLM_REMOTE_API_KEY}`;
    }
    const connectionAbort = new AbortController();
    const connectionTimer = setTimeout(
      () => connectionAbort.abort(),
      isRenderWarm() ? WARM_STEADY_TIMEOUT_MS : COLD_WAKE_TIMEOUT_MS,
    );
    const response = await fetch(`${getRenderLlmBaseUrl()}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: connectionAbort.signal,
      cache: 'no-store',
    });
    clearTimeout(connectionTimer);
    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => '');
      const status = classifyErrorStatus(null, response.status);
      return {
        ok: false,
        status,
        code: status === 504 ? 'MODEL_TIMEOUT' : status === 503 ? 'MODEL_UNAVAILABLE' : 'MODEL_GATEWAY_ERROR',
        error: detail.slice(0, 300) || `Upstream returned HTTP ${response.status}`,
      };
    }
    lastWarmSuccessAt = Date.now();
    return {
      ok: true,
      response,
      model: isZedModelAlias(params.requestedModel) ? 'zed' : String(params.requestedModel).trim(),
      resolved_model: upstreamModel,
      provider: 'render-freellmapi',
    };
  } catch (err) {
    const status = classifyErrorStatus(err);
    return {
      ok: false,
      status,
      code: status === 504 ? 'MODEL_TIMEOUT' : status === 503 ? 'MODEL_UNAVAILABLE' : 'MODEL_GATEWAY_ERROR',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
