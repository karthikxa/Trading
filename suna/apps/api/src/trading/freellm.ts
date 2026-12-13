/**
 * FreeLLMAPI — the free-tier model router.
 *
 * One OpenAI-compatible dispatch surface for the trading swarm and for the
 * /v1/models, /v1/chat/completions and /v1/messages gateway surfaces.
 * Primary route: Render LLM (`https://server-llm-1.onrender.com`, model `auto`,
 * UI/agent alias `zed`), with failover to keyed/keyless providers when configured.
 */

import { config } from '../config';
import { logger } from '../lib/logger';

export type FlmProviderId =
  | 'google'
  | 'groq'
  | 'cerebras'
  | 'mistral'
  | 'openrouter'
  | 'cohere'
  | 'nvidia'
  | 'huggingface'
  | 'cloudflare'
  | 'sambanova'
  | 'deepinfra'
  | 'together'
  | 'fireworks'
  | 'ai21'
  | 'lepton'
  | 'hyperbolic'
  | 'novita'
  | 'replicate'
  | 'perplexity'
  | 'github'
  | 'zhipu'
  | 'modelscope'
  | 'siliconflow'
  | 'qianfan'
  | 'hunyuan'
  | 'moonshot'
  | 'minimax'
  | 'zeroone'
  | 'baseten'
  | 'lambda'
  | 'scaleway'
  | 'upstage'
  | 'friendli'
  | 'pollinations'
  | 'remote'
  | 'local';

interface FlmProviderDef {
  id: FlmProviderId;
  name: string;
  baseUrl: string;
  envVar: string;
  /** True if this provider works without any API key */
  keyless?: boolean;
}

const DEFAULT_RENDER_LLM_URL = 'https://server-llm-1.onrender.com';

export const PROVIDERS: Record<FlmProviderId, FlmProviderDef> = {
  google: { id: 'google', name: 'Google AI Studio', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', envVar: 'GEMINI_API_KEY' },
  groq: { id: 'groq', name: 'Groq Cloud', baseUrl: 'https://api.groq.com/openai/v1', envVar: 'GROQ_API_KEY' },
  cerebras: { id: 'cerebras', name: 'Cerebras Cloud', baseUrl: 'https://api.cerebras.ai/v1', envVar: 'CEREBRAS_API_KEY' },
  mistral: { id: 'mistral', name: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1', envVar: 'MISTRAL_API_KEY' },
  openrouter: { id: 'openrouter', name: 'OpenRouter Free', baseUrl: 'https://openrouter.ai/api/v1', envVar: 'OPENROUTER_API_KEY' },
  cohere: { id: 'cohere', name: 'Cohere Trial', baseUrl: 'https://api.cohere.ai/compatibility/v1', envVar: 'COHERE_API_KEY' },
  nvidia: { id: 'nvidia', name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', envVar: 'NVIDIA_API_KEY' },
  huggingface: { id: 'huggingface', name: 'Hugging Face Inference', baseUrl: 'https://api-inference.huggingface.co/v1', envVar: 'HUGGINGFACE_API_KEY' },
  cloudflare: { id: 'cloudflare', name: 'Cloudflare Workers AI', baseUrl: 'https://api.cloudflare.com/client/v4/accounts/ai/v1', envVar: 'CLOUDFLARE_API_KEY' },
  sambanova: { id: 'sambanova', name: 'SambaNova Systems', baseUrl: 'https://api.sambanova.ai/v1', envVar: 'SAMBANOVA_API_KEY' },
  deepinfra: { id: 'deepinfra', name: 'DeepInfra', baseUrl: 'https://api.deepinfra.com/v1/openai', envVar: 'DEEPINFRA_API_KEY' },
  together: { id: 'together', name: 'Together AI', baseUrl: 'https://api.together.xyz/v1', envVar: 'TOGETHER_API_KEY' },
  fireworks: { id: 'fireworks', name: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', envVar: 'FIREWORKS_API_KEY' },
  ai21: { id: 'ai21', name: 'AI21 Labs', baseUrl: 'https://api.ai21.com/studio/v1', envVar: 'AI21_API_KEY' },
  lepton: { id: 'lepton', name: 'Lepton AI', baseUrl: 'https://api.lepton.ai/v1', envVar: 'LEPTON_API_KEY' },
  hyperbolic: { id: 'hyperbolic', name: 'Hyperbolic', baseUrl: 'https://api.hyperbolic.xyz/v1', envVar: 'HYPERBOLIC_API_KEY' },
  novita: { id: 'novita', name: 'Novita AI', baseUrl: 'https://api.novita.ai/v3/openai', envVar: 'NOVITA_API_KEY' },
  replicate: { id: 'replicate', name: 'Replicate', baseUrl: 'https://api.replicate.com/v1', envVar: 'REPLICATE_API_TOKEN' },
  perplexity: { id: 'perplexity', name: 'Perplexity AI', baseUrl: 'https://api.perplexity.ai', envVar: 'PERPLEXITY_API_KEY' },
  github: { id: 'github', name: 'GitHub Models', baseUrl: 'https://models.inference.ai.azure.com', envVar: 'GITHUB_TOKEN' },
  zhipu: { id: 'zhipu', name: 'Zhipu AI (GLM)', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', envVar: 'ZHIPU_API_KEY' },
  modelscope: { id: 'modelscope', name: 'ModelScope (Alibaba)', baseUrl: 'https://api-inference.modelscope.cn/v1', envVar: 'MODELSCOPE_API_KEY' },
  siliconflow: { id: 'siliconflow', name: 'SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', envVar: 'SILICONFLOW_API_KEY' },
  qianfan: { id: 'qianfan', name: 'Baidu Qianfan', baseUrl: 'https://qianfan.baidubce.com/v2', envVar: 'BAIDU_API_KEY' },
  hunyuan: { id: 'hunyuan', name: 'Tencent Hunyuan', baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1', envVar: 'HUNYUAN_SECRET_KEY' },
  moonshot: { id: 'moonshot', name: 'Moonshot AI', baseUrl: 'https://api.moonshot.cn/v1', envVar: 'MOONSHOT_API_KEY' },
  minimax: { id: 'minimax', name: 'MiniMax', baseUrl: 'https://api.minimax.chat/v1', envVar: 'MINIMAX_API_KEY' },
  zeroone: { id: 'zeroone', name: '01.AI', baseUrl: 'https://api.01.ai/v1', envVar: 'ZEROONE_API_KEY' },
  baseten: { id: 'baseten', name: 'Baseten', baseUrl: 'https://bridge.baseten.co/v1', envVar: 'BASETEN_API_KEY' },
  lambda: { id: 'lambda', name: 'Lambda Cloud', baseUrl: 'https://api.lambdalabs.com/v1', envVar: 'LAMBDA_API_KEY' },
  scaleway: { id: 'scaleway', name: 'Scaleway', baseUrl: 'https://api.scaleway.ai/v1', envVar: 'SCALEWAY_API_KEY' },
  upstage: { id: 'upstage', name: 'Upstage AI', baseUrl: 'https://api.upstage.ai/v1/solar', envVar: 'UPSTAGE_API_KEY' },
  friendli: { id: 'friendli', name: 'FriendliAI', baseUrl: 'https://inference.friendli.ai/v1', envVar: 'FRIENDLI_TOKEN' },
  /** Truly keyless — no API key required; secondary fallback */
  pollinations: { id: 'pollinations', name: 'Pollinations.AI', baseUrl: 'https://text.pollinations.ai/openai', envVar: '', keyless: true },
  /** Primary Render LLM upstream (`https://server-llm-1.onrender.com`, model `auto`) */
  remote: { id: 'remote', name: 'render-freellmapi', baseUrl: config.FLM_REMOTE_BASE_URL || DEFAULT_RENDER_LLM_URL, envVar: 'FLM_REMOTE_API_KEY', keyless: true },
  local: { id: 'local', name: 'Custom / Local', baseUrl: config.LOCAL_OPENAI_BASE_URL || 'http://localhost:11434/v1', envVar: 'LOCAL_OPENAI_BASE_URL' },
};

export interface FlmModelDef {
  /** Public FreeLLMAPI model id (what callers ask for). */
  id: string;
  /** Upstream model id sent to the provider. */
  upstreamId: string;
  provider: FlmProviderId;
  tier: 'reasoning' | 'fast' | 'coding' | 'multimodal';
  priority: number;
  /** True if this model requires no API key */
  keyless?: boolean;
}

export const FLM_MODELS: FlmModelDef[] = [
  // Primary Render LLM upstream (`zed` -> `auto` @ https://server-llm-1.onrender.com)
  { id: 'remote-default', upstreamId: 'auto', provider: 'remote', tier: 'fast', priority: 100, keyless: true },
  { id: 'zed', upstreamId: 'auto', provider: 'remote', tier: 'fast', priority: 99, keyless: true },
  { id: 'auto', upstreamId: 'auto', provider: 'remote', tier: 'fast', priority: 98, keyless: true },
  // Keyless fallback models
  { id: 'pollinations-mistral', upstreamId: 'mistral', provider: 'pollinations', tier: 'fast', priority: 11, keyless: true },
  { id: 'pollinations-openai', upstreamId: 'openai', provider: 'pollinations', tier: 'fast', priority: 10, keyless: true },
  { id: 'pollinations-deepseek', upstreamId: 'deepseek-reasoner', provider: 'pollinations', tier: 'reasoning', priority: 10, keyless: true },
  { id: 'pollinations-llama', upstreamId: 'llama', provider: 'pollinations', tier: 'fast', priority: 9, keyless: true },
  { id: 'pollinations-qwen', upstreamId: 'qwen', provider: 'pollinations', tier: 'fast', priority: 9, keyless: true },
  // Keyed models (enabled when env var is set)
  { id: 'gemini-2.5-flash', upstreamId: 'gemini-2.5-flash', provider: 'google', tier: 'fast', priority: 10 },
  { id: 'gemini-2.5-pro', upstreamId: 'gemini-2.5-pro', provider: 'google', tier: 'reasoning', priority: 9 },
  { id: 'llama-3.3-70b-versatile', upstreamId: 'llama-3.3-70b-versatile', provider: 'groq', tier: 'fast', priority: 10 },
  { id: 'deepseek-r1-distill-llama-70b', upstreamId: 'deepseek-r1-distill-llama-70b', provider: 'groq', tier: 'reasoning', priority: 9 },
  { id: 'cerebras-llama-3.3-70b', upstreamId: 'llama-3.3-70b', provider: 'cerebras', tier: 'fast', priority: 9 },
  { id: 'codestral-22b', upstreamId: 'codestral-latest', provider: 'mistral', tier: 'coding', priority: 8 },
  { id: 'pixtral-12b', upstreamId: 'pixtral-12b', provider: 'mistral', tier: 'multimodal', priority: 8 },
  { id: 'deepseek-r1-free', upstreamId: 'deepseek/deepseek-r1:free', provider: 'openrouter', tier: 'reasoning', priority: 7 },
  { id: 'qwen-2.5-coder-32b', upstreamId: 'Qwen2.5-72B-Instruct', provider: 'sambanova', tier: 'coding', priority: 8 },
  { id: 'command-r-plus', upstreamId: 'command-r-plus', provider: 'cohere', tier: 'reasoning', priority: 8 },
  { id: 'nvidia-llama-3.3-70b', upstreamId: 'meta/llama-3.3-70b-instruct', provider: 'nvidia', tier: 'fast', priority: 8 },
  { id: 'glm-4-flash', upstreamId: 'glm-4-flash', provider: 'zhipu', tier: 'fast', priority: 8 },
];

export interface FlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface FlmChatRequest {
  messages: FlmMessage[];
  /** Public FreeLLMAPI model id; `zed` / empty normalize to `auto`. */
  model?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface FlmAttempt {
  model: string;
  provider: string;
  status: number;
  latencyMs: number;
}

export interface FlmChatOk {
  ok: true;
  content: string;
  /** Public FreeLLMAPI id (`zed` when requested as `zed`/`auto`/empty). */
  model: string;
  /** Upstream model sent to the provider (`auto`). */
  resolvedModel: string;
  provider: string;
  providerName: string;
  latencyMs: number;
  attempts: FlmAttempt[];
  raw: unknown;
}

export interface FlmChatFail {
  ok: false;
  status: 502 | 503 | 504;
  error: string;
  attempts: FlmAttempt[];
}

export function normalizeModelAlias(model?: string | null): { publicModel: string; upstreamModel: string; isZedAlias: boolean } {
  const trimmed = (model || '').trim();
  const lower = trimmed.toLowerCase();
  if (!lower || lower === 'zed' || lower === 'auto' || lower === 'remote-default') {
    return { publicModel: 'zed', upstreamModel: 'auto', isZedAlias: true };
  }
  return { publicModel: trimmed, upstreamModel: trimmed, isZedAlias: false };
}

let remoteWarm = false;
let prewarmInFlight: Promise<void> | null = null;

export function getRemoteBaseUrl(): string {
  return (config.FLM_REMOTE_BASE_URL || DEFAULT_RENDER_LLM_URL).replace(/\/+$/, '');
}

/** Non-blocking `/v1/models` pre-warm so Render Free tier wakes cleanly. */
export function prewarmRenderLlm(): void {
  if (prewarmInFlight) return;
  const baseUrl = getRemoteBaseUrl();
  prewarmInFlight = fetch(`${baseUrl}/v1/models`, {
    method: 'GET',
    signal: AbortSignal.timeout(45_000),
  })
    .then((res) => {
      if (res.ok) remoteWarm = true;
    })
    .catch((err) => {
      logger.warn('[freellm] Render LLM pre-warm failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    })
    .finally(() => {
      prewarmInFlight = null;
    });
}

export function providerApiKey(providerId: FlmProviderId): string {
  const cfg = config as unknown as Record<string, unknown>;
  const flmKey = cfg[`FLM_${providerId.toUpperCase()}_API_KEY`];
  if (typeof flmKey === 'string' && flmKey) return flmKey;

  if (providerId === 'google') return config.GEMINI_API_KEY || config.GOOGLE_GENERATIVE_AI_API_KEY || config.FLM_GOOGLE_API_KEY || '';
  if (providerId === 'groq') return config.GROQ_API_KEY || config.FLM_GROQ_API_KEY || '';
  if (providerId === 'cerebras') return config.CEREBRAS_API_KEY || config.FLM_CEREBRAS_API_KEY || '';
  if (providerId === 'mistral') return config.MISTRAL_API_KEY || config.FLM_MISTRAL_API_KEY || '';
  if (providerId === 'openrouter') return config.OPENROUTER_API_KEY || config.FLM_OPENROUTER_API_KEY || '';
  if (providerId === 'sambanova') return config.SAMBANOVA_API_KEY || config.FLM_SAMBANOVA_API_KEY || '';
  if (providerId === 'nvidia') return config.NVIDIA_API_KEY || config.FLM_NVIDIA_API_KEY || '';
  if (providerId === 'cohere') return config.COHERE_API_KEY || config.FLM_COHERE_API_KEY || '';
  if (providerId === 'huggingface') return config.HUGGINGFACE_API_KEY || config.HF_TOKEN || '';
  if (providerId === 'cloudflare') return config.CLOUDFLARE_API_KEY || '';
  if (providerId === 'deepinfra') return config.DEEPINFRA_API_KEY || '';
  if (providerId === 'together') return config.TOGETHER_API_KEY || '';
  if (providerId === 'fireworks') return config.FIREWORKS_API_KEY || '';
  if (providerId === 'ai21') return config.AI21_API_KEY || '';
  if (providerId === 'lepton') return config.LEPTON_API_KEY || '';
  if (providerId === 'hyperbolic') return config.HYPERBOLIC_API_KEY || '';
  if (providerId === 'novita') return config.NOVITA_API_KEY || '';
  if (providerId === 'replicate') return config.REPLICATE_API_TOKEN || '';
  if (providerId === 'perplexity') return config.PERPLEXITY_API_KEY || '';
  if (providerId === 'github') return config.GITHUB_TOKEN || '';
  if (providerId === 'zhipu') return config.ZHIPU_API_KEY || '';
  if (providerId === 'modelscope') return config.MODELSCOPE_API_KEY || '';
  if (providerId === 'siliconflow') return config.SILICONFLOW_API_KEY || '';
  if (providerId === 'qianfan') return config.BAIDU_API_KEY || '';
  if (providerId === 'hunyuan') return config.HUNYUAN_SECRET_KEY || '';
  if (providerId === 'moonshot') return config.MOONSHOT_API_KEY || '';
  if (providerId === 'minimax') return config.MINIMAX_API_KEY || '';
  if (providerId === 'zeroone') return config.ZEROONE_API_KEY || '';
  if (providerId === 'baseten') return config.BASETEN_API_KEY || '';
  if (providerId === 'lambda') return config.LAMBDA_API_KEY || '';
  if (providerId === 'scaleway') return config.SCALEWAY_API_KEY || '';
  if (providerId === 'upstage') return config.UPSTAGE_API_KEY || '';
  if (providerId === 'friendli') return config.FRIENDLI_TOKEN || '';
  if (providerId === 'remote') return config.FLM_REMOTE_API_KEY || '';
  if (providerId === 'local') return config.LOCAL_OPENAI_BASE_URL || 'http://localhost:11434/v1';

  const plat = PROVIDERS[providerId];
  const envVal = plat?.envVar ? cfg[plat.envVar] : '';
  return typeof envVal === 'string' ? envVal : '';
}

export function enabledModels(): FlmModelDef[] {
  return FLM_MODELS.filter((m) => {
    if (m.provider === 'remote') return Boolean(getRemoteBaseUrl());
    if (m.keyless || PROVIDERS[m.provider]?.keyless) return true;
    return Boolean(providerApiKey(m.provider));
  });
}

function defaultChain(): FlmModelDef[] {
  const enabled = enabledModels();
  if (enabled.length > 0) {
    return [...enabled].sort((a, b) => b.priority - a.priority);
  }
  return [...FLM_MODELS].sort((a, b) => b.priority - a.priority);
}

function resolveChain(modelId: string | undefined): FlmModelDef[] {
  const chain = defaultChain();
  const alias = normalizeModelAlias(modelId);
  if (alias.isZedAlias) {
    // Prefer remote-default first, then remaining models (excluding duplicate remote aliases)
    const primary = chain.find((m) => m.id === 'remote-default') ?? chain[0];
    const rest = chain.filter((m) => m.provider !== 'remote');
    return primary ? [primary, ...rest] : rest;
  }
  const requested = FLM_MODELS.find((m) => m.id === alias.publicModel);
  if (!requested) return chain;
  const rest = chain.filter((m) => m.id !== requested.id && m.provider !== 'remote');
  const remotePrimary = chain.find((m) => m.id === 'remote-default');
  return remotePrimary && requested.provider !== 'remote'
    ? [requested, remotePrimary, ...rest]
    : [requested, ...rest];
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSig;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSig, externalSignal]);
  }
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort(externalSignal.reason);
  if (externalSignal.aborted) {
    ctrl.abort(externalSignal.reason);
  } else {
    externalSignal.addEventListener('abort', onAbort, { once: true });
    timeoutSig.addEventListener('abort', () => ctrl.abort(timeoutSig.reason), { once: true });
  }
  return ctrl.signal;
}

async function fetchRemoteWithRetry(
  bodyMessages: FlmMessage[],
  maxTokens: number,
  temperature: number,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const baseUrl = getRemoteBaseUrl();
  const key = providerApiKey('remote');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key) headers['authorization'] = `Bearer ${key}`;

  const payload = JSON.stringify({
    model: 'auto',
    messages: bodyMessages,
    max_tokens: Math.max(maxTokens, 320),
    temperature,
  });

  let lastRes: Response | null = null;
  // Bounded max 1 retry on 502/503/504
  for (let attempt = 0; attempt < 2; attempt++) {
    if (externalSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers,
      body: payload,
      signal: combineSignals(timeoutMs, externalSignal),
    });
    if (res.ok) {
      remoteWarm = true;
      return res;
    }
    lastRes = res;
    if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
      prewarmRenderLlm();
      continue;
    }
    return res;
  }
  return lastRes!;
}

async function dispatchOne(
  model: FlmModelDef,
  bodyMessages: FlmMessage[],
  maxTokens: number,
  temperature: number,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const provider = PROVIDERS[model.provider];
  const key = providerApiKey(model.provider);
  const flooredTokens = Math.max(maxTokens, 320);

  if (model.provider === 'remote') {
    const remoteTimeout = remoteWarm ? Math.min(timeoutMs, 30_000) : Math.max(timeoutMs, 45_000);
    return fetchRemoteWithRetry(bodyMessages, maxTokens, temperature, remoteTimeout, externalSignal);
  }

  if (model.provider === 'pollinations') {
    return fetch('https://text.pollinations.ai/openai/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: bodyMessages,
        model: model.upstreamId || 'openai-fast',
        seed: Math.floor(Math.random() * 1000000),
      }),
      signal: combineSignals(Math.min(timeoutMs, 25_000), externalSignal),
    });
  }

  return fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify({
      messages: bodyMessages,
      max_tokens: flooredTokens,
      temperature,
      stream: false,
      model: model.upstreamId,
    }),
    signal: combineSignals(timeoutMs, externalSignal),
  });
}

function shouldFailOver(status: number): boolean {
  return status === 401 || status === 402 || status === 403 || status === 408 || status === 429 || status >= 500;
}

/**
 * Run a chat completion through the provider chain.
 * Render LLM (`auto` / alias `zed`) runs first; upstream failures propagate cleanly.
 */
export async function chatComplete(req: FlmChatRequest): Promise<FlmChatOk | FlmChatFail> {
  const alias = normalizeModelAlias(req.model);
  const chain = resolveChain(req.model);
  const attempts: FlmAttempt[] = [];
  const maxTokens = req.maxTokens ?? 700;
  const temperature = req.temperature ?? 0.3;
  const baseTimeout = req.timeoutMs ?? (remoteWarm ? 30_000 : 45_000);

  for (const model of chain) {
    if (req.signal?.aborted) {
      return {
        ok: false,
        status: 503,
        error: 'Request aborted before upstream completion.',
        attempts,
      };
    }

    const started = Date.now();
    let res: Response;
    try {
      res = await dispatchOne(model, req.messages, maxTokens, temperature, baseTimeout, req.signal);
    } catch (err) {
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.message.toLowerCase().includes('timeout'));
      const isAbort = err instanceof Error && err.name === 'AbortError' && req.signal?.aborted;
      attempts.push({ model: model.id, provider: model.provider, status: isTimeout ? 504 : 502, latencyMs: Date.now() - started });
      if (isAbort) {
        return { ok: false, status: 503, error: 'Turn cancelled.', attempts };
      }
      continue;
    }

    attempts.push({ model: model.id, provider: model.provider, status: res.status, latencyMs: Date.now() - started });
    if (!res.ok) {
      if (shouldFailOver(res.status)) continue;
      const errText = await res.text().catch(() => '');
      const status: 502 | 503 | 504 = res.status === 504 ? 504 : res.status === 503 ? 503 : 502;
      return { ok: false, status, error: `${model.id}: HTTP ${res.status} ${errText.slice(0, 240)}`, attempts };
    }

    const json = (await res.json().catch(() => null)) as
      | { choices?: Array<{ message?: { content?: string } }>; model?: string; provider?: string }
      | null;
    const content = json?.choices?.[0]?.message?.content?.trim() ?? '';
    if (!content) continue;

    return {
      ok: true,
      content,
      model: alias.isZedAlias ? 'zed' : model.id,
      resolvedModel: model.provider === 'remote' ? 'auto' : model.upstreamId,
      provider: model.provider,
      providerName: model.provider === 'remote' ? 'render-freellmapi' : PROVIDERS[model.provider].name,
      latencyMs: attempts[attempts.length - 1].latencyMs,
      attempts,
      raw: json,
    };
  }

  const lastStatus = attempts[attempts.length - 1]?.status ?? 503;
  const failStatus: 502 | 503 | 504 = lastStatus === 504 ? 504 : lastStatus === 502 ? 502 : 503;
  return {
    ok: false,
    status: failStatus,
    error: 'Upstream LLM provider unavailable (all chain attempts failed)',
    attempts,
  };
}
