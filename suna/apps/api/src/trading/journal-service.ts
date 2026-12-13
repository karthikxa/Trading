import crypto from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '../shared/db';
import { getSupabase, toPublicStorageUrl } from '../shared/supabase';

function resultRows<T>(result: unknown): T[] {
  return Array.isArray(result) ? (result as T[]) : (((result as { rows?: T[] }).rows) ?? []);
}

// replica-local: short 5s TTL read cache bounded to 20 entries per replica.
const journalCache = new Map<string, { data: Record<string, unknown>[]; expiresAt: number }>();

export function invalidateJournalCache(): void {
  journalCache.clear();
}

export async function listJournalTrades(projectId: string | null, limit: number): Promise<Record<string, unknown>[]> {
  const cacheKey = `${projectId || 'all'}_${limit}`;
  const now = Date.now();
  const cached = journalCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.data;
  }

  const rows = await db.execute(sql`
    select *
    from trading.journal_trades
    where ${projectId ? sql`project_id = ${projectId} or project_id is null` : sql`true`}
    order by entry_date desc, coalesce(entry_time, '00:00') desc, created_at desc
    limit ${limit}
  `);
  const trades = resultRows<Record<string, unknown>>(rows);
  if (journalCache.size >= 20) {
    for (const [k, v] of journalCache.entries()) {
      if (now >= v.expiresAt) journalCache.delete(k);
    }
    if (journalCache.size >= 20) {
      const oldest = journalCache.keys().next().value;
      if (oldest !== undefined) journalCache.delete(oldest);
    }
  }
  journalCache.set(cacheKey, { data: trades, expiresAt: now + 5000 });
  return trades;
}

export async function saveJournalTrade(input: {
  id: string;
  projectId: string | null;
  entryDate: string;
  entryTime: string;
  exitDate: string | null;
  exitTime: string | null;
  instrument: string;
  direction: string;
  lots: number;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  pnl: number;
  riskR: number | null;
  returnR: number | null;
  swap: number;
  commission: number;
  followedPlan: boolean;
  planName: string | null;
  confluences: string[];
  tradeManagement: string | null;
  mistakes: string[];
  entryEmotion: string | null;
  exitEmotion: string | null;
  notes: string | null;
  chartHtf: string | null;
  chartMtf: string | null;
  chartLtf: string | null;
  session: string;
  duration: string | null;
  splitOrders: string;
  source: string;
}): Promise<Record<string, unknown> | undefined> {
  const confluencesSql = input.confluences.length > 0
    ? sql`ARRAY[${sql.join(input.confluences.map((item) => sql`${item}`), sql`, `)}]::text[]`
    : sql`ARRAY[]::text[]`;
  const mistakesSql = input.mistakes.length > 0
    ? sql`ARRAY[${sql.join(input.mistakes.map((item) => sql`${item}`), sql`, `)}]::text[]`
    : sql`ARRAY[]::text[]`;

  const rows = await db.execute(sql`
    insert into trading.journal_trades (
      id, project_id, entry_date, entry_time, exit_date, exit_time,
      instrument, direction, lots, entry_price, exit_price,
      stop_loss, take_profit, pnl, risk_r, return_r, swap, commission,
      followed_plan, plan_name, confluences, trade_management, mistakes,
      entry_emotion, exit_emotion, notes, chart_htf, chart_mtf, chart_ltf,
      session, duration, split_orders, source, updated_at
    ) values (
      ${input.id}, ${input.projectId}, ${input.entryDate}, ${input.entryTime}, ${input.exitDate}, ${input.exitTime},
      ${input.instrument}, ${input.direction}, ${input.lots}, ${input.entryPrice}, ${input.exitPrice},
      ${input.stopLoss}, ${input.takeProfit}, ${input.pnl}, ${input.riskR}, ${input.returnR}, ${input.swap}, ${input.commission},
      ${input.followedPlan}, ${input.planName}, ${confluencesSql}, ${input.tradeManagement}, ${mistakesSql},
      ${input.entryEmotion}, ${input.exitEmotion}, ${input.notes}, ${input.chartHtf}, ${input.chartMtf}, ${input.chartLtf},
      ${input.session}, ${input.duration}, ${input.splitOrders}::jsonb, ${input.source}, now()
    )
    on conflict (id) do update set
      project_id = excluded.project_id,
      entry_date = excluded.entry_date,
      entry_time = excluded.entry_time,
      exit_date = excluded.exit_date,
      exit_time = excluded.exit_time,
      instrument = excluded.instrument,
      direction = excluded.direction,
      lots = excluded.lots,
      entry_price = excluded.entry_price,
      exit_price = excluded.exit_price,
      stop_loss = excluded.stop_loss,
      take_profit = excluded.take_profit,
      pnl = excluded.pnl,
      risk_r = excluded.risk_r,
      return_r = excluded.return_r,
      swap = excluded.swap,
      commission = excluded.commission,
      followed_plan = excluded.followed_plan,
      plan_name = excluded.plan_name,
      confluences = excluded.confluences,
      trade_management = excluded.trade_management,
      mistakes = excluded.mistakes,
      entry_emotion = excluded.entry_emotion,
      exit_emotion = excluded.exit_emotion,
      notes = excluded.notes,
      chart_htf = excluded.chart_htf,
      chart_mtf = excluded.chart_mtf,
      chart_ltf = excluded.chart_ltf,
      session = excluded.session,
      duration = excluded.duration,
      split_orders = excluded.split_orders,
      source = excluded.source,
      updated_at = now()
    returning *
  `);
  invalidateJournalCache();
  return resultRows<Record<string, unknown>>(rows)[0];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOURNAL_CHARTS_BUCKET = 'journal-charts';
let chartsTableReadyPromise: Promise<void> | null = null;

async function ensureJournalChartsTable(): Promise<void> {
  if (!chartsTableReadyPromise) {
    chartsTableReadyPromise = db
      .execute(sql`
        create table if not exists trading.journal_charts (
          id uuid primary key,
          user_id text not null,
          timeframe text not null,
          mime_type text not null,
          data bytea not null,
          created_at timestamptz not null default now()
        )
      `)
      .then(() => undefined)
      .catch((err) => {
        chartsTableReadyPromise = null;
        throw err;
      });
  }
  await chartsTableReadyPromise;
}

export async function getJournalChartById(id: string): Promise<{ mimeType: string; data: Buffer } | null> {
  await ensureJournalChartsTable();
  const res = await db.execute(sql`
    select mime_type, encode(data, 'base64') as data_b64
    from trading.journal_charts
    where id = ${id}::uuid
    limit 1
  `);
  const rows = resultRows<{ mime_type: string; data_b64: string }>(res);
  if (!rows.length || !rows[0].data_b64) return null;
  return { mimeType: rows[0].mime_type || 'image/png', data: Buffer.from(rows[0].data_b64, 'base64') };
}

export async function uploadJournalChart(params: {
  userId: string;
  timeframe: string;
  mime: string;
  ext: string;
  bytes: ArrayBuffer;
}): Promise<{ url: string; path: string }> {
  const objectPath = `${params.userId || 'trader'}/${params.timeframe}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${params.ext}`;
  const supabase = getSupabase();
  let uploadError: { message: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 350));
    const res = await supabase.storage
      .from(JOURNAL_CHARTS_BUCKET)
      .upload(objectPath, params.bytes, {
        contentType: params.mime,
        cacheControl: '31536000',
        upsert: attempt > 0,
      });
    uploadError = res.error;
    if (!uploadError) break;
    const msg = uploadError.message.toLowerCase();
    const transient =
      msg.includes('internal server error') ||
      msg.includes('too many connections') ||
      msg.includes('connection to the database') ||
      msg.includes('timed out') ||
      msg.includes('timeout') ||
      msg.includes('429') ||
      msg.includes('502') ||
      msg.includes('503') ||
      msg.includes('504') ||
      msg.includes('500') ||
      msg.includes('fetch failed');
    if (!transient) break;
  }

  if (uploadError) {
    await ensureJournalChartsTable();
    const chartId = crypto.randomUUID();
    const b64 = Buffer.from(params.bytes).toString('base64');
    await db.execute(sql`
      insert into trading.journal_charts (id, user_id, timeframe, mime_type, data)
      values (${chartId}::uuid, ${params.userId || 'trader'}, ${params.timeframe}, ${params.mime}, decode(${b64}, 'base64'))
    `);
    return { url: `/v1/trading-charts/${chartId}`, path: `pg:${chartId}` };
  }

  const { data: pub } = supabase.storage.from(JOURNAL_CHARTS_BUCKET).getPublicUrl(objectPath);
  return { url: toPublicStorageUrl(pub.publicUrl), path: objectPath };
}

function extractJournalChartPgId(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const marker = '/v1/trading-charts/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const candidate = url.slice(idx + marker.length).split('?')[0]?.trim() || '';
  return UUID_REGEX.test(candidate) ? candidate : null;
}

function extractJournalChartStoragePath(url: unknown): string | null {
  if (typeof url !== 'string' || !url.startsWith('http')) return null;
  const marker = `/storage/v1/object/public/${JOURNAL_CHARTS_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath || null;
  }
}

export async function deleteJournalTrade(id: string): Promise<boolean> {
  const rows = await db.execute(sql`
    delete from trading.journal_trades
    where id = ${id}
    returning id, chart_htf, chart_mtf, chart_ltf
  `);
  const deletedRows = resultRows<{
    id: string;
    chart_htf?: string | null;
    chart_mtf?: string | null;
    chart_ltf?: string | null;
  }>(rows);
  if (!deletedRows.length) return false;

  const removed = deletedRows[0];
  const storagePaths = [removed.chart_htf, removed.chart_mtf, removed.chart_ltf]
    .map(extractJournalChartStoragePath)
    .filter((p): p is string => Boolean(p));
  if (storagePaths.length > 0) {
    void getSupabase().storage.from(JOURNAL_CHARTS_BUCKET).remove(storagePaths).catch(() => undefined);
  }

  const pgChartIds = [removed.chart_htf, removed.chart_mtf, removed.chart_ltf]
    .map(extractJournalChartPgId)
    .filter((p): p is string => Boolean(p));
  for (const pgId of pgChartIds) {
    void db.execute(sql`delete from trading.journal_charts where id = ${pgId}::uuid`).catch(() => undefined);
  }

  invalidateJournalCache();
  return true;
}
