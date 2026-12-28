#!/usr/bin/env bash
# Compila el sitio contra servicios simulados y corre las pruebas de navegador.
# Nada sale a internet: Stripe, Resend y Supabase son un proceso local (mock-backend.cjs).
set -euo pipefail
cd "$(dirname "$0")/../.."
source tests/e2e/env.sh

node tests/e2e/mock-backend.cjs >/dev/null 2>&1 & MOCK=$!
trap 'kill $MOCK ${APP:-} 2>/dev/null || true' EXIT
[ "${SKIP_BUILD:-}" ] || npx next build
NODE_OPTIONS="--require $PWD/tests/e2e/redirect-services.cjs" node node_modules/next/dist/bin/next start -p 3100 >"${TMPDIR:-/tmp}/renters-e2e.log" 2>&1 & APP=$!
for _ in $(seq 60); do curl -sf -o /dev/null http://localhost:3100/robots.txt && break; sleep 0.5; done
node --import ./tests/setup.mjs --test --test-concurrency=1 tests/e2e/*.test.mjs
