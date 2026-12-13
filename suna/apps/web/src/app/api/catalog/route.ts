import 'server-only';
import { NextResponse } from 'next/server';
import { CATALOG } from '@kortix/llm-catalog';

export const dynamic = 'force-static';
export const revalidate = 3600;

/**
 * Restricted public LLM catalog endpoint returning display metadata only.
 * Never exposes internal environment variable names (`env`) or server secrets.
 */
export async function GET() {
  const providers = Object.entries(CATALOG.providers ?? {}).map(([id, p]: [string, any]) => ({
    id,
    name: p?.name ?? id,
    doc: p?.doc ?? null,
    models: Object.entries(p?.models ?? {}).map(([modelId, m]: [string, any]) => ({
      id: modelId,
      name: m?.name ?? modelId,
      reasoning: Boolean(m?.reasoning),
      toolCall: Boolean(m?.tool_call),
      contextWindow: m?.limit?.context ?? null,
    })),
  }));

  return NextResponse.json(
    { providers },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    },
  );
}
