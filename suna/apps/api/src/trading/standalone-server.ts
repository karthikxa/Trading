/**
 * Standalone FreeLLMAPI & Trading Server — Zero-dependency pure Node.js HTTP server.
 *
 * Runs on http://127.0.0.1:8008 without requiring PostgreSQL, Supabase, or Bun.
 * Delegates all trading/bot/room/session endpoints to `trading-server-module.ts`
 * and routes LLM completions primarily through Render LLM (`https://server-llm-1.onrender.com`,
 * model `auto`, UI/agent alias `zed`).
 */

import http from 'node:http';
import url from 'node:url';
// @ts-expect-error Node --experimental-strip-types requires explicit .ts extension
import { handleTradingRequest, runProactiveScheduler, type LlmDispatchResult } from './trading-server-module.ts';

function normalizeUpstreamModel(model?: string): string {
  const m = (model || '').trim();
  return !m || m.toLowerCase() === 'zed' ? 'auto' : m;
}

function normalizePublicModel(model?: string): string {
  const m = (model || '').trim();
  return !m || m.toLowerCase() === 'auto' ? 'zed' : m;
}

function readEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.['env']?.[key] ?? '';
}

// Dev-only process. The lean entrypoint (lean-server.ts) is the single
// production API process. Fail closed if this file is ever started on Render.
if (readEnv('NODE_ENV') === 'production' || readEnv('RENDER') === 'true') {
  throw new Error(
    'standalone-server.ts refuses to start in production. Use lean-server.ts instead.',
  );
}

/** The OpenAI-compatible chat surface needs a master bearer even in dev. */
function isMasterAuthorized(req: http.IncomingMessage): boolean {
  const masterKey = readEnv('FLM_MASTER_KEY');
  if (!masterKey) return false;
  const authz = String(req.headers.authorization || '');
  return authz.startsWith('Bearer ') && authz.slice(7).trim() === masterKey;
}

function logLine(level: 'info' | 'warn' | 'error', message: string): void {
  const proc = (globalThis as { process?: { stdout?: { write: (s: string) => void }; stderr?: { write: (s: string) => void } } }).process;
  const line = `[StandaloneServer] [${level.toUpperCase()}] ${message}\n`;
  if (level === 'error' || level === 'warn') proc?.stderr?.write(line);
  else proc?.stdout?.write(line);
}

const PORT = Number(readEnv('PORT') || readEnv('FLM_PORT') || 8008);
const DEFAULT_RENDER_LLM_URL = 'https://server-llm-1.onrender.com';

function getRemoteBaseUrl(): string {
  return (readEnv('FLM_REMOTE_BASE_URL') || DEFAULT_RENDER_LLM_URL).replace(/\/+$/, '');
}

export interface ProviderDef {
  id: string;
  name: string;
  baseUrl: string;
  envVar: string;
  keyless?: boolean;
  signupUrl?: string;
  description: string;
}

export const PROVIDERS: Record<string, ProviderDef> = {
  remote: {
    id: 'remote',
    name: 'render-freellmapi',
    baseUrl: getRemoteBaseUrl(),
    envVar: 'FLM_REMOTE_API_KEY',
    keyless: true,
    description: 'Primary Render FreeLLMAPI upstream (model auto / alias zed)',
  },
  pollinations: {
    id: 'pollinations',
    name: 'Pollinations.AI',
    baseUrl: 'https://text.pollinations.ai',
    envVar: '',
    keyless: true,
    signupUrl: 'https://pollinations.ai',
    description: 'Keyless secondary AI fallback',
  },
  groq: {
    id: 'groq',
    name: 'Groq Cloud',
    baseUrl: 'https://api.groq.com/openai/v1',
    envVar: 'GROQ_API_KEY',
    signupUrl: 'https://console.groq.com/keys',
    description: 'Ultra-fast LPU inference (Llama 3.3 70B, DeepSeek R1 Distill)',
  },
  google: {
    id: 'google',
    name: 'Google AI Studio',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    envVar: 'GEMINI_API_KEY',
    signupUrl: 'https://aistudio.google.com/app/apikey',
    description: 'Gemini 2.5 Flash & Pro',
  },
  cerebras: {
    id: 'cerebras',
    name: 'Cerebras Cloud',
    baseUrl: 'https://api.cerebras.ai/v1',
    envVar: 'CEREBRAS_API_KEY',
    signupUrl: 'https://cloud.cerebras.ai',
    description: 'Wafer-scale Llama 3.3 inference',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    envVar: 'MISTRAL_API_KEY',
    signupUrl: 'https://console.mistral.ai/api-keys',
    description: 'Codestral 22B, Pixtral 12B, and Mistral Small',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter Free',
    baseUrl: 'https://openrouter.ai/api/v1',
    envVar: 'OPENROUTER_API_KEY',
    signupUrl: 'https://openrouter.ai/keys',
    description: 'Aggregator with :free models',
  },
  sambanova: {
    id: 'sambanova',
    name: 'SambaNova Systems',
    baseUrl: 'https://api.sambanova.ai/v1',
    envVar: 'SAMBANOVA_API_KEY',
    signupUrl: 'https://cloud.sambanova.ai',
    description: 'Qwen 2.5 Coder and Llama 3.3',
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    envVar: 'NVIDIA_API_KEY',
    signupUrl: 'https://build.nvidia.com/settings/api-keys',
    description: 'NVIDIA NIM developer credits',
  },
  cohere: {
    id: 'cohere',
    name: 'Cohere Trial',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    envVar: 'COHERE_API_KEY',
    signupUrl: 'https://dashboard.cohere.com/api-keys',
    description: 'Command R+ enterprise trial key',
  },
  local: {
    id: 'local',
    name: 'Local Ollama / vLLM',
    baseUrl: readEnv('LOCAL_OPENAI_BASE_URL') || 'http://localhost:11434/v1',
    envVar: '',
    keyless: true,
    description: 'Self-hosted offline private models',
  },
};

export interface ModelItem {
  id: string;
  name: string;
  provider: string;
  upstreamId: string;
  keyless: boolean;
  tier: 'fast' | 'reasoning' | 'coding' | 'multimodal';
  description: string;
}

export const MODELS: ModelItem[] = [
  {
    id: 'zed',
    name: 'Zed Render Auto Router',
    provider: 'remote',
    upstreamId: 'auto',
    keyless: true,
    tier: 'fast',
    description: 'Primary Render LLM upstream (model auto aliased as zed)',
  },
  {
    id: 'auto',
    name: 'Auto Free Router (Render LLM)',
    provider: 'remote',
    upstreamId: 'auto',
    keyless: true,
    tier: 'fast',
    description: 'Auto-selects optimal free model via Render LLM',
  },
  {
    id: 'remote-default',
    name: 'Render LLM Remote Default',
    provider: 'remote',
    upstreamId: 'auto',
    keyless: true,
    tier: 'fast',
    description: 'Primary Render LLM endpoint',
  },
  {
    id: 'pollinations-openai',
    name: 'OpenAI GPT-4o (Pollinations)',
    provider: 'pollinations',
    upstreamId: 'openai-fast',
    keyless: true,
    tier: 'fast',
    description: 'Fast OpenAI model via Pollinations fallback',
  },
  {
    id: 'pollinations-mistral',
    name: 'Mistral (Pollinations)',
    provider: 'pollinations',
    upstreamId: 'mistral',
    keyless: true,
    tier: 'fast',
    description: 'Mistral via Pollinations fallback',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    provider: 'google',
    upstreamId: 'gemini-2.5-flash',
    keyless: false,
    tier: 'fast',
    description: 'Google AI Studio free tier',
  },
  {
    id: 'llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B Versatile',
    provider: 'groq',
    upstreamId: 'llama-3.3-70b-versatile',
    keyless: false,
    tier: 'fast',
    description: 'Groq Cloud free tier',
  },
  {
    id: 'cerebras-llama-3.3-70b',
    name: 'Cerebras Llama 3.3 70B',
    provider: 'cerebras',
    upstreamId: 'llama-3.3-70b',
    keyless: false,
    tier: 'fast',
    description: 'Cerebras Cloud free tier',
  },
  {
    id: 'codestral-22b',
    name: 'Codestral 22B',
    provider: 'mistral',
    upstreamId: 'codestral-latest',
    keyless: false,
    tier: 'coding',
    description: 'Mistral AI free coding tier',
  },
  {
    id: 'deepseek-r1-free',
    name: 'DeepSeek R1 (:free)',
    provider: 'openrouter',
    upstreamId: 'deepseek/deepseek-r1:free',
    keyless: false,
    tier: 'reasoning',
    description: 'OpenRouter Free DeepSeek R1 reasoning',
  },
];

let remoteWarm = false;
let prewarmPromise: Promise<void> | null = null;

function prewarmRenderLlm(): void {
  if (prewarmPromise) return;
  const baseUrl = getRemoteBaseUrl();
  prewarmPromise = fetch(`${baseUrl}/v1/models`, {
    method: 'GET',
    signal: AbortSignal.timeout(45_000),
  })
    .then((res) => {
      if (res.ok) remoteWarm = true;
    })
    .catch((err) => {
      logLine('warn', `Render LLM pre-warm failed: ${err instanceof Error ? err.message : String(err)}`);
    })
    .finally(() => {
      prewarmPromise = null;
    });
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSig;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSig, externalSignal]);
  }
  const ctrl = new AbortController();
  if (externalSignal.aborted) ctrl.abort(externalSignal.reason);
  else {
    externalSignal.addEventListener('abort', () => ctrl.abort(externalSignal.reason), { once: true });
    timeoutSig.addEventListener('abort', () => ctrl.abort(timeoutSig.reason), { once: true });
  }
  return ctrl.signal;
}

function resolveApiKey(providerId: string, reqAuthHeader?: string): string {
  if (reqAuthHeader && reqAuthHeader.startsWith('Bearer ')) {
    const token = reqAuthHeader.slice(7).trim();
    if (token && token !== 'flm_sk_live_free_gateway_9921' && !token.startsWith('mock_')) {
      return token;
    }
  }
  if (providerId === 'remote') return readEnv('FLM_REMOTE_API_KEY');
  if (providerId === 'google') return readEnv('GEMINI_API_KEY') || readEnv('GOOGLE_GENERATIVE_AI_API_KEY');
  if (providerId === 'groq') return readEnv('GROQ_API_KEY');
  if (providerId === 'cerebras') return readEnv('CEREBRAS_API_KEY');
  if (providerId === 'mistral') return readEnv('MISTRAL_API_KEY');
  if (providerId === 'openrouter') return readEnv('OPENROUTER_API_KEY');
  if (providerId === 'sambanova') return readEnv('SAMBANOVA_API_KEY');
  if (providerId === 'nvidia') return readEnv('NVIDIA_API_KEY');
  if (providerId === 'cohere') return readEnv('COHERE_API_KEY');
  return '';
}

async function dispatchLlmCall(
  modelId: string,
  messages: Array<{ role: string; content: string }>,
  apiKey?: string,
  maxTokens = 800,
  temperature = 0.35,
  signal?: AbortSignal,
): Promise<LlmDispatchResult> {
  const started = Date.now();
  const upstreamModel = normalizeUpstreamModel(modelId);
  const publicModel = normalizePublicModel(modelId);
  const isDefaultAlias = upstreamModel === 'auto';
  const mDef = MODELS.find((m) => m.id === modelId) || MODELS[0];
  const pDef = PROVIDERS[mDef.provider] || PROVIDERS.remote;
  const key = apiKey || resolveApiKey(mDef.provider);

  // 1. Primary: Render LLM (`https://server-llm-1.onrender.com`, model `auto`)
  const renderBase = getRemoteBaseUrl();
  const renderTimeoutMs = remoteWarm ? 30_000 : 45_000;
  const renderKey = readEnv('FLM_REMOTE_API_KEY');
  const renderHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  if (renderKey) renderHeaders['Authorization'] = `Bearer ${renderKey}`;

  let lastUpstreamStatus: 502 | 503 | 504 = 503;
  let lastError = '';

  if (isDefaultAlias || mDef.provider === 'remote') {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) {
        return {
          ok: false,
          content: '',
          provider: 'render-freellmapi',
          model: publicModel,
          resolved_model: 'auto',
          status: 503,
          latencyMs: Date.now() - started,
          error: 'Turn cancelled.',
        };
      }
      try {
        const renderRes = await fetch(`${renderBase}/v1/chat/completions`, {
          method: 'POST',
          headers: renderHeaders,
          body: JSON.stringify({
            model: 'auto',
            messages,
            max_tokens: Math.max(maxTokens, 320),
            temperature,
          }),
          signal: combineSignals(renderTimeoutMs, signal),
        });
        if (renderRes.ok) {
          remoteWarm = true;
          const data = (await renderRes.json().catch(() => null)) as {
            choices?: Array<{ message?: { content?: string } }>;
            model?: string;
          } | null;
          const text = data?.choices?.[0]?.message?.content?.trim();
          if (text) {
            return {
              ok: true,
              content: text,
              model: publicModel,
              resolved_model: 'auto',
              provider: 'render-freellmapi',
              latencyMs: Date.now() - started,
            };
          }
          lastUpstreamStatus = 502;
          lastError = 'Render LLM returned empty content.';
        } else {
          const errSnippet = (await renderRes.text().catch(() => '')).slice(0, 160);
          lastUpstreamStatus = renderRes.status === 504 ? 504 : renderRes.status === 503 ? 503 : 502;
          lastError = `Render LLM HTTP ${renderRes.status}${errSnippet ? `: ${errSnippet}` : ''}`;
          logLine('warn', lastError);
          if ((renderRes.status === 502 || renderRes.status === 503 || renderRes.status === 504) && attempt === 0) {
            prewarmRenderLlm();
            continue;
          }
        }
      } catch (err) {
        if (signal?.aborted) {
          return {
            ok: false,
            content: '',
            provider: 'render-freellmapi',
            model: publicModel,
            resolved_model: 'auto',
            status: 503,
            latencyMs: Date.now() - started,
            error: 'Turn cancelled.',
          };
        }
        const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.message.toLowerCase().includes('timeout'));
        lastUpstreamStatus = isTimeout ? 504 : 502;
        lastError = `Render LLM request failed: ${err instanceof Error ? err.message : String(err)}`;
        logLine('warn', lastError);
        if (attempt === 0) {
          prewarmRenderLlm();
          continue;
        }
      }
      break;
    }
  }

  // 2. Keyed upstream call when explicitly configured
  if (key && pDef && pDef.id !== 'remote' && pDef.id !== 'pollinations' && pDef.baseUrl) {
    try {
      const res = await fetch(`${pDef.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
          ...(mDef.provider === 'openrouter' ? { 'HTTP-Referer': 'http://127.0.0.1:8008', 'X-Title': 'FreeLLMAPI' } : {}),
        },
        body: JSON.stringify({
          model: mDef.upstreamId,
          messages,
          max_tokens: maxTokens,
          temperature,
        }),
        signal: combineSignals(25_000, signal),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }> } | null;
        const reply = json?.choices?.[0]?.message?.content?.trim();
        if (reply) {
          return {
            ok: true,
            content: reply,
            model: publicModel,
            resolved_model: mDef.upstreamId,
            provider: pDef.name,
            latencyMs: Date.now() - started,
          };
        }
      }
    } catch (err) {
      logLine('warn', `Upstream ${pDef.name} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 3. Keyless Pollinations fallback (no 45s sleep)
  if (!signal?.aborted && (mDef.provider === 'pollinations' || mDef.keyless)) {
    try {
      const pollRes = await fetch('https://text.pollinations.ai/openai/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages,
          model: 'openai-fast',
          seed: Math.floor(Math.random() * 1000000),
        }),
        signal: combineSignals(20_000, signal),
      });
      if (pollRes.ok) {
        const data = (await pollRes.json().catch(() => null)) as { choices?: Array<{ message?: { content?: string } }> } | null;
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            ok: true,
            content: text,
            model: publicModel,
            resolved_model: isDefaultAlias ? 'auto' : 'openai-fast',
            provider: 'Pollinations.AI',
            latencyMs: Date.now() - started,
          };
        }
      }
    } catch (err) {
      logLine('warn', `Pollinations fallback error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Never emit fake 200 stub replies — propagate explicit 502/503/504 failure
  return {
    ok: false,
    content: '',
    status: lastUpstreamStatus,
    error: lastError || `Upstream LLM provider unavailable for model ${publicModel}.`,
    model: publicModel,
    resolved_model: isDefaultAlias ? 'auto' : mDef.upstreamId,
    provider: pDef.name,
    latencyMs: Date.now() - started,
  };
}

function setCorsHeaders(res: http.ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Max-Age', '86400');
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url || '/', true);
  const pathname = parsedUrl.pathname || '/';

  const LLM_AUTH_PATHS = new Set(['/v1/chat/completions', '/v1/messages', '/v1/test']);
  if (LLM_AUTH_PATHS.has(pathname) && !isMasterAuthorized(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error: {
          message:
            'unauthorized: set FLM_MASTER_KEY and send Authorization: Bearer <key>',
        },
      }),
    );
    return;
  }

  let rawBody = '';
  if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT' || req.method === 'DELETE') {
    rawBody = await new Promise<string>((resolve) => {
      let b = '';
      req.on('data', (chunk) => {
        b += chunk;
        if (b.length > 10 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => resolve(b));
      req.on('error', () => resolve(''));
    });
  }

  const handled = await handleTradingRequest(req, res, pathname, parsedUrl, rawBody, dispatchLlmCall);
  if (handled) return;

  if (pathname === '/' || pathname === '/health' || pathname === '/v1/health') {
    const keylessCount = MODELS.filter((m) => m.keyless).length;
    const keyedCount = MODELS.filter((m) => !m.keyless).length;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        service: 'kortix-api',
        mode: 'trading-standalone',
        status: 'ok',
        model: 'zed',
        resolved_model: 'auto',
        keylessCount,
        keyedCount,
        uptime: process.uptime(),
      }),
    );
    return;
  }

  if (pathname === '/v1/models') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        object: 'list',
        data: MODELS.map((m) => ({
          id: m.id,
          object: 'model',
          created: 1710000000,
          owned_by: m.provider === 'remote' ? 'render-freellmapi' : m.provider,
          permission: [],
          root: m.id,
          parent: null,
          freellmapi: {
            name: m.name,
            provider: m.provider,
            upstream_id: m.upstreamId,
            keyless: m.keyless,
            tier: m.tier,
            description: m.description,
          },
        })),
      }),
    );
    return;
  }

  if (pathname === '/v1/test') {
    const modelParam = (parsedUrl.query.model as string) || 'zed';
    const promptParam = (parsedUrl.query.prompt as string) || 'Hello! Say a one-sentence trading tip.';
    const result = await dispatchLlmCall(
      modelParam,
      [{ role: 'user', content: promptParam }],
      resolveApiKey(modelParam, req.headers.authorization),
    );
    res.writeHead(result.ok ? 200 : result.status || 502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result, null, 2));
    return;
  }

  if (pathname === '/v1/chat/completions' && req.method === 'POST') {
    try {
      const body = JSON.parse(rawBody || '{}') as {
        model?: unknown;
        messages?: Array<{ role: string; content: string }>;
        max_tokens?: unknown;
        temperature?: unknown;
        stream?: unknown;
        apiKey?: unknown;
      };
      const modelId = typeof body.model === 'string' ? body.model : 'zed';
      const messages = Array.isArray(body.messages) ? body.messages : [{ role: 'user', content: 'Hello' }];
      const maxTokens = typeof body.max_tokens === 'number' ? body.max_tokens : 800;
      const temperature = typeof body.temperature === 'number' ? body.temperature : 0.35;
      const stream = body.stream === true;
      const apiKey = typeof body.apiKey === 'string' ? body.apiKey : resolveApiKey(modelId, req.headers.authorization);

      const result = await dispatchLlmCall(modelId, messages, apiKey, maxTokens, temperature);
      if (!result.ok || !result.content) {
        res.writeHead(result.status || 502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: result.error || 'Upstream provider failed' } }));
        return;
      }

      const created = Math.floor(Date.now() / 1000);
      if (stream) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const chunks = result.content.split(/(\s+)/).filter(Boolean);
        for (const piece of chunks) {
          res.write(
            `data: ${JSON.stringify({
              id: `chatcmpl-flm-${created}`,
              object: 'chat.completion.chunk',
              created,
              model: result.model,
              resolved_model: result.resolved_model || 'auto',
              choices: [{ index: 0, delta: { content: piece }, finish_reason: null }],
            })}\n\n`,
          );
        }
        res.write(
          `data: ${JSON.stringify({
            id: `chatcmpl-flm-${created}`,
            object: 'chat.completion.chunk',
            created,
            model: result.model,
            resolved_model: result.resolved_model || 'auto',
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          })}\n\n`,
        );
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: `chatcmpl-flm-${created}`,
          object: 'chat.completion',
          created,
          model: result.model,
          resolved_model: result.resolved_model || 'auto',
          provider: result.provider,
          reply: result.content,
          choices: [{ index: 0, message: { role: 'assistant', content: result.content }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
          freellmapi: {
            provider: result.provider,
            resolved_model: result.resolved_model || 'auto',
            latency_ms: result.latencyMs,
          },
        }),
      );
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: `Invalid JSON body: ${err instanceof Error ? err.message : String(err)}` } }));
    }
    return;
  }

  if (pathname === '/v1/messages' && req.method === 'POST') {
    try {
      const body = JSON.parse(rawBody || '{}') as {
        model?: unknown;
        messages?: Array<{ role?: string; content?: unknown }>;
      };
      const modelId = typeof body.model === 'string' ? body.model : 'zed';
      const msgs = Array.isArray(body.messages) ? body.messages : [];
      const normalized = msgs.map((m) => ({
        role: m.role || 'user',
        content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
      }));

      const result = await dispatchLlmCall(modelId, normalized);
      if (!result.ok || !result.content) {
        res.writeHead(result.status || 502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ type: 'error', error: { message: result.error || 'Upstream provider failed' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: `msg-${Date.now()}`,
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: result.content }],
          model: result.model,
          resolved_model: result.resolved_model || 'auto',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 25 },
        }),
      );
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  logLine('warn', `404 Not Found: ${req.method} ${req.url || ''}`);
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: `Endpoint not found. Visit http://127.0.0.1:${PORT}/ for status.` }));
});

const proactiveTimer = setInterval(() => {
  void runProactiveScheduler(dispatchLlmCall).catch((error) => {
    logLine('error', `ProactiveScheduler cycle failed: ${error instanceof Error ? error.message : String(error)}`);
  });
}, 15_000);
proactiveTimer.unref?.();

process.on('uncaughtException', (err) => {
  logLine('error', `uncaughtException (kept alive): ${err?.message || String(err)}`);
});

process.on('unhandledRejection', (reason) => {
  logLine('error', `unhandledRejection (kept alive): ${String(reason)}`);
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 50_000;
server.on('clientError', (_err, socket) => {
  if (socket.writable && !socket.destroyed) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  }
});

prewarmRenderLlm();

server.listen(PORT, '127.0.0.1', () => {
  logLine('info', `Trading & FreeLLMAPI Standalone Server listening on http://127.0.0.1:${PORT}/ (Render LLM: ${getRemoteBaseUrl()})`);
});
