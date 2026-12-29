import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import { resolveDhanCallerScope } from '@/lib/auth/caller';

export const dynamic = 'force-dynamic';

export interface PersistedScriptPayload {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
  active?: boolean;
}

function localScriptsFile(projectId: string): string {
  const safe = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const dir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `chart_scripts_${safe}.json`);
}

function readLocalScripts(projectId: string): PersistedScriptPayload[] {
  try {
    const file = localScriptsFile(projectId);
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalScripts(projectId: string, scripts: PersistedScriptPayload[]): void {
  try {
    fs.writeFileSync(localScriptsFile(projectId), JSON.stringify(scripts, null, 2), 'utf8');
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
  const projectId = searchParams.get('projectId') || 'trading';
  try {
    const supabase = getSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: true, scripts: readLocalScripts(projectId), storage: 'local' });
    }

    const { data, error } = await supabase
      .from('trading_chart_scripts')
      .select('id, name, code, is_active, updated_at')
      .eq('project_id', projectId)
      .order('updated_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      return NextResponse.json({
        ok: true,
        storage: 'supabase',
        scripts: data.map((r) => ({
          id: r.id,
          name: r.name,
          code: r.code,
          active: Boolean(r.is_active),
          updatedAt: new Date(r.updated_at).getTime() || Date.now(),
        })),
      });
    }

    // Fallback: try dhan_connections.snapshot_summary.chart_scripts, then local JSON file
    try {
      const scope = await resolveDhanCallerScope(req, { projectId });
      const { data: connRow } = await supabase
        .from('dhan_connections')
        .select('snapshot_summary')
        .eq('id', scope.connectionId)
        .maybeSingle();
      const dbScripts = (connRow?.snapshot_summary as Record<string, unknown> | null)?.chart_scripts;
      if (Array.isArray(dbScripts)) {
        return NextResponse.json({ ok: true, scripts: dbScripts, storage: 'snapshot' });
      }
    } catch { /* fall through to local file */ }

    return NextResponse.json({ ok: true, scripts: readLocalScripts(projectId), storage: 'local' });
  } catch {
    return NextResponse.json({ ok: true, scripts: readLocalScripts(projectId), storage: 'local' });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      projectId?: string;
      scripts?: PersistedScriptPayload[];
    };
    const projectId = body?.projectId || 'trading';
    const scripts = Array.isArray(body?.scripts) ? body.scripts : [];

    // Always mirror to local disk so scripts survive even without Supabase migration
    writeLocalScripts(projectId, scripts);

    const supabase = getSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: true, count: scripts.length, storage: 'local' });
    }

    const rows = scripts.map((s) => ({
      id: String(s.id),
      project_id: projectId,
      name: String(s.name || 'Untitled script'),
      code: String(s.code || ''),
      is_active: Boolean(s.active),
      updated_at: new Date(s.updatedAt || Date.now()).toISOString(),
    }));

    const { error } = rows.length
      ? await supabase.from('trading_chart_scripts').upsert(rows, { onConflict: 'id' })
      : { error: null };

    if (!error) {
      const keepIds = new Set(rows.map((r) => r.id));
      const { data: existing } = await supabase
        .from('trading_chart_scripts')
        .select('id')
        .eq('project_id', projectId);
      const toDelete = (existing ?? []).map((r) => r.id).filter((id) => !keepIds.has(id));
      if (toDelete.length > 0) {
        await supabase.from('trading_chart_scripts').delete().in('id', toDelete);
      }
      return NextResponse.json({ ok: true, count: rows.length, storage: 'supabase' });
    }

    // Fallback to dhan_connections.snapshot_summary if row exists
    try {
      const scope = await resolveDhanCallerScope(req, { projectId });
      const { data: connRow } = await supabase
        .from('dhan_connections')
        .select('snapshot_summary')
        .eq('id', scope.connectionId)
        .maybeSingle();
      if (connRow) {
        const prevSummary =
          connRow.snapshot_summary && typeof connRow.snapshot_summary === 'object'
            ? (connRow.snapshot_summary as Record<string, unknown>)
            : {};
        await supabase
          .from('dhan_connections')
          .update({ snapshot_summary: { ...prevSummary, chart_scripts: scripts } })
          .eq('id', scope.connectionId);
        return NextResponse.json({ ok: true, count: scripts.length, storage: 'snapshot' });
      }
    } catch { /* local disk already saved */ }

    return NextResponse.json({ ok: true, count: scripts.length, storage: 'local' });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Save failed' }, { status: 500 });
  }
}
