import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_RENDER_LLM_BASE_URL,
  getLocalApiBaseUrl,
  invokeRenderChatCompletion,
  openRenderChatCompletionStream,
  isZedModelAlias,
  resolveUpstreamModel,
  type ChatCompletionMessage,
} from '@/lib/llm/render-llm';
import { resolveAuthenticatedCaller } from '@/lib/auth/caller';

export const dynamic = 'force-dynamic';

// Canonical Render LLM upstream: https://server-llm-1.onrender.com (zed -> auto)
const RENDER_LLM_ORIGIN = DEFAULT_RENDER_LLM_BASE_URL || 'https://server-llm-1.onrender.com';

const SUPABASE_URL = process.env.SUPABASE_SERVER_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

function getSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false },
  });
}

async function ensureDbRecord(
  projectId: string,
  sessionId: string,
  agentId: string,
  agentName: string,
  prompt: string,
  reply: string,
) {
  try {
    const supabase = getSupabase();
    if (!supabase) return;
    const now = new Date();
    await supabase.from('bot_messages').insert([
      {
        project_id: projectId,
        session_id: sessionId,
        agent_id: agentId,
        agent_name: agentName,
        sender: 'user',
        content: prompt,
        created_at: now.toISOString(),
      },
      {
        project_id: projectId,
        session_id: sessionId,
        agent_id: agentId,
        agent_name: agentName,
        sender: 'agent',
        content: reply,
        created_at: new Date(now.getTime() + 100).toISOString(),
      },
    ]);
  } catch {
    // Non-blocking message persistence
  }
}

function buildTradingContextPrompt(context: unknown): string {
  if (!context || typeof context !== 'object') return '';
  try {
    const serialized = JSON.stringify(context);
    if (!serialized || serialized.length > 120_000) return '';
    return `\n\n[UNIFIED_TRADING_CONTEXT]\nThe following is the latest dashboard snapshot captured immediately before this message. Treat it as read-only factual context. Do not invent missing values. Never place, modify, or cancel an order without an explicit user confirmation through the dashboard approval flow.\n${serialized}\n[/UNIFIED_TRADING_CONTEXT]`;
  } catch {
    return '';
  }
}

function normalizeHistory(history: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(history)) return [];
  return history.slice(-12).flatMap((entry: Record<string, unknown>) => {
    const content = typeof entry?.content === 'string' ? entry.content.trim() : '';
    if (!content) return [];
    return [{ role: entry.sender === 'agent' || entry.role === 'assistant' ? 'assistant' : 'user', content }];
  });
}

/**
 * Chat handler: routes to `:8008` (`/v1/trading/chat`) with caller scoping,
 * falling back directly to the Render LLM server (`https://server-llm-1.onrender.com/v1/chat/completions`,
 * mapping `zed` -> `auto`). Never returns mock or stubbed completions.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const agentId = typeof body.agentId === 'string' && body.agentId.trim() ? body.agentId.trim() : 'portfolio_manager';
  const agentName = typeof body.agentName === 'string' && body.agentName.trim() ? body.agentName.trim() : 'Portfolio Manager';
  const projectId =
    typeof body.projectId === 'string' && body.projectId.trim()
      ? body.projectId.trim()
      : 'b0000000-0000-0000-0000-000000000001';
  const sessionId =
    typeof body.sessionId === 'string' && body.sessionId.trim()
      ? body.sessionId.trim()
      : `session-${agentId}`;
  const stream = body.stream !== false;
  const hopCount = typeof body.hopCount === 'number' ? body.hopCount : 0;
  const requestedModel = body.model;
  const customDirectives = typeof body.directives === 'string' ? body.directives.trim() : '';
  const requestedMaxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.max(64, Math.min(900, Math.round(body.max_tokens)))
      : typeof body.maxTokens === 'number' && Number.isFinite(body.maxTokens)
        ? Math.max(64, Math.min(900, Math.round(body.maxTokens)))
        : (() => {
            const words = prompt.split(/\s+/).filter(Boolean).length;
            if (/(explain|detailed|full|strategy|compare|plan|pine|script|code)/i.test(prompt)) return 650;
            if (words <= 6) return 160;
            return 320;
          })();

  if (!prompt) {
    return NextResponse.json({ ok: false, error: 'Empty prompt' }, { status: 400 });
  }

  const normalizedHistory = normalizeHistory(body.history);
  const caller = await resolveAuthenticatedCaller(req).catch(() => null);
  const apiBase = getLocalApiBaseUrl();

  let replyText = '';
  let clientModel = isZedModelAlias(requestedModel) ? 'zed' : String(requestedModel).trim();
  let resolvedModel = resolveUpstreamModel(requestedModel);
  let providerName = 'render-freellmapi';

  // 1. Try canonical `:8008` trading chat gateway first (skip when customDirectives is set so Chart Agent keeps full candle context & dynamic max_tokens)
  if (!customDirectives) try {
    const forwardHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const authHeader = req.headers.get('authorization');
    if (authHeader) forwardHeaders.Authorization = authHeader;
    const cookieHeader = req.headers.get('cookie');
    if (cookieHeader) forwardHeaders.Cookie = cookieHeader;
    if (caller?.userId) {
      forwardHeaders['x-kortix-caller-id'] = caller.userId;
    } else if (req.headers.get('x-kortix-caller-id')) {
      forwardHeaders['x-kortix-caller-id'] = req.headers.get('x-kortix-caller-id')!;
    }

    const chatRes = await fetch(`${apiBase}/v1/trading/chat`, {
      method: 'POST',
      headers: forwardHeaders,
      body: JSON.stringify({
        agentId,
        agentName,
        message: prompt,
        history: normalizedHistory,
        hopCount,
        tradingContext: body.tradingContext,
        projectId,
        sessionId,
        model: clientModel,
      }),
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store',
    });

    if (chatRes.ok) {
      const data = (await chatRes.json().catch(() => null)) as Record<string, unknown> | null;
      const text = typeof data?.reply === 'string' ? data.reply.trim() : '';
      if (text) {
        replyText = text;
        if (typeof data?.model === 'string' && data.model.trim()) {
          clientModel = isZedModelAlias(data.model) ? 'zed' : data.model.trim();
        }
        if (typeof data?.resolved_model === 'string' && data.resolved_model.trim()) {
          resolvedModel = data.resolved_model.trim();
        }
        if (typeof data?.provider === 'string' && data.provider.trim()) {
          providerName = data.provider.trim();
        }
      }
    }
  } catch {
    // Fall through to direct Render LLM invocation
  }

  // 2. Direct Render LLM invocation (zed -> auto @ https://server-llm-1.onrender.com)
  if (!replyText) {
    const messages: ChatCompletionMessage[] = [
      {
        role: 'system',
        content: `You are ${agentName}, an institutional trading desk bot. Be direct and concise — answer in 1-4 short lines or tight bullets unless the user explicitly asks for detail. No filler intros or disclaimers.${customDirectives ? `\n\n${customDirectives}` : ''}${buildTradingContextPrompt(body.tradingContext)}`,
      },
      ...normalizedHistory,
      { role: 'user', content: prompt },
    ];

    // Forward the upstream token stream instead of waiting for a completed
    // answer and emitting it as one fake delta. This path is used for chart
    // directives as well as any request that bypasses the local gateway.
    if (stream) {
      const upstream = await openRenderChatCompletionStream({
        messages,
        requestedModel: requestedModel ?? 'zed',
        max_tokens: requestedMaxTokens,
      });
      if (upstream.ok) {
        const messageId = `msg_${Date.now()}`;
        const encoder = new TextEncoder();
        const reader = upstream.response.body!.getReader();
        const readable = new ReadableStream({
          async start(controller) {
            let buffer = '';
            let accumulated = '';
            const decoder = new TextDecoder();
            const emit = (event: string, data: unknown) => {
              controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
            };
            const consumeLine = (line: string) => {
              if (!line.startsWith('data:')) return;
              const raw = line.slice(5).trim();
              if (!raw || raw === '[DONE]') return;
              try {
                const packet = JSON.parse(raw) as Record<string, any>;
                const rawDelta = packet.choices?.[0]?.delta?.content ?? packet.choices?.[0]?.text ?? '';
                const delta = Array.isArray(rawDelta)
                  ? rawDelta.map((part: any) => typeof part === 'string' ? part : String(part?.text ?? '')).join('')
                  : rawDelta;
                if (typeof delta === 'string' && delta) {
                  accumulated += delta;
                  emit('message.delta', {
                    id: messageId,
                    model: upstream.model,
                    resolved_model: upstream.resolved_model,
                    delta: { type: 'text_delta', text: delta },
                  });
                }
              } catch {
                // Ignore an incomplete/malformed upstream frame; the next
                // frame can still complete the response.
              }
            };
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split(/\r\n|\n|\r/);
                buffer = lines.pop() || '';
                for (const line of lines) consumeLine(line);
              }
              if (buffer) consumeLine(buffer);
              const cleanedReply = accumulated.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
              if (cleanedReply) {
                await ensureDbRecord(projectId, sessionId, agentId, agentName, prompt, cleanedReply);
              }
              emit('message.stop', {
                stop_reason: 'end_turn',
                model: upstream.model,
                resolved_model: upstream.resolved_model,
              });
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            } catch (error) {
              emit('message.error', { error: error instanceof Error ? error.message : 'Stream interrupted' });
              controller.close();
            }
          },
          cancel() {
            void reader.cancel();
          },
        });
        return new Response(readable, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          },
        });
      }
    }

    const llmResult = await invokeRenderChatCompletion({
      messages,
      requestedModel: requestedModel ?? 'zed',
      max_tokens: requestedMaxTokens,
      preferLocalGateway: false,
    });

    if (!llmResult.ok) {
      console.error('[API /api/chat] Render LLM failed:', {
        renderOrigin: RENDER_LLM_ORIGIN,
        status: llmResult.status,
        code: llmResult.code,
        error: llmResult.error,
      });
      return NextResponse.json(
        {
          ok: false,
          code: llmResult.code,
          error: llmResult.error,
        },
        { status: llmResult.status },
      );
    }

    const cleanedReply = llmResult.reply
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^here(?:'s| is) (?:a |my )?thinking process:[\s\S]*?(?=\n\n(?:[A-Z0-9*#]|`)|$)/i, '')
      .replace(/^\d+\.\s*\**\s*Analyze User Input:[\s\S]*?(?=\n\n(?:[A-Z0-9*#]|`)|$)/i, '')
      .trim();
    replyText = cleanedReply || llmResult.reply;
    clientModel = llmResult.model;
    resolvedModel = llmResult.resolved_model;
    providerName = llmResult.provider;
  }

  const messageId = `msg_${Date.now()}`;
  ensureDbRecord(projectId, sessionId, agentId, agentName, prompt, replyText).catch(() => {});

  if (stream) {
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `event: message.delta\ndata: ${JSON.stringify({
              id: messageId,
              model: clientModel,
              resolved_model: resolvedModel,
              delta: { type: 'text_delta', text: replyText },
            })}\n\n`,
          ),
        );
        controller.enqueue(
          encoder.encode(
            `event: message.stop\ndata: ${JSON.stringify({
              stop_reason: 'end_turn',
              model: clientModel,
              resolved_model: resolvedModel,
            })}\n\n`,
          ),
        );
        controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return NextResponse.json({
    ok: true,
    agentId,
    agentName,
    reply: replyText,
    model: clientModel,
    resolved_model: resolvedModel,
    provider: providerName,
    timestamp: timeStr,
    lastMessageAt: Date.now(),
  });
}
