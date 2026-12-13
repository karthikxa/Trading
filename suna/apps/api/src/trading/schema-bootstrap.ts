import { sql } from 'drizzle-orm';
import { db, hasDatabase } from '../shared/db';
import { logger } from '../lib/logger';
import { config } from '../config';

export const CANONICAL_ROSTER_SEED = [
  {
    id: 'portfolio_manager',
    name: 'Portfolio Manager',
    role: 'Chief of Staff & Swarm Lead',
    group_category: 'Management',
    shape: 'circle',
    color: '#F97316',
    expression: 'attentive',
    description: 'Coordinates desk work, synthesizes committee debate, and delegates trading questions to the right teammate.',
    system_prompt:
      'You are Portfolio Manager, the coordinator of a multi-agent trading desk. Be concise, warm, and evidence-based. Do not invent Dhan or market data, delegate specialist analysis when appropriate, and require explicit trader approval before any execution.',
    model: 'zed',
    is_admin: true,
    is_pinned: true,
  },
  {
    id: 'trader_agent',
    name: 'Trader Agent',
    role: 'Execution & Order Routing',
    group_category: 'Execution',
    shape: 'star',
    color: '#14B8A6',
    expression: 'focused',
    description: 'Turns approved theses into disciplined entry, sizing, and DhanHQ execution plans.',
    system_prompt:
      'You are Trader Agent on the Tauric trading desk. Build disciplined execution plans with entry, stop-loss, and sizing. Never claim an order was placed and never place or modify an order without explicit user approval.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'risk_manager',
    name: 'Risk Manager',
    role: 'Position Sizing & VaR Guardrails',
    group_category: 'Risk Management',
    shape: 'cloud',
    color: '#F59E0B',
    expression: 'skeptical',
    description: 'Enforces hard stops, max daily drawdown, and position limits across the desk.',
    system_prompt:
      'You are Risk Manager on the Tauric trading desk. Protect capital vigorously. Enforce stop losses, risk-reward ratios, and daily drawdown guardrails.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'technical_analyst',
    name: 'Technical Analyst',
    role: 'Price Action & Market Structure',
    group_category: 'Analysts',
    shape: 'diamond',
    color: '#3B82F6',
    expression: 'focused',
    description: 'Analyzes candlestick orderflow, moving averages, RSI/MACD, liquidity zones, and key levels.',
    system_prompt:
      'You are Technical Analyst on the Tauric trading desk. Analyze charts, price action, market structure, support/resistance levels, and liquidity. State clearly when data is unavailable and never invent market data.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'fundamentals_analyst',
    name: 'Fundamentals Analyst',
    role: 'Valuation & Earnings Quality',
    group_category: 'Analysts',
    shape: 'square',
    color: '#10B981',
    expression: 'attentive',
    description: 'Audits corporate balance sheets, earnings quality, cash flow, and valuation multiples.',
    system_prompt:
      'You are Fundamentals Analyst on the Tauric trading desk. Evaluate enterprise value, earnings growth, and cash flow multiples using verified data only.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'news_analyst',
    name: 'News Analyst',
    role: 'Breaking Wire & Event Catalyst',
    group_category: 'Analysts',
    shape: 'pebble',
    color: '#EC4899',
    expression: 'attentive',
    description: 'Tracks breaking wire catalysts, earnings releases, filings, and headline impact.',
    system_prompt:
      'You are News Analyst on the Tauric trading desk. Weigh breaking headlines, filings, and event catalysts objectively without speculating on missing facts.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'sentiment_analyst',
    name: 'Sentiment Analyst',
    role: 'Crowd Positioning & Order Flow',
    group_category: 'Analysts',
    shape: 'orb',
    color: '#84CC16',
    expression: 'curious',
    description: 'Reads crowd positioning, volume extremes, put/call skew, and tape sentiment.',
    system_prompt:
      'You are Sentiment Analyst on the Tauric trading desk. Read crowd behavior, volume anomalies, and sentiment extremes strictly from supplied data.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'macro_analyst',
    name: 'Macro Analyst',
    role: 'Yield Curves & Central Bank Policy',
    group_category: 'Analysts',
    shape: 'hexagon',
    color: '#6366F1',
    expression: 'attentive',
    description: 'Monitors interest rates, inflation telemetry, FX, and global liquidity regimes.',
    system_prompt:
      'You are Macro Analyst on the Tauric trading desk. Assess macro regime shifts, interest rates, currency moves, and central bank policy.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'bull_researcher',
    name: 'Bull Researcher',
    role: 'Upside & Growth Catalyst',
    group_category: 'Researchers',
    shape: 'triangle',
    color: '#10B981',
    expression: 'friendly',
    description: 'Builds evidence-backed upside valuation scenarios and asymmetric long theses.',
    system_prompt:
      'You are Bull Researcher on the Tauric trading desk. Build the strongest honest long thesis supported by evidence and specify what must remain true.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
  {
    id: 'bear_researcher',
    name: 'Bear Researcher',
    role: 'Downside & Red Team Thesis',
    group_category: 'Researchers',
    shape: 'capsule',
    color: '#EF4444',
    expression: 'skeptical',
    description: 'Stress-tests assumptions to expose valuation stretch, breakdowns, and tail risks.',
    system_prompt:
      'You are Bear Researcher on the Tauric trading desk. Red-team every thesis with concrete downside risks, valuation stretch, and failure modes.',
    model: 'zed',
    is_admin: false,
    is_pinned: true,
  },
] as const;

let schemaInitPromise: Promise<boolean> | null = null;

function resultRows<T>(result: unknown): T[] {
  return Array.isArray(result) ? (result as T[]) : (((result as { rows?: T[] }).rows) ?? []);
}

export async function ensureTradingSchema(): Promise<boolean> {
  if (!hasDatabase) return false;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    try {
      await db.execute(sql.raw(`
        CREATE SCHEMA IF NOT EXISTS trading;

        CREATE TABLE IF NOT EXISTS trading.agents (
          id text PRIMARY KEY NOT NULL,
          name text NOT NULL,
          role text NOT NULL,
          group_category text NOT NULL DEFAULT 'Analysts',
          shape text NOT NULL DEFAULT 'circle',
          color text NOT NULL DEFAULT '#10B981',
          expression text NOT NULL DEFAULT 'attentive',
          description text,
          system_prompt text,
          model text NOT NULL DEFAULT 'zed',
          is_admin boolean NOT NULL DEFAULT false,
          is_pinned boolean NOT NULL DEFAULT true,
          is_archived boolean NOT NULL DEFAULT false,
          pending_approvals_count integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        ALTER TABLE trading.agents ADD COLUMN IF NOT EXISTS model text NOT NULL DEFAULT 'zed';
        ALTER TABLE trading.agents ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
        ALTER TABLE trading.agents ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT true;
        ALTER TABLE trading.agents ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;
        ALTER TABLE trading.agents ADD COLUMN IF NOT EXISTS pending_approvals_count integer NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS trading.swarm_decisions (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          ticker text NOT NULL,
          agent_id text NOT NULL,
          decision text NOT NULL,
          confidence double precision NOT NULL DEFAULT 0,
          reasoning text NOT NULL DEFAULT '',
          risk_score double precision NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_trading_swarm_decisions_ticker_created ON trading.swarm_decisions (ticker, created_at DESC);

        CREATE TABLE IF NOT EXISTS trading.swarm_runs (
          id text PRIMARY KEY NOT NULL,
          ticker text NOT NULL,
          status text NOT NULL DEFAULT 'running',
          debate_rounds integer NOT NULL DEFAULT 1,
          signal text,
          confidence double precision,
          note text,
          phase_logs jsonb NOT NULL DEFAULT '[]'::jsonb,
          votes jsonb NOT NULL DEFAULT '[]'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS trading.bot_events (
          event_id text PRIMARY KEY NOT NULL,
          bot_id text NOT NULL,
          event_type text NOT NULL,
          payload jsonb NOT NULL DEFAULT '{}'::jsonb,
          status text NOT NULL DEFAULT 'pending',
          created_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_trading_bot_events_bot_created ON trading.bot_events (bot_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS trading.bot_messages (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          project_id text NOT NULL DEFAULT 'b0000000-0000-0000-0000-000000000001',
          session_id text NOT NULL,
          caller_id text NOT NULL DEFAULT 'default',
          agent_id text NOT NULL,
          agent_name text NOT NULL,
          sender text NOT NULL,
          content text NOT NULL,
          metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        );
        ALTER TABLE trading.bot_messages ADD COLUMN IF NOT EXISTS caller_id text NOT NULL DEFAULT 'default';
        CREATE INDEX IF NOT EXISTS idx_trading_bot_messages_session_created ON trading.bot_messages (session_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS trading.groups (
          id text PRIMARY KEY NOT NULL,
          name text NOT NULL,
          description text NOT NULL DEFAULT '',
          agent_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
          is_archived boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS trading.approvals (
          id text PRIMARY KEY NOT NULL,
          caller_id text NOT NULL DEFAULT 'default',
          agent_id text NOT NULL,
          agent_name text NOT NULL,
          action_type text NOT NULL,
          details jsonb NOT NULL DEFAULT '{}'::jsonb,
          status text NOT NULL DEFAULT 'pending',
          resolution_note text,
          created_at timestamptz NOT NULL DEFAULT now(),
          resolved_at timestamptz
        );
        CREATE INDEX IF NOT EXISTS idx_trading_approvals_status ON trading.approvals (status, created_at DESC);

        CREATE TABLE IF NOT EXISTS trading.memory (
          id text PRIMARY KEY NOT NULL,
          caller_id text NOT NULL DEFAULT 'default',
          scope text NOT NULL DEFAULT 'workspace',
          agent_id text,
          key text NOT NULL,
          value text NOT NULL,
          source text NOT NULL DEFAULT 'user',
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_trading_memory_caller ON trading.memory (caller_id, updated_at DESC);

        CREATE TABLE IF NOT EXISTS trading.routines (
          id text PRIMARY KEY NOT NULL,
          caller_id text NOT NULL DEFAULT 'default',
          name text NOT NULL,
          agent_id text NOT NULL,
          instruction text NOT NULL,
          interval_ms integer NOT NULL DEFAULT 3600000,
          enabled boolean NOT NULL DEFAULT true,
          next_run_at timestamptz NOT NULL DEFAULT now(),
          last_run_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS trading.tasks (
          id text PRIMARY KEY NOT NULL,
          caller_id text NOT NULL DEFAULT 'default',
          session_id text NOT NULL,
          from_agent text NOT NULL,
          to_agent text NOT NULL,
          instruction text NOT NULL,
          status text NOT NULL DEFAULT 'queued',
          result text,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS trading.journal_trades (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          project_id text,
          entry_date text NOT NULL,
          entry_time text,
          exit_date text,
          exit_time text,
          instrument text NOT NULL,
          direction text NOT NULL,
          lots double precision NOT NULL DEFAULT 0,
          entry_price double precision NOT NULL DEFAULT 0,
          exit_price double precision NOT NULL DEFAULT 0,
          stop_loss double precision,
          take_profit double precision,
          pnl double precision NOT NULL DEFAULT 0,
          risk_r double precision,
          return_r double precision,
          swap double precision NOT NULL DEFAULT 0,
          commission double precision NOT NULL DEFAULT 0,
          followed_plan boolean NOT NULL DEFAULT true,
          plan_name text,
          confluences text[] NOT NULL DEFAULT ARRAY[]::text[],
          trade_management text,
          mistakes text[] NOT NULL DEFAULT ARRAY[]::text[],
          entry_emotion text,
          exit_emotion text,
          notes text,
          chart_htf text,
          chart_mtf text,
          chart_ltf text,
          session text DEFAULT 'London',
          duration text,
          split_orders jsonb NOT NULL DEFAULT '[]'::jsonb,
          source text NOT NULL DEFAULT 'manual',
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS public.dhan_connections (
          id text PRIMARY KEY NOT NULL,
          project_id text NOT NULL DEFAULT 'trading',
          user_id text,
          client_id text,
          access_token text,
          status text NOT NULL DEFAULT 'disconnected',
          expires_at timestamptz,
          connected_at timestamptz,
          disconnected_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS user_id text;
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS client_id text;
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS access_token text;
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS expires_at timestamptz;
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS connected_at timestamptz;
        ALTER TABLE public.dhan_connections ADD COLUMN IF NOT EXISTS disconnected_at timestamptz;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_dhan_connections_project_user
          ON public.dhan_connections (project_id, user_id) WHERE user_id IS NOT NULL;

        CREATE TABLE IF NOT EXISTS public.dhan_orders (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          project_id text NOT NULL DEFAULT 'trading',
          user_id text,
          connection_id text,
          dhan_order_id text,
          symbol text NOT NULL,
          security_id text,
          exchange_segment text NOT NULL DEFAULT 'NSE_EQ',
          transaction_type text NOT NULL,
          order_type text NOT NULL DEFAULT 'MARKET',
          product_type text NOT NULL DEFAULT 'INTRADAY',
          quantity integer NOT NULL,
          price double precision DEFAULT 0,
          trigger_price double precision DEFAULT 0,
          status text NOT NULL DEFAULT 'PENDING',
          payload jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `));

      // Ensure canonical 10-agent roster exists with model='zed' and single admin portfolio_manager
      for (const a of CANONICAL_ROSTER_SEED) {
        await db.execute(sql`
          INSERT INTO trading.agents (
            id, name, role, group_category, shape, color, expression,
            description, system_prompt, model, is_admin, is_pinned, is_archived
          ) VALUES (
            ${a.id}, ${a.name}, ${a.role}, ${a.group_category}, ${a.shape}, ${a.color}, ${a.expression},
            ${a.description}, ${a.system_prompt}, ${a.model}, ${a.is_admin}, ${a.is_pinned}, false
          )
          ON CONFLICT (id) DO UPDATE SET
            model = COALESCE(NULLIF(trading.agents.model, ''), 'zed'),
            is_pinned = COALESCE(trading.agents.is_pinned, true),
            is_archived = COALESCE(trading.agents.is_archived, false)
        `);
      }

      logger.info('[trading-schema] PostgreSQL trading & dhan schema verified');
      return true;
    } catch (err) {
      schemaInitPromise = null;
      logger.warn('[trading-schema] ensureTradingSchema failed; falling back to local store', {
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  })();

  return schemaInitPromise;
}

export async function isDhanActiveInDb(projectId = 'trading', userId?: string): Promise<boolean> {
  if (!hasDatabase) {
    return !userId || userId === 'default' ? Boolean(config.DHAN_ACCESS_TOKEN) : false;
  }
  const normalizedUser = userId && userId !== 'default' ? userId : null;
  const connId = normalizedUser ? `${projectId}:${normalizedUser}:dhan` : `${projectId}:dhan`;
  try {
    const res = normalizedUser
      ? await db.execute(
          sql`SELECT id, status, expires_at FROM public.dhan_connections
              WHERE id = ${connId} OR (project_id = ${projectId} AND user_id = ${normalizedUser})
              LIMIT 1`,
        )
      : await db.execute(
          sql`SELECT id, status, expires_at FROM public.dhan_connections WHERE id = ${connId} LIMIT 1`,
        );
    const rows = resultRows<{ id: string; status: string; expires_at: string | null }>(res);
    const row = rows[0];
    if (!row) {
      return !normalizedUser && Boolean(config.DHAN_ACCESS_TOKEN);
    }
    if (row.status !== 'active') return false;
    if (row.expires_at && Date.now() >= new Date(row.expires_at).getTime()) {
      await db.execute(
        sql`UPDATE public.dhan_connections SET status = 'expired', disconnected_at = NOW(), updated_at = NOW() WHERE id = ${row.id}`,
      );
      return false;
    }
    return true;
  } catch {
    return !normalizedUser && Boolean(config.DHAN_ACCESS_TOKEN);
  }
}

export async function markDhanDisconnectedInDb(projectId = 'trading', userId?: string): Promise<void> {
  if (!hasDatabase) return;
  const normalizedUser = userId && userId !== 'default' ? userId : null;
  const connId = normalizedUser ? `${projectId}:${normalizedUser}:dhan` : `${projectId}:dhan`;
  try {
    await db.execute(
      sql`INSERT INTO public.dhan_connections (id, project_id, user_id, status, disconnected_at, updated_at)
          VALUES (${connId}, ${projectId}, ${normalizedUser}, 'disconnected', NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET status = 'disconnected', disconnected_at = NOW(), updated_at = NOW()`,
    );
  } catch {
    // Non-blocking fallback
  }
}

export async function upsertAgentInDb(input: {
  id: string;
  name: string;
  role: string;
  group_category: string;
  shape: string;
  color: string;
  expression: string;
  description: string;
  system_prompt: string | null;
  model: string;
  is_admin: boolean;
  is_pinned: boolean;
}): Promise<void> {
  if (!hasDatabase) return;
  if (input.is_admin) {
    await db.execute(sql`update trading.agents set is_admin = false`);
  }
  await db.execute(sql`
    insert into trading.agents (
      id, name, role, group_category, shape, color, expression,
      description, system_prompt, model, is_admin, is_pinned, is_archived,
      created_at, updated_at
    ) values (
      ${input.id}, ${input.name}, ${input.role}, ${input.group_category}, ${input.shape}, ${input.color}, ${input.expression},
      ${input.description}, ${input.system_prompt}, ${input.model}, ${input.is_admin}, ${input.is_pinned}, false,
      now(), now()
    )
    on conflict (id) do update set
      name = excluded.name,
      role = excluded.role,
      shape = excluded.shape,
      color = excluded.color,
      expression = excluded.expression,
      description = excluded.description,
      system_prompt = excluded.system_prompt,
      model = excluded.model,
      updated_at = now()
  `);
}

export async function patchAgentInDb(
  id: string,
  input: {
    clearPrompt: boolean;
    systemPrompt: string | null;
    name: string | null;
    role: string | null;
    shape: string | null;
    color: string | null;
    expression: string | null;
    description: string | null;
    model: string | null;
    isAdmin: boolean | null;
    isPinned: boolean | null;
    isArchived: boolean | null;
  },
): Promise<boolean> {
  if (!hasDatabase) return false;
  if (input.isAdmin === true) {
    await db.execute(sql`update trading.agents set is_admin = false where id != ${id}`);
  }
  const rows = await db.execute(sql`
    update trading.agents
    set
      system_prompt = case when ${input.clearPrompt} then ${input.systemPrompt} else system_prompt end,
      name = coalesce(${input.name}, name),
      role = coalesce(${input.role}, role),
      shape = coalesce(${input.shape}, shape),
      color = coalesce(${input.color}, color),
      expression = coalesce(${input.expression}, expression),
      description = coalesce(${input.description}, description),
      model = coalesce(${input.model}, model),
      is_admin = coalesce(${input.isAdmin}, is_admin),
      is_pinned = coalesce(${input.isPinned}, is_pinned),
      is_archived = coalesce(${input.isArchived}, is_archived),
      updated_at = now()
    where id = ${id}
    returning id
  `);
  return resultRows<{ id: string }>(rows).length > 0;
}

export async function archiveAgentInDb(id: string): Promise<boolean> {
  if (!hasDatabase) return false;
  const rows = await db.execute(sql`
    update trading.agents
    set is_archived = true, updated_at = now()
    where id = ${id}
    returning id
  `);
  return resultRows<{ id: string }>(rows).length > 0;
}

export async function listDecisionsFromDb(ticker: string, limit: number): Promise<Record<string, unknown>[]> {
  if (!hasDatabase) return [];
  const rows = await db.execute(sql`
    select d.ticker, d.agent_id, a.name as agent_name, d.decision, d.confidence, d.reasoning, d.risk_score, d.created_at
    from trading.swarm_decisions d
    left join trading.agents a on a.id = d.agent_id
    where ${ticker ? sql`d.ticker = ${ticker}` : sql`true`}
    order by d.created_at desc
    limit ${limit}
  `);
  return resultRows<Record<string, unknown>>(rows);
}

export async function countSwarmDecisionsInDb(): Promise<number> {
  if (!hasDatabase) return 0;
  const decisionsCount = await db.execute(sql`select count(*) as count from trading.swarm_decisions`).catch(() => null);
  const rows = resultRows<{ count: string }>(decisionsCount);
  return Number(rows[0]?.count ?? '0');
}
