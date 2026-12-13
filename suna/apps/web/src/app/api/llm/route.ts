import { NextResponse } from 'next/server';
import {
  DEFAULT_RENDER_LLM_BASE_URL,
  invokeRenderChatCompletion,
  isZedModelAlias,
  resolveUpstreamModel,
  type ChatCompletionMessage,
} from '@/lib/llm/render-llm';

export const dynamic = 'force-dynamic';

// Canonical Render LLM upstream: https://server-llm-1.onrender.com (model: zed -> auto)
const RENDER_LLM_ORIGIN = DEFAULT_RENDER_LLM_BASE_URL || 'https://server-llm-1.onrender.com';

function normalizeMessages(body: Record<string, unknown>): ChatCompletionMessage[] {
  if (Array.isArray(body.messages) && body.messages.length > 0) {
    return body.messages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m): ChatCompletionMessage => ({
        role:
          m.role === 'system' || m.role === 'assistant'
            ? m.role
            : 'user',
        content: typeof m.content === 'string' ? m.content : String(m.content ?? ''),
      }))
      .filter((m) => m.content.trim().length > 0);
  }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  return prompt ? [{ role: 'user', content: prompt }] : [];
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body' }, { status: 400 });
  }

  const messages = normalizeMessages(body);
  if (messages.length === 0) {
    return NextResponse.json({ ok: false, error: 'At least one message or prompt is required' }, { status: 400 });
  }

  const requestedModel = body.model;
  const upstreamModel = resolveUpstreamModel(requestedModel);
  const clientModel = isZedModelAlias(requestedModel) ? 'zed' : String(requestedModel).trim();

  const result = await invokeRenderChatCompletion({
    messages,
    requestedModel: upstreamModel === 'auto' ? 'zed' : requestedModel,
    temperature: typeof body.temperature === 'number' ? body.temperature : undefined,
    max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : undefined,
  });

  if (!result.ok) {
    console.error('[API /api/llm] Upstream completion failed:', {
      renderOrigin: RENDER_LLM_ORIGIN,
      status: result.status,
      code: result.code,
      error: result.error,
    });
    return NextResponse.json(
      {
        ok: false,
        code: result.code,
        error: result.error,
      },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    id: result.id,
    model: clientModel,
    resolved_model: result.resolved_model || (upstreamModel === 'auto' ? 'auto' : upstreamModel),
    provider: result.provider,
    choices: result.choices,
    reply: result.reply,
    ...(result.usage ? { usage: result.usage } : {}),
  });
}
