#!/usr/bin/env bash
# Apply stub + migrations + seed to a throwaway database and run pgTAP RLS tests.
# Usage: DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/ci/run-db-tests.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
ADMIN_URL="${DATABASE_URL:?set DATABASE_URL to a superuser connection}"
DB="edureach_test_$$"
psql "$ADMIN_URL" -qc "create database $DB"
trap 'psql "$ADMIN_URL" -qc "drop database if exists $DB with (force)"' EXIT
URL="${ADMIN_URL%/*}/$DB"
run() { psql "$URL" -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
run supabase/ci/supabase_stub.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run supabase/ci/grants.sql
run supabase/seed.sql
psql "$URL" -qc "create extension if not exists pgtap"
pg_prove -d "$URL" supabase/tests/*.sql
# Every test rolls back, so the database is clean again. Load the generated content
# (`pnpm content build`) to prove it applies to real Postgres, twice to prove it is idempotent.
if [ -f supabase/content/content.sql ]; then
  run supabase/content/content.sql
  run supabase/content/content.sql
  psql "$URL" -qAt -c "select 'content: ' || count(*) || ' lessons, ' ||
    (select count(*) from public.lessons l join public.sources s on s.id = l.source_id
      where btrim(s.licence) = '') || ' without licence' from public.lessons"
fi
