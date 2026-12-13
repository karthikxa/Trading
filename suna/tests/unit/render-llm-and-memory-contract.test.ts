import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const SUNA_ROOT = resolve(import.meta.dirname, '../..');
const REPO_ROOT = resolve(SUNA_ROOT, '..');
const RENDER_LLM_URL = 'https://server-llm-1.onrender.com';

const SCANNED_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs']);

function listTrackedFiles(subpath: string): string[] {
  return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', subpath], {
    cwd: SUNA_ROOT,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean)
    .filter((file) => SCANNED_EXTS.has(extname(file)))
    .filter((file) => !/\.(test|spec)\.[cm]?[jt]sx?$/.test(file))
    .filter((file) => !file.includes('__tests__/'));
}

function readSuna(relPath: string): string {
  return readFileSync(join(SUNA_ROOT, relPath), 'utf8');
}

describe('Render LLM contract (zed -> auto @ server-llm-1.onrender.com)', () => {
  it('defaults FLM_REMOTE_BASE_URL to https://server-llm-1.onrender.com and removes Pollinations 45s sleep / mock stubs', () => {
    const freellm = readSuna('apps/api/src/trading/freellm.ts');
    expect(freellm).toContain(RENDER_LLM_URL);
    // Remote provider must rank above Pollinations (no 45s Pollinations backoff sleep)
    expect(freellm).not.toMatch(/waitSec\s*=\s*waitMatch[\s\S]{0,120}45/);
    const remotePriorityMatch = freellm.match(/id:\s*'remote-default'[\s\S]{0,120}?priority:\s*(\d+)/);
    const autoPollinationsMatch = freellm.match(/id:\s*'auto'[\s\S]{0,120}?provider:\s*'pollinations'[\s\S]{0,120}?priority:\s*(\d+)/);
    if (remotePriorityMatch && autoPollinationsMatch) {
      expect(Number(remotePriorityMatch[1])).toBeGreaterThanOrEqual(Number(autoPollinationsMatch[1]));
    }

    const tradingServerModule = readSuna('apps/api/src/trading/trading-server-module.ts');
    expect(tradingServerModule).not.toContain('Provider Key Required');
    expect(tradingServerModule).toContain(RENDER_LLM_URL);
  });

  it('normalizes zed -> auto without mock fallbacks in SDK transport.ts, /api/llm, and /api/chat', () => {
    const transport = readSuna('packages/sdk/src/core/http/transport.ts');
    expect(transport).not.toContain('getMockBackendResponse');
    expect(transport).not.toContain('generateDynamicTradingAnalysis');
    expect(transport).toContain('auto');
    expect(transport).toContain('zed');

    const apiLlm = readSuna('apps/web/src/app/api/llm/route.ts');
    expect(apiLlm).toContain(RENDER_LLM_URL);
    expect(apiLlm).toContain('auto');
    expect(apiLlm).toContain('zed');
    expect(apiLlm).toContain('resolved_model');
    expect(apiLlm).not.toContain('getMockBackendResponse');

    const apiChat = readSuna('apps/web/src/app/api/chat/route.ts');
    expect(apiChat).toContain(RENDER_LLM_URL);
    expect(apiChat).toContain('auto');
    expect(apiChat).toContain('zed');
    expect(apiChat).not.toContain('getMockBackendResponse');
    expect(apiChat).not.toContain('generateQuickReply');
  });

  it('retires apps/web/src/app/v1/[...path]/route.ts and proxies /v1/* to 127.0.0.1:8008 in next.config.ts', () => {
    const retiredRoute = join(SUNA_ROOT, 'apps/web/src/app/v1/[...path]/route.ts');
    expect(existsSync(retiredRoute)).toBe(false);

    const nextConfig = readSuna('apps/web/next.config.ts');
    expect(nextConfig).toContain('127.0.0.1:8008');
    expect(nextConfig).not.toContain('generateQuickReply');
  });

  it('configures render.yaml, start-render.sh, and next.config.ts for Render Free Tier 512 MB RAM', () => {
    const renderYamlPath = existsSync(join(REPO_ROOT, 'render.yaml'))
      ? join(REPO_ROOT, 'render.yaml')
      : join(SUNA_ROOT, 'render.yaml');
    expect(existsSync(renderYamlPath)).toBe(true);
    const renderYaml = readFileSync(renderYamlPath, 'utf8');

    expect(renderYaml).toContain('plan: free');
    expect(renderYaml).toContain('rootDir: suna');
    expect(renderYaml).toContain('healthCheckPath: /v1/health');
    expect(renderYaml).toContain('127.0.0.1:8008');
    expect(renderYaml).toContain('FLM_REMOTE_BASE_URL');
    expect(renderYaml).toContain(RENDER_LLM_URL);

    const startRender = readSuna('scripts/start-render.sh');
    expect(startRender).toContain('--smol');
    expect(startRender).toContain('lean-server.ts');
    expect(startRender).toContain('127.0.0.1:8008');
    const heapMatch = startRender.match(/--max-old-space-size=(\d+)/);
    expect(heapMatch).not.toBeNull();
    expect(Number(heapMatch![1])).toBeLessThanOrEqual(256);

    const nextConfig = readSuna('apps/web/next.config.ts');
    expect(nextConfig).toContain("'standalone'");
    expect(nextConfig).toContain('cacheMaxMemorySize');
    expect(nextConfig).toContain('compress: true');
    expect(nextConfig).toContain('unoptimized');

    const envLocalPath = join(SUNA_ROOT, 'apps/web/.env.local');
    if (existsSync(envLocalPath)) {
      const envLocal = readFileSync(envLocalPath, 'utf8');
      expect(envLocal).not.toMatch(/^KORTIX_TURBOPACK_EVICTION=false$/m);
    }
  });

  it('satisfies the Windows test-guard.mjs contract while preserving the Mac suite guard', async () => {
    const guardPath = join(SUNA_ROOT, 'scripts/test-guard.mjs');
    const guardSource = readFileSync(guardPath, 'utf8');
    expect(guardSource).toContain('win32');
    expect(guardSource).toContain('.bun');

    // Verify exported refuses() contract remains intact
    const mod = await import(pathToFileURL(guardPath).href);
    expect(mod.refuses([], 'darwin', {})).toBe(true);
    expect(mod.refuses(['src/a.test.ts'], 'darwin', {})).toBe(false);
    expect(mod.refuses([], 'win32', {})).toBe(false);

    if (process.platform === 'win32') {
      const probe = spawnSync(process.execPath, [guardPath, 'node -e "process.exit(0)"'], {
        cwd: join(SUNA_ROOT, 'apps/api'),
        encoding: 'utf8',
        timeout: 15_000,
      });
      expect(probe.status).toBe(0);
    }
  });
});

describe('Memory, security, and multi-user isolation invariants', () => {
  it('never writes or deletes process.env.DHAN_ACCESS_TOKEN in request handlers or web/trading code', () => {
    const files = [
      ...listTrackedFiles('apps/web/src'),
      ...listTrackedFiles('apps/api/src/trading'),
    ];
    const offenders: string[] = [];
    const writePattern = /(?:delete\s+process\.env\.DHAN_ACCESS_TOKEN|process\.env\.DHAN_ACCESS_TOKEN\s*=[^=])/;

    for (const rel of files) {
      const abs = join(SUNA_ROOT, rel);
      if (!existsSync(abs)) continue;
      const content = readFileSync(abs, 'utf8');
      if (writePattern.test(content)) {
        offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never uses globalThis.__dhanSession or single-row trading:dhan singleton', () => {
    const files = [
      ...listTrackedFiles('apps/web/src'),
      ...listTrackedFiles('apps/api/src/trading'),
    ];
    const globalOffenders: string[] = [];

    for (const rel of files) {
      const abs = join(SUNA_ROOT, rel);
      if (!existsSync(abs)) continue;
      const content = readFileSync(abs, 'utf8');
      if (content.includes('__dhanSession')) {
        globalOffenders.push(rel);
      }
    }
    expect(globalOffenders).toEqual([]);

    const dhanDb = readSuna('apps/web/src/lib/dhan/db.ts');
    expect(dhanDb).not.toMatch(/return\s+`\$\{projectId\}:dhan`/);
  });

  it('contains no hardcoded Supabase JWTs in non-test source files', () => {
    const files = [
      ...listTrackedFiles('apps/web/src'),
      ...listTrackedFiles('apps/api/src/trading'),
    ];
    const jwtOffenders: string[] = [];
    const jwtPattern = /eyJhbGciOi[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

    for (const rel of files) {
      const abs = join(SUNA_ROOT, rel);
      if (!existsSync(abs)) continue;
      const content = readFileSync(abs, 'utf8');
      if (jwtPattern.test(content)) {
        jwtOffenders.push(rel);
      }
    }
    expect(jwtOffenders).toEqual([]);
  });

  it('has zero ../../../components/ external relative imports or tsconfig path escapes in apps/web', () => {
    const tsconfig = readSuna('apps/web/tsconfig.json');
    expect(tsconfig).not.toContain('../../../components/');

    const files = listTrackedFiles('apps/web/src');
    const offenders: string[] = [];
    for (const rel of files) {
      const abs = join(SUNA_ROOT, rel);
      if (!existsSync(abs)) continue;
      const content = readFileSync(abs, 'utf8');
      if (content.includes('../../../components/')) {
        offenders.push(rel);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('enforces bounded in-memory caches, valid React hook usage, and signed session cookies', () => {
    const proactiveDispatches = readSuna('apps/web/src/features/chat/proactiveAgentDispatches.ts');
    expect(proactiveDispatches).not.toContain('window.React');

    const authCallback = readSuna('apps/web/src/app/(auth)/auth/callback/route.ts');
    const authSession = readSuna('apps/web/src/app/api/auth/session/route.ts');
    expect(authCallback).toMatch(/createHmac|hmac|signature|sign/i);
    expect(authSession).toMatch(/createHmac|timingSafeEqual|verify/i);

    const dhanRoute = readSuna('apps/web/src/app/api/dhan/route.ts');
    expect(dhanRoute).toContain('serverDhanCache');
    expect(dhanRoute).toMatch(/(?:256|MAX_CACHE|serverDhanCache\.delete)/);

    const webhookRoute = readSuna('apps/web/src/app/api/webhook/dhan/route.ts');
    expect(webhookRoute).toContain('abort');

    const dhanLiveStore = readSuna('apps/web/src/features/markets/dhanLiveStore.ts');
    expect(dhanLiveStore).not.toMatch(/setInterval\([^,]+,\s*(?:50|100)\s*\)/);

    // Repo invariant: never create a top-level suna/docs directory
    expect(existsSync(join(SUNA_ROOT, 'docs'))).toBe(false);
  });
});
