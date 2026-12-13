/**
 * /v1/trading — the Tauric Swarm & Unified Bot Desk control surface.
 *
 * Serves:
 *   GET/POST/PATCH/DELETE /agents           — canonical 10-agent roster
 *   POST                  /swarm/run        — full Tauric pipeline run
 *   GET                   /swarm/runs/:id   — poll run status
 *   GET                   /swarm/decisions  — decision history
 *   POST                  /chat             — DM or sequential group chat (zed -> auto)
 *   GET/POST/PATCH/DELETE /groups*          — group CRUD + sequential /groups/:id/chat
 *   GET/POST              /approvals*       — HITL approval create + /:id/resolve + classify
 *   GET/POST/DELETE       /memory*          — caller-scoped persistent memory & policy
 *   GET/POST/DELETE       /skills*          — learned skills & execution
 *   GET/POST/DELETE       /routines*        — proactive scheduled routines
 *   GET/POST              /tasks*           — delegated teammate tasks
 *   GET/POST              /proactive/*      — proactive poll, trigger, SSE stream
 *   GET/POST/DELETE       /journal*         — trading journal & chart uploads
 */

import crypto from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { config } from '../config';
import { logger } from '../lib/logger';
import { hasDatabase } from '../shared/db';
import { chatComplete, normalizeModelAlias } from './freellm';
import { listAgents, runSwarmAnalysis, invalidateAgentsCache, type SwarmRunReport, type SwarmAgentRow } from './swarm';
import { emitBotEvent, checkBotComputerPermission, getProactiveResponse } from './events';
import {
  archiveAgentInDb,
  countSwarmDecisionsInDb,
  listDecisionsFromDb,
  patchAgentInDb,
  upsertAgentInDb,
} from './schema-bootstrap';
import {
  deleteJournalTrade,
  getJournalChartById,
  listJournalTrades,
  saveJournalTrade,
  uploadJournalChart,
} from './journal-service';
import {
  handleHonoTradingRequest,
  resolveCallerIdFromHeaders,
  store,
  type LlmDispatcher,
} from './trading-server-module';

export const tradingApp = new OpenAPIHono<AppEnv>();

export const freellmDispatcher: LlmDispatcher = async (
  modelId,
  messages,
  _apiKey,
  maxTokens,
  temperature,
  signal,
) => {
  const alias = normalizeModelAlias(modelId);
  const res = await chatComplete({
    model: alias.publicModel,
    messages: messages.map((m) => ({
      role: m.role === 'system' || m.role === 'assistant' ? m.role : 'user',
      content: m.content,
    })),
    maxTokens,
    temperature,
    signal,
  });
  if (res.ok) {
    return {
      ok: true,
      content: res.content,
      provider: res.providerName,
      model: res.model,
      resolved_model: res.resolvedModel,
      latencyMs: res.latencyMs,
    };
  }
  return {
    ok: false,
    content: '',
    provider: 'render-freellmapi',
    model: alias.publicModel,
    resolved_model: alias.upstreamModel,
    status: res.status,
    latencyMs: 0,
    error: res.error,
  };
};

type SwarmRunState =
  | { status: 'running'; ticker: string; startedAt: string }
  | { status: 'done'; ticker: string; startedAt: string; finishedAt: string; report: SwarmRunReport }
  | { status: 'error'; ticker: string; startedAt: string; finishedAt: string; error: string };

// replica-local: run results are client-polling state while decisions persist to DB.
const swarmRuns = new Map<string, SwarmRunState>();
const SWARM_RUNS_MAX = 50;

function registerSwarmRun(runId: string, ticker: string): void {
  if (swarmRuns.size >= SWARM_RUNS_MAX) {
    for (const [id, state] of swarmRuns) {
      if (state.status !== 'running') swarmRuns.delete(id);
      if (swarmRuns.size < SWARM_RUNS_MAX) break;
    }
  }
  swarmRuns.set(runId, { status: 'running', ticker, startedAt: new Date().toISOString() });
}

function startSwarmRun(runId: string, ticker: string, payload: Parameters<typeof runSwarmAnalysis>[0], analysisDate?: string): void {
  registerSwarmRun(runId, ticker);
  void runSwarmAnalysis(payload, analysisDate)
    .then((report) => {
      swarmRuns.set(runId, { status: 'done', ticker, startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), report });
    })
    .catch((e) => {
      swarmRuns.set(runId, { status: 'error', ticker, startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), error: String(e).slice(0, 400) });
    });
}

const jsonError = (c: Context<AppEnv>, status: number, error: string) =>
  c.json({ error }, status as 400 | 401 | 404 | 500 | 501 | 502 | 503 | 504);

tradingApp.get('/agents', async (c: Context<AppEnv>) => {
  try {
    if (hasDatabase) {
      try {
        const dbAgents = await listAgents();
        if (dbAgents.length > 0) {
          const enriched = dbAgents.map((a) => ({
            ...a,
            model: a.model || 'zed',
            pending_approvals_count: store.agents.get(a.id)?.pending_approvals_count ?? 0,
          }));
          return c.json({ agents: enriched });
        }
      } catch (err) {
        logger.warn('[trading/agents] DB read failed, falling back to local store', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    const resp = await handleHonoTradingRequest(c, freellmDispatcher);
    if (resp) return resp;
    return c.json({ agents: Array.from(store.agents.values()).filter((a) => !a.is_archived) });
  } catch (e) {
    return jsonError(c, 500, `agents: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.post('/agents', async (c: Context<AppEnv>) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError(c, 400, 'JSON body required');
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Custom Agent';
  const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'Trading Specialist';
  const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `agent_${Date.now()}`;
  const group_category = typeof body.group === 'string' ? body.group : 'Analysts';
  const shape = typeof body.shape === 'string' ? body.shape : 'orb';
  const color = typeof body.color === 'string' ? body.color : '#7C5CFF';
  const expression = typeof body.expression === 'string' ? body.expression : 'attentive';
  const description = typeof body.description === 'string' ? body.description : '';
  const system_prompt = typeof body.system_prompt === 'string' ? body.system_prompt : null;
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'zed';
  const is_admin = Boolean(body.is_admin || body.isAdmin);
  const is_pinned = body.is_pinned !== undefined ? Boolean(body.is_pinned) : body.isPinned !== undefined ? Boolean(body.isPinned) : true;

  try {
    if (hasDatabase) {
      await upsertAgentInDb({
        id,
        name,
        role,
        group_category,
        shape,
        color,
        expression,
        description,
        system_prompt,
        model,
        is_admin,
        is_pinned,
      }).catch((err) => {
        logger.warn('[trading/agents] DB upsert failed', { error: err instanceof Error ? err.message : String(err) });
      });
      invalidateAgentsCache();
      await emitBotEvent({
        bot_id: id,
        event_type: 'bot_created',
        payload: { name, role, model, timestamp: Date.now() },
      }).catch(() => {});
    }

    if (is_admin) {
      for (const a of store.agents.values()) a.is_admin = false;
    }
    const now = new Date().toISOString();
    const createdAgent = {
      id,
      name,
      role,
      group_category,
      shape,
      color,
      expression,
      description,
      system_prompt: system_prompt || `You are ${name}, a ${role} on the Tauric trading desk.`,
      model,
      is_admin,
      is_pinned,
      is_archived: false,
      pending_approvals_count: 0,
      created_at: now,
      updated_at: now,
    };
    store.agents.set(id, createdAgent);
    store.saveAgents();

    return c.json({
      created: true,
      id,
      name,
      role,
      agent: createdAgent,
      proactive_intro: getProactiveResponse('bot_created', name, role),
    }, 201);
  } catch (e) {
    return jsonError(c, 500, `agent create: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.patch('/agents/:id', async (c: Context<AppEnv>) => {
  const id = c.req.param('id') ?? '';
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError(c, 400, 'JSON body required');

  const hasPromptField = Object.prototype.hasOwnProperty.call(body, 'system_prompt');
  const systemPrompt =
    hasPromptField && typeof body.system_prompt === 'string' && body.system_prompt.trim()
      ? body.system_prompt.trim()
      : null;
  const clearPrompt = hasPromptField;
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null;
  const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : null;
  const shape = typeof body.shape === 'string' && body.shape.trim() ? body.shape.trim() : null;
  const color = typeof body.color === 'string' && body.color.trim() ? body.color.trim() : null;
  const expression = typeof body.expression === 'string' && body.expression.trim() ? body.expression.trim() : null;
  const description = typeof body.description === 'string' ? body.description.trim() : null;
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : null;
  const isAdmin = typeof body.isAdmin === 'boolean' ? body.isAdmin : typeof body.is_admin === 'boolean' ? body.is_admin : null;
  const isPinned = typeof body.isPinned === 'boolean' ? body.isPinned : typeof body.is_pinned === 'boolean' ? body.is_pinned : null;
  const isArchived = typeof body.isArchived === 'boolean' ? body.isArchived : typeof body.is_archived === 'boolean' ? body.is_archived : null;

  try {
    let found = false;
    if (hasDatabase) {
      found = await patchAgentInDb(id, {
        clearPrompt,
        systemPrompt,
        name,
        role,
        shape,
        color,
        expression,
        description,
        model,
        isAdmin,
        isPinned,
        isArchived,
      }).catch(() => false);
      invalidateAgentsCache();
    }

    const stored = store.agents.get(id);
    if (stored) {
      found = true;
      if (name) stored.name = name;
      if (role) stored.role = role;
      if (shape) stored.shape = shape;
      if (color) stored.color = color;
      if (expression) stored.expression = expression;
      if (description !== null) stored.description = description;
      if (clearPrompt) stored.system_prompt = systemPrompt;
      if (model) stored.model = model;
      if (isAdmin !== null) {
        if (isAdmin) {
          for (const [otherId, other] of store.agents) {
            if (otherId !== id) other.is_admin = false;
          }
        }
        stored.is_admin = isAdmin;
      }
      if (isPinned !== null) stored.is_pinned = isPinned;
      if (isArchived !== null) stored.is_archived = isArchived;
      stored.updated_at = new Date().toISOString();
      store.saveAgents();
    }

    if (!found) return jsonError(c, 404, `Unknown agent: ${id}`);
    return c.json({ updated: true, id, agent: stored });
  } catch (e) {
    return jsonError(c, 500, `agent update: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.delete('/agents/:id', async (c: Context<AppEnv>) => {
  const id = c.req.param('id') ?? '';
  try {
    let deleted = false;
    if (hasDatabase) {
      deleted = await archiveAgentInDb(id).catch(() => false);
      invalidateAgentsCache();
    }
    const stored = store.agents.get(id);
    if (stored) {
      stored.is_archived = true;
      stored.updated_at = new Date().toISOString();
      store.saveAgents();
      deleted = true;
    }
    if (!deleted) return jsonError(c, 404, `Unknown agent: ${id}`);
    return c.json({ deleted: true, id });
  } catch (e) {
    return jsonError(c, 500, `agent delete: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.post('/computer/execute', async (c: Context<AppEnv>) => {
  const reqId = c.req.header('X-Request-Id') || `req_${Date.now()}`;
  const sessionBotId = c.req.header('X-Kortix-Session-Bot') || (c.get('boundBotId' as never) as string | undefined) || 'unbound';
  const body = (await c.req.json().catch(() => null)) as { botId?: string; command?: string } | null;
  const command = body?.command || '';

  if (body?.botId && body.botId !== sessionBotId) {
    logger.warn(`[SecurityAudit] [req:${reqId}] Client spoof attempt: Session bot is '${sessionBotId}', but body claimed '${body.botId}'`);
  }

  const canUse = await checkBotComputerPermission(sessionBotId);
  if (!canUse) {
    return jsonError(
      c,
      403,
      `Permission denied: Bot '${sessionBotId}' is not authorized to execute computer commands. Terminal access is restricted to the Admin bot only.`,
    );
  }

  const hasSandbox = Boolean(config.ALLOWED_SANDBOX_PROVIDERS?.length);
  if (!hasSandbox) {
    return jsonError(c, 501, 'No execution sandbox configured in this environment');
  }

  const approvalId = `appr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  logger.info(`[KortixApproval] [req:${reqId}] Staged approval ${approvalId} for bot '${sessionBotId}'`, { command });

  return c.json({
    staged: true,
    approvalId,
    executionSandbox: 'daytona',
    status: 'pending_approval',
  });
});

tradingApp.post('/swarm/run', async (c: Context<AppEnv>) => {
  const body = (await c.req.json().catch(() => null)) as {
    ticker?: unknown;
    analystIds?: unknown;
    debateRounds?: unknown;
    note?: unknown;
    analysisDate?: unknown;
    executor?: unknown;
  } | null;
  const ticker = typeof body?.ticker === 'string' ? body.ticker.trim() : '';
  if (!ticker || ticker.length > 12) return jsonError(c, 400, 'ticker required (1-12 chars)');

  const payload = {
    ticker,
    analystIds: Array.isArray(body?.analystIds)
      ? body.analystIds.filter((x): x is string => typeof x === 'string')
      : undefined,
    debateRounds: typeof body?.debateRounds === 'number' ? body.debateRounds : undefined,
    note: typeof body?.note === 'string' ? body.note : undefined,
    executor: typeof body?.executor === 'string' ? body.executor : undefined,
  };
  const analysisDate = typeof body?.analysisDate === 'string' ? body.analysisDate : undefined;

  const runId = `swarm_${Date.now()}_${ticker}`;
  startSwarmRun(runId, ticker, payload, analysisDate);
  return c.json({ run_id: runId, status: 'running', ticker }, 202 as const);
});

tradingApp.get('/swarm/runs/:id', async (c: Context<AppEnv>) => {
  const id = c.req.param('id') ?? '';
  if (!id) return jsonError(c, 400, 'run id required');
  const state = swarmRuns.get(id);
  if (!state) {
    return jsonError(c, 404, 'Unknown or expired run (process restarted or pruned) — read /swarm/decisions instead');
  }
  if (state.status === 'running') {
    return c.json({ run_id: id, status: 'running', ticker: state.ticker, started_at: state.startedAt });
  }
  if (state.status === 'error') {
    return c.json({ run_id: id, status: 'error', ticker: state.ticker, error: state.error, finished_at: state.finishedAt });
  }
  return c.json({
    run_id: id,
    status: 'done',
    ticker: state.ticker,
    started_at: state.startedAt,
    finished_at: state.finishedAt,
    report: state.report,
  });
});

tradingApp.get('/swarm/decisions', async (c: Context<AppEnv>) => {
  const ticker = c.req.query('ticker')?.trim().toUpperCase() ?? '';
  const limitRaw = Number(c.req.query('limit') ?? '50');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;
  try {
    const decisions = await listDecisionsFromDb(ticker, limit);
    return c.json({ decisions });
  } catch (e) {
    return jsonError(c, 500, `decisions: ${String(e).slice(0, 200)}`);
  }
});

function signChainToken(payload: { chainId: string; hopCount: number }): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', config.INTERNAL_SERVICE_KEY).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyChainToken(token: string): { chainId: string; hopCount: number } {
  const [data, sig] = token.split('.');
  if (!data || !sig) throw new Error('Invalid token');
  const expectedSig = crypto.createHmac('sha256', config.INTERNAL_SERVICE_KEY).update(data).digest('base64url');
  if (sig !== expectedSig) throw new Error('Invalid signature');
  return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
}

tradingApp.post('/chat', async (c: Context<AppEnv>) => {
  const reqId = c.req.header('X-Request-Id') || `req_${Date.now()}`;
  const incomingChainHeader = c.req.header('X-Kortix-Chain-Token');
  let chainId = '';
  let serverHopCount = 1;

  if (incomingChainHeader) {
    try {
      const parsed = verifyChainToken(incomingChainHeader);
      chainId = parsed.chainId;
      serverHopCount = parsed.hopCount + 1;
    } catch {
      chainId = `chain_${Date.now()}`;
      serverHopCount = 1;
    }
  } else {
    chainId = `chain_${Date.now()}`;
    serverHopCount = 1;
  }

  if (serverHopCount > 3) {
    logger.warn(`[HopCapExceeded] [req:${reqId}] Chain ${chainId} exceeded maximum 3 hops (attempted hop ${serverHopCount}).`);
    return jsonError(c, 400, `Max cross-bot delegation hops (3) exceeded on chain ${chainId}`);
  }

  const nextChainToken = signChainToken({ chainId, hopCount: serverHopCount });
  c.header('X-Kortix-Chain-Token', nextChainToken);
  c.header('X-Kortix-Hop-Count', String(serverHopCount));

  const resp = await handleHonoTradingRequest(c, freellmDispatcher);
  if (resp) return resp;
  return jsonError(c, 500, 'chat handler failed');
});

tradingApp.get('/team/export', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, freellmDispatcher);
  if (resp) return resp;
  try {
    const agents = await listAgents();
    return c.json({ export_version: '1.0', exported_at: new Date().toISOString(), agents });
  } catch (e) {
    return jsonError(c, 500, `team export: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.post('/team/import', async (c: Context<AppEnv>) => {
  const cloned = c.req.raw.clone();
  const body = (await cloned.json().catch(() => null)) as { agents?: SwarmAgentRow[] } | null;
  if (!body?.agents || !Array.isArray(body.agents)) {
    return jsonError(c, 400, 'Invalid import package; agents array required');
  }
  if (hasDatabase) {
    for (const a of body.agents) {
      if (!a.id || !a.name) continue;
      await upsertAgentInDb({
        id: a.id,
        name: a.name,
        role: a.role || 'Specialist',
        group_category: a.group_category || 'Analysts',
        shape: a.shape || 'pebble',
        color: a.color || '#10B981',
        expression: a.expression || 'attentive',
        description: a.description || '',
        system_prompt: a.system_prompt || null,
        model: a.model || 'zed',
        is_admin: Boolean(a.is_admin),
        is_pinned: Boolean(a.is_pinned),
      }).catch(() => {});
    }
    invalidateAgentsCache();
  }
  const resp = await handleHonoTradingRequest(c, freellmDispatcher);
  if (resp) return resp;
  return c.json({ imported: true, count: body.agents.length });
});

tradingApp.get('/team/metrics', async (c: Context<AppEnv>) => {
  try {
    const agents = hasDatabase ? await listAgents().catch(() => Array.from(store.agents.values())) : Array.from(store.agents.values());
    const totalDecisions = await countSwarmDecisionsInDb().catch(() => 0);
    return c.json({
      total_agents: agents.length,
      active_agents: agents.filter((a) => !a.is_archived).length,
      admin_agent: agents.find((a) => a.is_admin)?.id || 'portfolio_manager',
      total_decisions: totalDecisions,
      active_runs: swarmRuns.size,
    });
  } catch (e) {
    return jsonError(c, 500, `metrics: ${String(e).slice(0, 200)}`);
  }
});

function nullableTrimmedText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function finiteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function positiveNumberOrNull(value: unknown): number | null {
  const num = finiteNumberOrNull(value);
  return num !== null && num > 0 ? num : null;
}

function finiteNumberOr(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

const VALID_DIRECTIONS = new Set(['Buy', 'Sell', 'Long', 'Short']);
const VALID_SOURCES = new Set(['manual', 'auto']);

tradingApp.get('/journal', async (c: Context<AppEnv>) => {
  const projectId = c.req.query('projectId') ?? null;
  const limitRaw = Number(c.req.query('limit') ?? '200');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 200;
  try {
    if (!hasDatabase) return c.json({ trades: [] });
    const trades = await listJournalTrades(projectId, limit);
    return c.json({ trades });
  } catch (e) {
    return jsonError(c, 500, `journal get: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.post('/journal', async (c: Context<AppEnv>) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError(c, 400, 'JSON body required');

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  const id = typeof body.id === 'string' && uuidRegex.test(body.id) ? body.id : crypto.randomUUID();
  const projectId = nullableTrimmedText(body.project_id) ?? nullableTrimmedText(body.projectId);
  const rawEntryDate = String(body.entry_date || body.entryDate || '').split('T')[0];
  const entryDate = dateRegex.test(rawEntryDate) ? rawEntryDate : new Date().toISOString().split('T')[0];
  const entryTime = nullableTrimmedText(body.entry_time ?? body.entryTime) ?? '09:30';
  const rawExitDate = body.exit_date || body.exitDate;
  const exitDate =
    typeof rawExitDate === 'string' && dateRegex.test(rawExitDate.split('T')[0])
      ? rawExitDate.split('T')[0]
      : null;
  const exitTime = nullableTrimmedText(body.exit_time ?? body.exitTime);
  const instrument = String(body.instrument || 'EURUSD').trim().toUpperCase();
  if (!instrument) return jsonError(c, 400, 'instrument is required');

  const rawDirection = String(body.direction || 'Buy');
  const direction = VALID_DIRECTIONS.has(rawDirection) ? rawDirection : 'Buy';
  const rawFollowed = body.followed_plan ?? body.followedPlan;
  const followedPlan = rawFollowed === undefined || rawFollowed === null ? true : Boolean(rawFollowed);
  const confluences = Array.isArray(body.confluences)
    ? body.confluences.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const mistakes = Array.isArray(body.mistakes)
    ? body.mistakes.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const splitOrdersArr = Array.isArray(body.split_orders)
    ? body.split_orders
    : Array.isArray(body.splitOrders)
      ? body.splitOrders
      : [];
  const rawSource = String(body.source || 'manual');

  try {
    const trade = await saveJournalTrade({
      id,
      projectId,
      entryDate,
      entryTime,
      exitDate,
      exitTime,
      instrument,
      direction,
      lots: Math.max(0, finiteNumberOr(body.lots, 0)),
      entryPrice: finiteNumberOr(body.entry_price ?? body.entryPrice, 0),
      exitPrice: finiteNumberOr(body.exit_price ?? body.exitPrice, 0),
      stopLoss: positiveNumberOrNull(body.stop_loss ?? body.stopLoss),
      takeProfit: positiveNumberOrNull(body.take_profit ?? body.takeProfit),
      pnl: finiteNumberOr(body.pnl, 0),
      riskR: finiteNumberOrNull(body.risk_r ?? body.riskR),
      returnR: finiteNumberOrNull(body.return_r ?? body.returnR),
      swap: finiteNumberOr(body.swap, 0),
      commission: finiteNumberOr(body.commission, 0),
      followedPlan,
      planName: nullableTrimmedText(body.plan_name ?? body.planName),
      confluences,
      tradeManagement: nullableTrimmedText(body.trade_management ?? body.tradeManagement),
      mistakes,
      entryEmotion: nullableTrimmedText(body.entry_emotion ?? body.entryEmotion),
      exitEmotion: nullableTrimmedText(body.exit_emotion ?? body.exitEmotion),
      notes: typeof body.notes === 'string' && body.notes.trim().length > 0 ? body.notes : null,
      chartHtf: nullableTrimmedText(body.chart_htf ?? body.chartHtf),
      chartMtf: nullableTrimmedText(body.chart_mtf ?? body.chartMtf),
      chartLtf: nullableTrimmedText(body.chart_ltf ?? body.chartLtf),
      session: nullableTrimmedText(body.session) ?? 'London',
      duration: nullableTrimmedText(body.duration),
      splitOrders: JSON.stringify(splitOrdersArr),
      source: VALID_SOURCES.has(rawSource) ? rawSource : 'manual',
    });
    return c.json({ trade });
  } catch (e) {
    return jsonError(c, 500, `journal save: ${String(e).slice(0, 200)}`);
  }
});

const ALLOWED_CHART_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const VALID_CHART_TIMEFRAMES = new Set(['htf', 'mtf', 'ltf', 'chart']);
const MAX_JOURNAL_CHART_BYTES = 15 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const tradingChartsPublicApp = new OpenAPIHono<AppEnv>();

tradingChartsPublicApp.get('/:id', async (c: Context<AppEnv>) => {
  const id = (c.req.param('id') ?? '').trim();
  if (!UUID_REGEX.test(id)) return jsonError(c, 400, 'Valid UUID required');
  try {
    const chart = await getJournalChartById(id);
    if (!chart) return jsonError(c, 404, 'Chart image not found');
    return new Response(new Uint8Array(chart.data), {
      status: 200,
      headers: {
        'Content-Type': chart.mimeType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (e) {
    return jsonError(c, 500, `journal chart fetch: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.post('/journal/upload', async (c: Context<AppEnv>) => {
  try {
    const formData = await c.req.formData().catch(() => null);
    if (!formData) return jsonError(c, 400, 'multipart form-data required');

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof Blob)) return jsonError(c, 400, 'Image file field "file" is required');
    if (fileEntry.size <= 0) return jsonError(c, 400, 'Uploaded image is empty');
    if (fileEntry.size > MAX_JOURNAL_CHART_BYTES) return jsonError(c, 400, 'Image exceeds 15MB maximum upload limit');

    const mime = (fileEntry.type || '').toLowerCase().trim();
    const ext = ALLOWED_CHART_MIME_TO_EXT[mime];
    if (!ext) return jsonError(c, 400, 'Unsupported image type — expected PNG, JPEG, WebP, or GIF');

    const tfRaw = String(formData.get('timeframe') || 'chart').toLowerCase().trim();
    const timeframe = VALID_CHART_TIMEFRAMES.has(tfRaw) ? tfRaw : 'chart';
    const userId = String(c.get('userId') || resolveCallerIdFromHeaders({}) || 'trader').replace(/[^a-zA-Z0-9_-]/g, '');
    const bytes = await fileEntry.arrayBuffer();

    const uploaded = await uploadJournalChart({ userId, timeframe, mime, ext, bytes });
    return c.json(uploaded);
  } catch (e) {
    return jsonError(c, 500, `journal upload: ${String(e).slice(0, 200)}`);
  }
});

tradingApp.delete('/journal/:id', async (c: Context<AppEnv>) => {
  const id = c.req.param('id') ?? '';
  if (!id || !UUID_REGEX.test(id)) return jsonError(c, 400, 'Valid UUID required');
  try {
    const deleted = await deleteJournalTrade(id);
    if (!deleted) return jsonError(c, 404, `Trade not found: ${id}`);
    return c.json({ deleted: true, id });
  } catch (e) {
    return jsonError(c, 500, `journal delete: ${String(e).slice(0, 200)}`);
  }
});

// Unified delegation for all Grok/Maus/Bops desk surfaces:
// /groups*, /agent-groups*, /approvals*, /memory*, /skills*, /routines*,
// /tasks*, /proactive/*, /messages, /connector-grants, /usage, /computer
tradingApp.all('/*', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, freellmDispatcher);
  if (resp) return resp;
  return jsonError(c, 404, `Unknown trading route: ${c.req.path}`);
});
