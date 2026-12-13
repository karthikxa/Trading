#!/usr/bin/env bash
set -e

export FLM_REMOTE_BASE_URL="${FLM_REMOTE_BASE_URL:-https://server-llm-1.onrender.com}"
export INTERNAL_API_URL="${INTERNAL_API_URL:-http://127.0.0.1:8008}"

BUN_BIN="$(command -v bun || echo "$PWD/.bun/bin/bun")"
(cd apps/api && PORT=8008 "$BUN_BIN" --smol --no-env-file --max-http-header-size=65536 run src/trading/lean-server.ts) &

i=0
while [ "$i" -lt 30 ]; do
  if node -e "fetch('http://127.0.0.1:8008/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    break
  fi
  i=$((i+1))
  sleep 1
done

STANDALONE_SERVER="apps/web/.next/standalone/suna/apps/web/server.js"
if [ ! -f "$STANDALONE_SERVER" ]; then
  STANDALONE_SERVER="apps/web/.next/standalone/apps/web/server.js"
fi

export PORT="${PORT:-10000}"
export HOSTNAME=0.0.0.0
export MALLOC_ARENA_MAX=2
export UV_THREADPOOL_SIZE=2
# V8 heap cap goes in NODE_OPTIONS; `--optimize-for-size` is a V8 flag that
# Node rejects inside NODE_OPTIONS (verified on Node 24: "not allowed in
# NODE_OPTIONS"), so pass it on the command line instead.
export NODE_OPTIONS="--max-old-space-size=256"
exec node --optimize-for-size "$STANDALONE_SERVER"
