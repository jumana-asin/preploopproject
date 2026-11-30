#!/usr/bin/env bash
# PrepLoop database bootstrap.
# 1. Creates/updates all tables from src/db/schema.ts (idempotent).
# 2. Warms the demo workspace so the app is populated on first load.
#
# Usage: ./scripts/db-setup.sh [base-url]
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:3000}"

echo "==> Applying schema with drizzle-kit push"
npx drizzle-kit push --force

echo "==> Checking database connectivity"
psql "${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/app_db}" -c "select 1" >/dev/null
echo "    database reachable"

echo "==> Seeding demo workspace via ${BASE_URL}/api/health"
if curl -fsS "${BASE_URL}/api/health" >/tmp/preploop-health.json 2>/dev/null; then
  cat /tmp/preploop-health.json
  echo
else
  echo "    app is not running yet — the demo workspace will be seeded on first request."
fi

echo "==> Done"
