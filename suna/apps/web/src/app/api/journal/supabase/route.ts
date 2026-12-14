import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function cleanJournalDate(raw: unknown, fallback?: string): string | null {
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().split(/[T ]+/)[0];
  }
  return fallback ?? null;
}

function cleanReflectionNote(notes: unknown): string | null {
  if (typeof notes !== 'string') return null;
  const trimmed = notes.trim();
  if (!trimmed || trimmed.startsWith('Dhan execution order #')) return null;
  return notes;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId');

    const supabase = getSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: true, data: [], localOnly: true, message: 'Supabase is not configured' });
    }
    let query = supabase.from('journal_trades').select('*').order('entry_date', { ascending: false });
    if (projectId) {
      query = query.eq('project_id', projectId);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('[supabase-journal] GET fallback (localOnly):', error.message);
      return NextResponse.json({ ok: false, data: [], localOnly: true, error: error.message });
    }

    const cleaned = (data || [])
      .filter((row: any) => !String(row.id || '').includes('_test'))
      .map((row: any) => ({
        ...row,
        entry_date: cleanJournalDate(row.entry_date, ''),
        exit_date: cleanJournalDate(row.exit_date) || cleanJournalDate(row.entry_date, ''),
        notes: cleanReflectionNote(row.notes),
      }));

    return NextResponse.json({ ok: true, data: cleaned });
  } catch (err: any) {
    console.warn('[supabase-journal] GET exception fallback (localOnly):', err?.message);
    return NextResponse.json({ ok: false, data: [], localOnly: true, error: err?.message });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const trades = Array.isArray(body?.trades) ? body.trades : body?.trade ? [body.trade] : [];

    if (trades.length === 0) {
      return NextResponse.json({ ok: true, message: 'No trades provided', count: 0 });
    }

    const supabase = getSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: false, persisted: false, localOnly: true, error: 'Supabase is not configured' });
    }

    // Remove any leftover test fixtures so they never cause count/PnL flicker
    await supabase.from('journal_trades').delete().like('id', '%_test%');

    // When replaceAuto is set, purge stale auto-synced dhan_ rows not in the new consolidated batch
    if (body?.replaceAuto) {
      const keepIds = new Set(trades.map((t: any) => String(t.id)));
      const { data: existingAuto } = await supabase
        .from('journal_trades')
        .select('id')
        .eq('source', 'auto');
      const staleIds = (existingAuto || [])
        .map((r: any) => String(r.id))
        .filter((id: string) => !keepIds.has(id));
      if (staleIds.length > 0) {
        await supabase.from('journal_trades').delete().in('id', staleIds);
      }
    }

    // A Dhan reconciliation can arrive without the chart fields that are
    // already stored on the journal row. Preserve those user files during the
    // reconciliation; explicit Journal edits do not set this flag and can
    // still clear or replace an image normally.
    const existingCharts = new Map<string, { chart_htf: string | null; chart_mtf: string | null; chart_ltf: string | null }>();
    if (body?.preserveCharts) {
      const ids = trades.map((t: any) => String(t.id)).filter(Boolean);
      if (ids.length > 0) {
        const { data: existing } = await supabase
          .from('journal_trades')
          .select('id, chart_htf, chart_mtf, chart_ltf')
          .in('id', ids);
        for (const row of existing || []) existingCharts.set(String(row.id), row);
      }
    }

    // Map frontend trades to snake_case Supabase table schema
    const rows = trades.map((t: any) => {
      const existing = existingCharts.get(String(t.id));
      return ({
      id: t.id,
      project_id: t.projectId || null,
      instrument: t.instrument || 'STOCK',
      direction: t.direction || 'Buy',
      lots: Number(t.lots || 1),
      entry_price: Number(t.entryPrice || 0),
      exit_price: Number(t.exitPrice || 0),
      entry_date: cleanJournalDate(t.entryDate, new Date().toISOString().split('T')[0]),
      entry_time: t.entryTime || '09:30',
      exit_date: cleanJournalDate(t.exitDate) || cleanJournalDate(t.entryDate, new Date().toISOString().split('T')[0]),
      exit_time: t.exitTime || '15:30',
      pnl: Number(t.pnl || 0),
      commission: Number(t.commission || 0),
      swap: Number(t.swap || 0),
      stop_loss: t.stopLoss != null ? Number(t.stopLoss) : null,
      take_profit: t.takeProfit != null ? Number(t.takeProfit) : null,
      risk_r: t.riskR != null ? Number(t.riskR) : null,
      return_r: t.returnR != null ? Number(t.returnR) : null,
      session: t.session || 'Indian Market + Asian Session',
      followed_plan: t.followedPlan ?? true,
      plan_name: t.planName || 'DhanHQ Execution',
      confluences: Array.isArray(t.confluences) ? t.confluences : [],
      mistakes: Array.isArray(t.mistakes) ? t.mistakes : [],
      notes: cleanReflectionNote(t.notes),
      chart_htf: t.chartHtf || existing?.chart_htf || null,
      chart_mtf: t.chartMtf || existing?.chart_mtf || null,
      chart_ltf: t.chartLtf || existing?.chart_ltf || null,
      source: t.source || 'auto',
      updated_at: new Date().toISOString(),
      });
    });

    const { data, error } = await supabase.from('journal_trades').upsert(rows, { onConflict: 'id' }).select();

    if (error) {
      console.warn('[supabase-journal] Error upserting trades (localOnly):', error.message);
      return NextResponse.json({ ok: false, persisted: false, localOnly: true, error: error.message });
    }

    return NextResponse.json({
      ok: true,
      count: data?.length || rows.length,
      message: `Persisted ${rows.length} trades to Supabase`,
    });
  } catch (err: any) {
    console.warn('[supabase-journal] Server error (localOnly):', err?.message);
    return NextResponse.json({ ok: false, persisted: false, localOnly: true, error: err?.message });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id');
    const testOnly = req.nextUrl.searchParams.get('testOnly') === '1';
    const supabase = getSupabase();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: 'Supabase is not configured' }, { status: 503 });
    }

    if (testOnly) {
      const { error } = await supabase.from('journal_trades').delete().like('id', '%_test%');
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, deletedPattern: '%_test%' });
    }

    if (!id) {
      return NextResponse.json({ ok: false, error: 'id or testOnly=1 required' }, { status: 400 });
    }

    const { error } = await supabase.from('journal_trades').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message }, { status: 500 });
  }
}
