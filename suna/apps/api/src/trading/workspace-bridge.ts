import { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { tradingCallerAuth } from './caller-auth';
import { hasDatabase } from '../shared/db';
import { isSelfHostOperatorEmail } from '../shared/self-host-operator';
import { isDhanActiveInDb, markDhanDisconnectedInDb } from './schema-bootstrap';
import { chatComplete, normalizeModelAlias } from './freellm';
import { handleHonoTradingRequest, resolveCallerIdFromHeaders, type LlmDispatcher } from './trading-server-module';

export const workspaceBridgeApp = new OpenAPIHono<AppEnv>();

// The bridge serves project, session, connector and billing data. Every route
// needs an authenticated principal: tradingCallerAuth accepts Supabase Bearer
// JWTs, HMAC-signed zed_google_session cookies, or local dev caller scopes,
// and in Render production refuses unauthenticated requests.
workspaceBridgeApp.use('*', tradingCallerAuth);

function isMember(c: Context<AppEnv>): boolean {
  const userId = c.get('userId');
  return typeof userId === 'string' && userId.length > 0;
}

function isAdminUser(c: Context<AppEnv>): boolean {
  if (!isMember(c)) return false;
  return isSelfHostOperatorEmail(c.get('userEmail'));
}

function role(c: Context<AppEnv>): 'admin' | 'member' | 'guest' {
  if (!isMember(c)) return 'guest';
  return isAdminUser(c) ? 'admin' : 'member';
}

/** Read actions are open to any member; writes and unknown actions need an operator. */
function actionAllowed(c: Context<AppEnv>, action: string): boolean {
  if (!isMember(c)) return false;
  if (action.endsWith('.read')) return true;
  return isAdminUser(c);
}

const bridgeLlmDispatcher: LlmDispatcher = async (modelId, messages, _apiKey, maxTokens, temperature, signal) => {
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

function callerIdForContext(c: Context<AppEnv>): string {
  const headers: Record<string, string | undefined> = {};
  c.req.raw.headers.forEach((v, k) => {
    headers[k.toLowerCase()] = v;
  });
  const verified = c.get('userId');
  if (typeof verified === 'string' && verified && verified !== '1dc72198-0f05-40e0-80b0-490f72abd5af') {
    headers['x-kortix-verified-user-id'] = verified;
  }
  return resolveCallerIdFromHeaders(headers);
}

// 1. Projects Detail & Summary
const handleProjectSummary = (c: Context<AppEnv>) => {
  const pId = c.req.param('projectId') || 'trading';
  const normalizedId =
    pId === 'trading' || pId === 'trading-desk' || pId === 'desk'
      ? 'b0000000-0000-0000-0000-000000000001'
      : pId;
  const projectObj = {
    id: normalizedId,
    name: 'Trading Desk',
    slug: 'trading-desk',
    icon: null,
    icon_glyph: null,
    account_id: 'acc-default-workspace',
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: new Date().toISOString(),
  };
  return c.json(
    {
      ...projectObj,
      project: projectObj,
      config: {
        default_agent: 'portfolio_manager',
        open_code_default_agent: 'portfolio_manager',
        skills: [],
        commands: [],
        agents: [],
      },
      role: role(c),
    },
    200,
  );
};

workspaceBridgeApp.get('/projects/:projectId', handleProjectSummary);
workspaceBridgeApp.get('/projects/:projectId/detail', handleProjectSummary);

// 2. Project Config
workspaceBridgeApp.get('/projects/:projectId/config', (c: Context<AppEnv>) => {
  return c.json(
    {
      default_agent: 'portfolio_manager',
      open_code_default_agent: 'portfolio_manager',
      skills: [],
      commands: [],
      agents: [],
    },
    200,
  );
});

// 3. Project Cans (Permissions)
const buildCans = (c: Context<AppEnv>) => {
  const member = isMember(c);
  const admin = isAdminUser(c);
  return {
    allowed: member,
    cans: {
      // Canonical leaf actions consumed by @kortix/sdk useCans().
      'project.read': { allowed: member },
      'project.write': { allowed: admin },
      'project.settings.write': { allowed: admin },
      'project.members.read': { allowed: member },
      'project.members.manage': { allowed: admin },
      'project.connector.read': { allowed: member },
      'project.connector.write': { allowed: admin },
      'project.connector.connections.manage': { allowed: admin },
      'project.file.read': { allowed: member },
      'project.file.write': { allowed: admin },
      'project.agent.read': { allowed: member },
      'project.agent.write': { allowed: admin },
      'project.session.read': { allowed: member },
      'project.session.start': { allowed: member },
      'project.session.stop': { allowed: member },
      // Legacy snake_case aliases kept for the trading bridge UI.
      project_settings_write: { allowed: admin },
      project_members_write: { allowed: admin },
      project_connectors_write: { allowed: admin },
      project_files_write: { allowed: admin },
      project_drives_write: { allowed: admin },
      project_agents_write: { allowed: admin },
    },
  };
};
const handleCans = (c: Context<AppEnv>) => c.json(buildCans(c), 200);
workspaceBridgeApp.get('/projects/:projectId/cans', handleCans);
workspaceBridgeApp.post('/projects/:projectId/cans', handleCans);
workspaceBridgeApp.get('/cans', handleCans);
workspaceBridgeApp.post('/cans', handleCans);

// 4. Feature Flags (project_channels & agent_rooms enabled)
const handleFeatureFlags = (c: Context<AppEnv>) => {
  return c.json(
    {
      flags: {
        drives: true,
        reminders: true,
        loops: true,
        connectors: true,
        custom_agents: true,
        project_channels: true,
        agent_rooms: true,
      },
    },
    200,
  );
};
workspaceBridgeApp.get('/projects/:projectId/feature-flags', handleFeatureFlags);
workspaceBridgeApp.get('/feature-flags', handleFeatureFlags);

// 5. Apps list
workspaceBridgeApp.get('/projects/:projectId/apps', (c: Context<AppEnv>) => c.json({ apps: [] }, 200));
workspaceBridgeApp.post('/projects/:projectId/apps', (c: Context<AppEnv>) => c.json({ app: null }, 200));

// 6. Real Sessions & Project Rooms (delegated to unified engine — no [] stubs!)
workspaceBridgeApp.all('/projects/:projectId/sessions', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ error: 'Not found' }, 404);
});
workspaceBridgeApp.all('/projects/:projectId/sessions/*', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ error: 'Not found' }, 404);
});
workspaceBridgeApp.all('/projects/:projectId/rooms', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ error: 'Not found' }, 404);
});
workspaceBridgeApp.all('/projects/:projectId/rooms/*', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ error: 'Not found' }, 404);
});

// 7. IAM Effective Permissions
workspaceBridgeApp.get('/accounts/:accountId/iam/members/:userId/effective', (c: Context<AppEnv>) => {
  const action = c.req.query('action') || 'project.read';
  return c.json({ allowed: actionAllowed(c, action), reason: null, action }, 200);
});

workspaceBridgeApp.post('/accounts/:accountId/iam/members/:userId/effective:batch', async (c: Context<AppEnv>) => {
  let probes: Array<{ action: string; resourceType?: string; resourceId?: string }> = [];
  try {
    const body = (await c.req.json()) as { probes?: typeof probes };
    probes = body.probes || [];
  } catch {}
  const results = probes.map((p) => ({
    action: p.action,
    resource_type: p.resourceType ?? 'project',
    resource_id: p.resourceId ?? null,
    allowed: actionAllowed(c, p.action),
    reason: null,
  }));
  return c.json({ results }, 200);
});

// 8. Billing account state
const handleBillingState = (c: Context<AppEnv>) => {
  return c.json(
    {
      can_manage_billing: true,
      subscription: { can_purchase_credits: true, tier: 'enterprise' },
      credits: { balance: 1000000 },
    },
    200,
  );
};
workspaceBridgeApp.get('/billing/account-state', handleBillingState);
workspaceBridgeApp.get('/billing/account-state/minimal', handleBillingState);

// 9. Per-Caller Isolated Connectors API (DB primary when configured, else caller-scoped store)
async function checkDhanConnected(c: Context<AppEnv>): Promise<boolean> {
  const projectId = c.req.param('projectId') || 'trading';
  const callerId = callerIdForContext(c);
  if (hasDatabase) {
    return isDhanActiveInDb(projectId, callerId);
  }
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  if (!resp) return false;
  const data = (await resp.json().catch(() => ({}))) as { connectors?: unknown[]; connector?: { state?: string }; connections?: unknown[]; connected?: boolean };
  if (Array.isArray(data.connectors)) return data.connectors.length > 0;
  if (data.connector) return data.connector.state === 'connected';
  if (Array.isArray(data.connections)) return data.connections.length > 0;
  return Boolean(data.connected);
}

workspaceBridgeApp.get('/connectors/projects/:projectId/connectors', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  if (!isConnected) return c.json({ connectors: [] }, 200);
  return c.json(
    {
      connectors: [
        {
          slug: 'dhan',
          name: 'Dhan',
          provider: 'composio',
          iconUrl: '/logos/dhan.svg',
          status: 'active',
          state: 'connected',
          credentialMode: 'member',
          authorizationStrategy: 'member',
          sensitive: true,
          secretSet: true,
          actions: [
            { name: 'fundlimit', description: 'Real-time Cash balance & Collateral Limit' },
            { name: 'orders', description: 'Real-time Order Book and Trade History' },
            { name: 'positions', description: 'Real-time Open and Closed Positions' },
            { name: 'holdings', description: 'Demat Equity Holdings portfolio' },
            { name: 'placeorder', description: 'Execute Limit & Market orders' },
          ],
        },
      ],
    },
    200,
  );
});

workspaceBridgeApp.get('/connectors/projects/:projectId/connectors/:slug', async (c: Context<AppEnv>) => {
  const slug = c.req.param('slug') ?? '';
  if (slug !== 'dhan' && !slug.startsWith('dhan-')) {
    return c.json({ detail: 'Connector not found' }, 404);
  }
  const isConnected = await checkDhanConnected(c);
  return c.json(
    {
      connector: {
        slug,
        name: 'Dhan',
        provider: 'composio',
        iconUrl: '/logos/dhan.svg',
        status: isConnected ? 'active' : 'needs_auth',
        state: isConnected ? 'connected' : 'needs_account',
        credentialMode: 'member',
        authorizationStrategy: 'member',
        sensitive: true,
        secretSet: isConnected,
        actions: [
          { name: 'fundlimit', description: 'Real-time Cash balance & Collateral Limit' },
          { name: 'orders', description: 'Real-time Order Book and Trade History' },
          { name: 'positions', description: 'Real-time Open and Closed Positions' },
          { name: 'holdings', description: 'Demat Equity Holdings portfolio' },
          { name: 'placeorder', description: 'Execute Limit & Market orders' },
        ],
      },
    },
    200,
  );
});

workspaceBridgeApp.delete('/connectors/projects/:projectId/connectors/:slug', async (c: Context<AppEnv>) => {
  const slug = c.req.param('slug') ?? '';
  const projectId = c.req.param('projectId') || 'trading';
  const callerId = callerIdForContext(c);
  if (slug === 'dhan' || slug.startsWith('dhan-')) {
    if (hasDatabase) await markDhanDisconnectedInDb(projectId, callerId);
    await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  }
  return c.json({ ok: true, deleted: slug }, 200);
});

workspaceBridgeApp.put('/projects/:projectId/connections/:connectionId/revoke', async (c: Context<AppEnv>) => {
  const projectId = c.req.param('projectId') || 'trading';
  const callerId = callerIdForContext(c);
  if (hasDatabase) await markDhanDisconnectedInDb(projectId, callerId);
  await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return c.json({ ok: true }, 200);
});

workspaceBridgeApp.get('/projects/:projectId/connections', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  const callerId = callerIdForContext(c);
  if (!isConnected) return c.json({ connections: [] }, 200);
  return c.json(
    {
      connections: [
        {
          connection_id: `dhan-conn-${callerId}`,
          connector_id: 'dhan',
          slug: 'dhan',
          label: 'Dhan',
          status: 'active',
          owner_type: 'member',
          owner_id: callerId,
          is_default: true,
        },
      ],
    },
    200,
  );
});

workspaceBridgeApp.get('/projects/:projectId/connections/all', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  const callerId = callerIdForContext(c);
  if (!isConnected) return c.json({ connections: [] }, 200);
  return c.json(
    {
      connections: [
        {
          connection_id: `dhan-conn-${callerId}`,
          connector_id: 'dhan',
          slug: 'dhan',
          label: 'Dhan',
          status: 'active',
          owner_type: 'member',
          owner_id: callerId,
          is_default: true,
        },
      ],
    },
    200,
  );
});

workspaceBridgeApp.post('/projects/:projectId/connections', async (c: Context<AppEnv>) => {
  const body = (await c.req.json().catch(() => ({}))) as { label?: string };
  const callerId = callerIdForContext(c);
  return c.json(
    {
      connection_id: `dhan-conn-${callerId}`,
      connector_id: 'dhan',
      slug: 'dhan',
      label: body?.label || 'Dhan',
      status: 'needs_auth',
      owner_type: 'project',
      owner_id: null,
      is_default: true,
    },
    200,
  );
});

workspaceBridgeApp.post('/projects/:projectId/connections/me', async (c: Context<AppEnv>) => {
  const body = (await c.req.json().catch(() => ({}))) as { label?: string };
  const callerId = callerIdForContext(c);
  return c.json(
    {
      connection_id: `dhan-conn-${callerId}`,
      connector_id: 'dhan',
      slug: 'dhan',
      label: body?.label || 'Dhan',
      status: 'needs_auth',
      owner_type: 'member',
      owner_id: callerId,
      is_default: true,
    },
    200,
  );
});

workspaceBridgeApp.post('/projects/:projectId/connections/:connectionId/connect', (c: Context<AppEnv>) => {
  const projectId = c.req.param('projectId') || 'trading';
  const returnTo = encodeURIComponent(`/projects/${projectId}/admin/connectors/dhan/dhan`);
  return c.json(
    {
      connectUrl: `/api/dhan/auth/start?returnTo=${returnTo}`,
      connectionId: c.req.param('connectionId') || 'dhan-conn-1',
      connected: false,
    },
    200,
  );
});

workspaceBridgeApp.post('/projects/:projectId/connections/:connectionId/finalize', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  return c.json(
    {
      connected: isConnected,
      status: isConnected ? 'active' : 'pending',
      connectionId: c.req.param('connectionId') || 'dhan-conn-1',
    },
    200,
  );
});

workspaceBridgeApp.post('/connectors/projects/:projectId/connectors/:slug/connect', (c: Context<AppEnv>) => {
  const projectId = c.req.param('projectId') || 'trading';
  const returnTo = encodeURIComponent(`/projects/${projectId}/admin/connectors/dhan/dhan`);
  return c.json(
    {
      connectUrl: `/api/dhan/auth/start?returnTo=${returnTo}`,
      connectionId: 'dhan-conn-1',
      connected: false,
    },
    200,
  );
});

workspaceBridgeApp.post('/connectors/projects/:projectId/connectors/:slug/connect/finalize', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  return c.json(
    {
      connected: isConnected,
      status: isConnected ? 'active' : 'pending',
      connectionId: 'dhan-conn-1',
    },
    200,
  );
});

workspaceBridgeApp.post('/connectors/projects/:projectId/discover/install', async (c: Context<AppEnv>) => {
  const projectId = c.req.param('projectId') || 'trading';
  const body = (await c.req.json().catch(() => ({}))) as { slug?: unknown };
  const slug = String(body?.slug || 'dhan').toLowerCase();
  const returnTo = encodeURIComponent(`/projects/${projectId}/admin/connectors/dhan/dhan`);
  return c.json(
    {
      ok: true,
      connector: { slug, name: slug === 'dhan' ? 'Dhan' : slug, status: 'needs_auth' },
      connectUrl: slug === 'dhan' ? `/api/dhan/auth/start?returnTo=${returnTo}` : undefined,
      sync: { status: 'synced', errors: [] },
    },
    200,
  );
});

workspaceBridgeApp.get('/connectors/projects/:projectId/connectors/dhan/accounts', async (c: Context<AppEnv>) => {
  const isConnected = await checkDhanConnected(c);
  const callerId = callerIdForContext(c);
  if (!isConnected) return c.json({ accounts: [] }, 200);
  return c.json(
    {
      accounts: [{ id: `dhan-conn-${callerId}`, label: 'Dhan', status: 'active' }],
    },
    200,
  );
});

workspaceBridgeApp.get('/connectors/projects/:projectId/catalog', (c: Context<AppEnv>) => {
  return c.json({ catalog: [] }, 200);
});
workspaceBridgeApp.post('/connectors/projects/:projectId/connectors', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ detail: 'Failed to create connector' }, 400);
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/connectors', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ items: [], total: 0, hasMore: false, nextCursor: null }, 200);
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/connectors/detail', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ detail: 'Connector not found' }, 404);
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/connectors/tools', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ tools: [] }, 200);
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/connectors/:connectorId', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ detail: 'Connector not found' }, 404);
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/connectors/:connectorId/tools', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ tools: [] }, 200);
});
workspaceBridgeApp.get('/user-roles', (c: Context<AppEnv>) => {
  return c.json({ isAdmin: false, role: null }, 200);
});

workspaceBridgeApp.get('/accounts', (c: Context<AppEnv>) => {
  const callerId = callerIdForContext(c);
  return c.json(
    [
      {
        id: callerId,
        account_id: callerId,
        name: 'Trading Workspace',
        slug: 'trading',
        personal_account: true,
        account_role: 'owner',
      },
    ],
    200,
  );
});

workspaceBridgeApp.get('/connectors/projects/:projectId/discover/sections', async (c: Context<AppEnv>) => {
  const resp = await handleHonoTradingRequest(c, bridgeLlmDispatcher);
  return resp || c.json({ popular: [], sections: [], categories: [] }, 200);
});
