import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-dynamic';

type StateKind = 'layouts' | 'templates' | 'drawings';

const VALID_KINDS = new Set<StateKind>(['layouts', 'templates', 'drawings']);

function stateFile(kind: StateKind, key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  const dir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `chart_${kind}_${safe}.json`);
}

function readLocal(kind: StateKind, key: string): unknown[] {
  try {
    const file = stateFile(kind, key);
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(kind: StateKind, key: string, items: unknown[]): void {
  try {
    fs.writeFileSync(stateFile(kind, key), JSON.stringify(items, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function getSupabase(): SupabaseClient | null {
  const url =
    process.env.SUPABASE_SERVER_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const kind = (searchParams.get('kind') || '') as StateKind;
  const key = searchParams.get('key') || 'default';
  if (!VALID_KINDS.has(kind)) {
    return NextResponse.json({ ok: false, error: 'Invalid kind' }, { status: 400 });
  }
  try {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase
        .from('trading_chart_state')
        .select('items')
        .eq('id', `${kind}:${key}`)
        .maybeSingle();
      if (!error && data && Array.isArray(data.items)) {
        return NextResponse.json({ ok: true, items: data.items, storage: 'supabase' });
      }
    }
    return NextResponse.json({ ok: true, items: readLocal(kind, key), storage: 'local' });
  } catch {
    return NextResponse.json({ ok: true, items: readLocal(kind, key), storage: 'local' });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { kind?: StateKind; key?: string; items?: unknown[] };
    const kind = body?.kind as StateKind;
    const key = body?.key || 'default';
    if (!VALID_KINDS.has(kind)) {
      return NextResponse.json({ ok: false, error: 'Invalid kind' }, { status: 400 });
    }
    const items = Array.isArray(body?.items) ? body.items : [];
    writeLocal(kind, key, items);

    const supabase = getSupabase();
    if (supabase) {
      const { error } = await supabase.from('trading_chart_state').upsert(
        {
          id: `${kind}:${key}`,
          kind,
          state_key: key,
          items,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
      if (!error) {
        return NextResponse.json({ ok: true, count: items.length, storage: 'supabase' });
      }
    }
    return NextResponse.json({ ok: true, count: items.length, storage: 'local' });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Save failed' },
      { status: 500 },
    );
  }
}
