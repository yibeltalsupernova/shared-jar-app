#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

EXPECTED_MIGRATIONS=(
  "20261221000000_shared_jar_phase3_revised_schema.sql"
  "20261221162500_phase3_fk_indexes_and_rls_initplan.sql"
  "20261221163000_move_rls_helpers_to_private_schema.sql"
  "20261221163500_fix_private_helper_function_qualification.sql"
  "20261221170000_harden_client_rpc_search_paths.sql"
)
mapfile -t ACTUAL_MIGRATIONS < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' -printf '%f\\n' | sort)
if [[ "${#ACTUAL_MIGRATIONS[@]}" -ne "${#EXPECTED_MIGRATIONS[@]}" ]]; then
  echo "ERROR: disposable fixture accepts exactly the five frozen Phase 3 migrations." >&2
  exit 1
fi
for index in "${!EXPECTED_MIGRATIONS[@]}"; do
  if [[ "${ACTUAL_MIGRATIONS[$index]}" != "${EXPECTED_MIGRATIONS[$index]}" ]]; then
    echo "ERROR: unexpected migration in disposable fixture: ${ACTUAL_MIGRATIONS[$index]}" >&2
    exit 1
  fi
done

for command in supabase psql python3; do
  command -v "$command" >/dev/null 2>&1 || {
    echo "ERROR: required command not found: $command" >&2
    exit 1
  }
done

cleanup() {
  # Never print CLI output: local status/start output can contain API keys.
  supabase stop --no-backup >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

echo "Starting disposable local Supabase stack..."
if ! supabase start --exclude studio,edge-runtime,logflare,vector >/dev/null 2>&1; then
  echo "ERROR: local Supabase failed to start; CLI output was suppressed to avoid exposing local API keys." >&2
  exit 1
fi

echo "Resetting disposable database and applying repository migrations..."
if ! supabase db reset --no-seed >/dev/null 2>&1; then
  echo "ERROR: local database reset/migration failed; CLI output was suppressed." >&2
  exit 1
fi

# Capture the full CLI environment output privately because it includes local
# anon/service_role API keys. Extract only DB_URL; never print or export the rest.
STATUS_OUTPUT="$(supabase status -o env 2>/dev/null)" || {
  echo "ERROR: could not obtain local Supabase status." >&2
  exit 1
}
DB_URL="$(printf '%s\n' "$STATUS_OUTPUT" | sed -n 's/^DB_URL=//p' | head -n 1 | tr -d '"')"
unset STATUS_OUTPUT
if [[ -z "$DB_URL" ]]; then
  echo "ERROR: local database URL missing from Supabase status." >&2
  exit 1
fi

export CI_FIXTURE_DB_URL="$DB_URL"
python3 - <<'PY'
import os
from urllib.parse import urlsplit

value = os.environ.get("CI_FIXTURE_DB_URL", "")
parsed = urlsplit(value)
if (
    parsed.scheme not in {"postgres", "postgresql"}
    or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}
    or parsed.port != 54322
    or parsed.path != "/postgres"
):
    raise SystemExit(
        "FAIL: disposable RLS runner accepts only localhost PostgreSQL on port 54322/database postgres"
    )
print("PASS: database target is the expected disposable localhost endpoint")
PY

echo "Seeding four synthetic Auth users..."
psql "$CI_FIXTURE_DB_URL" -X -v ON_ERROR_STOP=1 -q \
  -f scripts/ci/seed_rls_auth_users.sql

echo "Running Phase 3 T01–T14 security regression suite..."
psql "$CI_FIXTURE_DB_URL" -X -v ON_ERROR_STOP=1 \
  -f supabase/tests/shared_jar_phase3_security_tests.sql

echo "PASS: disposable local Supabase T01–T14 suite completed."
