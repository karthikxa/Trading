import {
  pgSchema,
  pgTable,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const tradingSchema = pgSchema('trading');

export const tradingAgents = tradingSchema.table('agents', {
  id: text('id').primaryKey().notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  groupCategory: text('group_category').default('Analysts').notNull(),
  shape: text('shape').default('circle').notNull(),
  color: text('color').default('#10B981').notNull(),
  expression: text('expression').default('attentive').notNull(),
  description: text('description'),
  systemPrompt: text('system_prompt'),
  model: text('model').default('zed').notNull(),
  isAdmin: boolean('is_admin').default(false).notNull(),
  isPinned: boolean('is_pinned').default(true).notNull(),
  isArchived: boolean('is_archived').default(false).notNull(),
  pendingApprovalsCount: integer('pending_approvals_count').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const tradingSwarmDecisions = tradingSchema.table(
  'swarm_decisions',
  {
    id: uuid('id').defaultRandom().primaryKey().notNull(),
    ticker: text('ticker').notNull(),
    agentId: text('agent_id').notNull(),
    decision: text('decision').notNull(),
    confidence: doublePrecision('confidence').default(0).notNull(),
    reasoning: text('reasoning').default('').notNull(),
    riskScore: doublePrecision('risk_score').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [index('idx_trading_swarm_decisions_ticker_created').on(table.ticker, table.createdAt)],
);

export const tradingSwarmRuns = tradingSchema.table('swarm_runs', {
  id: text('id').primaryKey().notNull(),
  ticker: text('ticker').notNull(),
  status: text('status').default('running').notNull(),
  debateRounds: integer('debate_rounds').default(1).notNull(),
  signal: text('signal'),
  confidence: doublePrecision('confidence'),
  note: text('note'),
  phaseLogs: jsonb('phase_logs').$type<unknown[]>().default([]).notNull(),
  votes: jsonb('votes').$type<unknown[]>().default([]).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const tradingBotEvents = tradingSchema.table(
  'bot_events',
  {
    eventId: text('event_id').primaryKey().notNull(),
    botId: text('bot_id').notNull(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
    status: text('status').default('pending').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [index('idx_trading_bot_events_bot_created').on(table.botId, table.createdAt)],
);

export const tradingBotMessages = tradingSchema.table(
  'bot_messages',
  {
    id: text('id').default(sql`gen_random_uuid()::text`).primaryKey().notNull(),
    projectId: text('project_id').default('b0000000-0000-0000-0000-000000000001').notNull(),
    sessionId: text('session_id').notNull(),
    callerId: text('caller_id').default('default').notNull(),
    agentId: text('agent_id').notNull(),
    agentName: text('agent_name').notNull(),
    sender: text('sender').notNull(),
    content: text('content').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [index('idx_trading_bot_messages_session_created').on(table.sessionId, table.createdAt)],
);

export const tradingGroups = tradingSchema.table('groups', {
  id: text('id').primaryKey().notNull(),
  name: text('name').notNull(),
  description: text('description').default('').notNull(),
  agentIds: jsonb('agent_ids').$type<string[]>().default([]).notNull(),
  isArchived: boolean('is_archived').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const tradingApprovals = tradingSchema.table(
  'approvals',
  {
    id: text('id').primaryKey().notNull(),
    callerId: text('caller_id').default('default').notNull(),
    agentId: text('agent_id').notNull(),
    agentName: text('agent_name').notNull(),
    actionType: text('action_type').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().default({}).notNull(),
    status: text('status').default('pending').notNull(),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'string' }),
  },
  (table) => [index('idx_trading_approvals_status').on(table.status, table.createdAt)],
);

export const tradingMemory = tradingSchema.table(
  'memory',
  {
    id: text('id').primaryKey().notNull(),
    callerId: text('caller_id').default('default').notNull(),
    scope: text('scope').default('workspace').notNull(),
    agentId: text('agent_id'),
    key: text('key').notNull(),
    value: text('value').notNull(),
    source: text('source').default('user').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [index('idx_trading_memory_caller').on(table.callerId, table.updatedAt)],
);

export const tradingRoutines = tradingSchema.table('routines', {
  id: text('id').primaryKey().notNull(),
  callerId: text('caller_id').default('default').notNull(),
  name: text('name').notNull(),
  agentId: text('agent_id').notNull(),
  instruction: text('instruction').notNull(),
  intervalMs: integer('interval_ms').default(3600000).notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  nextRunAt: timestamp('next_run_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  lastRunAt: timestamp('last_run_at', { withTimezone: true, mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const tradingTasks = tradingSchema.table('tasks', {
  id: text('id').primaryKey().notNull(),
  callerId: text('caller_id').default('default').notNull(),
  sessionId: text('session_id').notNull(),
  fromAgent: text('from_agent').notNull(),
  toAgent: text('to_agent').notNull(),
  instruction: text('instruction').notNull(),
  status: text('status').default('queued').notNull(),
  result: text('result'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const dhanConnections = pgTable(
  'dhan_connections',
  {
    id: text('id').primaryKey().notNull(),
    projectId: text('project_id').default('trading').notNull(),
    userId: text('user_id'),
    clientId: text('client_id'),
    accessToken: text('access_token'),
    status: text('status').default('disconnected').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }),
    connectedAt: timestamp('connected_at', { withTimezone: true, mode: 'string' }),
    disconnectedAt: timestamp('disconnected_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_dhan_connections_project_user')
      .on(table.projectId, table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
  ],
);

export const dhanOrders = pgTable(
  'dhan_orders',
  {
    id: text('id').default(sql`gen_random_uuid()::text`).primaryKey().notNull(),
    projectId: text('project_id').default('trading').notNull(),
    userId: text('user_id'),
    connectionId: text('connection_id'),
    dhanOrderId: text('dhan_order_id'),
    symbol: text('symbol').notNull(),
    securityId: text('security_id'),
    exchangeSegment: text('exchange_segment').default('NSE_EQ').notNull(),
    transactionType: text('transaction_type').notNull(),
    orderType: text('order_type').default('MARKET').notNull(),
    productType: text('product_type').default('INTRADAY').notNull(),
    quantity: integer('quantity').notNull(),
    price: doublePrecision('price').default(0),
    triggerPrice: doublePrecision('trigger_price').default(0),
    status: text('status').default('PENDING').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
  },
  (table) => [index('idx_dhan_orders_project_user_created').on(table.projectId, table.userId, table.createdAt)],
);
