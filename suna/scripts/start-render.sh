#!/usr/bin/env bash
set -e

export FLM_REMOTE_BASE_URL="${FLM_REMOTE_BASE_URL:-https://server-llm-1.onrender.com}"
export INTERNAL_API_URL="${INTERNAL_API_URL:-http://127.0.0.1:8008}"

BUN_BIN="$(command -v bun || echo "$PWD/.bun/bin/bun")"
if [ -x "$BUN_BIN" ]; then
  (cd apps/api && PORT=8008 "$BUN_BIN" --smol --no-env-file --max-http-header-size=65536 run src/trading/lean-server.ts) &
else
  echo "[start-render] Warning: bun binary not found at $BUN_BIN; starting Next.js standalone only." >&2
fi

STANDALONE_SERVER="apps/web/.next/standalone/suna/apps/web/server.js"
if [ ! -f "$STANDALONE_SERVER" ]; then
  STANDALONE_SERVER="apps/web/.next/standalone/apps/web/server.js"
fi

export PORT="${PORT:-10000}"
export HOSTNAME=0.0.0.0
export MALLOC_ARENA_MAX=2
export UV_THREADPOOL_SIZE=2
export NODE_OPTIONS="--max-old-space-size=256 --optimize-for-size"

# Start Next.js immediately so Render's port scan detects $PORT right away.
exec node "$STANDALONE_SERVER"
