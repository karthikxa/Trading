/* eslint-disable kortix-api/layers */
/**
 * Memory-lean API entrypoint for single-container / Render free-tier (512 MB)
 * deployments focused on the Trading Workspace & Journal.
 *
 * Mounts only the core HTTP middleware, health/config/client probes, headless
 * auth routes, FreeLLMAPI gateway, unified trading desk/bots/rooms/sessions,
 * and `/v1/trading/*` without loading heavy sandbox/IAM worker graphs.
 */
import { sql } from 'drizzle-orm';
import { config } from '../config';
import { installHttpMiddleware } from '../http-middleware';
import { installHttpErrors } from '../http-errors';
import { tradingCallerAuth } from './caller-auth';
import { headlessAuthRouter } from '../auth/headless';
import { makeOpenApiApp } from '../openapi';
import { registerClientRoutes } from '../routes/clients';
import { previewConfig } from '../sandbox-proxy/routes/preview-config';
import { db, hasDatabase } from '../shared/db';
import { logger } from '../lib/logger';
import { prewarmRenderLlm } from './freellm';
import { ensureTradingSchema } from './schema-bootstrap';
import { freellmDispatcher, tradingApp, tradingChartsPublicApp } from './routes';
import { tradingGatewayApp } from './gateway';
import { workspaceBridgeApp } from './workspace-bridge';
import { runProactiveScheduler } from './trading-server-module';

const app = makeOpenApiApp();

installHttpMiddleware(app);

const healthBody = () => ({
  status: 'ok' as const,
  service: 'kortix-api',
  mode: 'trading-lean',
  timestamp: new Date().toISOString(),
});

app.get('/', (c) => c.json(healthBody(), 200));
app.get('/health', (c) => c.json(healthBody(), 200));
app.get('/v1/health', async (c) => {
  if (c.req.query('deep') === '1') {
    if (!hasDatabase) {
      return c.json({ ...healthBody(), db: 'local-json' }, 200);
    }
    try {
      await db.execute(sql`SELECT 1`);
      return c.json({ ...healthBody(), db: 'ok' }, 200);
    } catch (err) {
      return c.json(
        {
          status: 'degraded',
          service: 'kortix-api',
          mode: 'trading-lean',
          db: err instanceof Error ? err.message.slice(0, 120) : 'error',
          timestamp: new Date().toISOString(),
        },
        503,
      );
    }
  }
  return c.json(healthBody(), 200);
});

registerClientRoutes(app);
app.route('/v1/p/config', previewConfig);
app.route('/v1/auth', headlessAuthRouter);

app.route('/v1/trading-charts', tradingChartsPublicApp);
app.use('/v1/trading', tradingCallerAuth);
app.use('/v1/trading/*', tradingCallerAuth);
app.route('/v1/trading', tradingApp);
app.route('/v1', tradingGatewayApp);
app.route('/v1', workspaceBridgeApp);
app.route('/', workspaceBridgeApp);

installHttpErrors(app);

process.on('uncaughtException', (err) => {
  logger.error('[lean-server] uncaughtException (kept alive)', { err: err?.message || String(err) });
});

process.on('unhandledRejection', (reason) => {
  logger.error('[lean-server] unhandledRejection (kept alive)', { reason: String(reason) });
});

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: config.PORT,
  idleTimeout: 0,
  fetch: app.fetch,
});

logger.info(`Lean Trading API listening on http://127.0.0.1:${server.port} (rss=${Math.round(process.memoryUsage().rss / 1048576)}MB)`);

// Non-blocking startup Render LLM pre-warm + PostgreSQL schema verification
prewarmRenderLlm();

if (hasDatabase) {
  void db
    .execute(sql`SELECT 1`)
    .then(async () => {
      logger.info('PostgreSQL connection verified (trading-lean)');
      await ensureTradingSchema();
    })
    .catch((err) => {
      logger.error('PostgreSQL startup connectivity check failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
}

const proactiveTimer = setInterval(() => {
  void runProactiveScheduler(freellmDispatcher).catch((error) => {
    logger.warn('[lean-server] proactive scheduler cycle failed', {
      error: error instanceof Error ? error.message : String(error),
    });
  });
}, 15_000);
proactiveTimer.unref?.();

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    logger.info(`Shutting down Lean Trading API on ${sig}`);
    clearInterval(proactiveTimer);
    server.stop(true);
    process.exit(0);
  });
}
