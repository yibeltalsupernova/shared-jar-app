#!/usr/bin/env python3
"""Static guardrails for private allowance and shared financial-operation boundaries."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
DATA = (ROOT / "src/lib/personalAllowance.ts").read_text(encoding="utf-8")
PAGE = (ROOT / "src/pages/AllowanceBoundaryPage.tsx").read_text(encoding="utf-8")
SUPABASE = (ROOT / "src/lib/supabase.ts").read_text(encoding="utf-8")
TESTS = (ROOT / "supabase/tests/shared_jar_phase3_security_tests.sql").read_text(encoding="utf-8")
SHARED_DATA = (ROOT / "src/lib/sharedBuckets.ts").read_text(encoding="utf-8")
OPERATIONS = (ROOT / "src/lib/sharedBucketTransactions.ts").read_text(encoding="utf-8")
SHARED_PAGE = (ROOT / "src/pages/SharedBucketsPage.tsx").read_text(encoding="utf-8")
AUTH_PROVIDER = (ROOT / "src/auth/AuthProvider.tsx").read_text(encoding="utf-8")
AUTH_PAGES = (ROOT / "src/pages/AuthPages.tsx").read_text(encoding="utf-8")
ROUTING = (ROOT / "vercel.json").read_text(encoding="utf-8")


def require(condition: bool, message: str) -> None:
    if not condition:
        print(f"FAIL: {message}", file=sys.stderr)
        raise SystemExit(1)


for token in ("owner_user_id: `eq.${userId}`", "bucket_type: 'eq.personal_allowance'",
              "is_private: 'eq.true'", "'buckets'", "'bucket_transactions'",
              "actor_user_id: `eq.${userId}`", "'post_bucket_transaction'"):
    require(token in DATA, f"private allowance query/write guard missing: {token}")
require("shared_activity_events" not in DATA and "shared_activity_events" not in PAGE,
        "private allowance client must never query or write shared activity")
require("getSharedActivity" not in PAGE and "SharedBucketsPage" not in PAGE,
        "private allowance screen must remain separate from shared activity screen")
require("insertRows" in SUPABASE and "anonKey" in SUPABASE,
        "private bucket creation must use the existing public-key Supabase client")
require("service_role" not in SUPABASE.lower() and "service_role" not in DATA.lower()
        and "service_role" not in PAGE.lower(),
        "service_role credentials must not enter browser source")
require("other household member cannot read private ledger" in TESTS
        and "other member cannot write to member A Personal Allowance" in TESTS
        and "Personal Allowance ledger must not create shared activity" in TESTS,
        "owner-only RLS and no-shared-activity regression assertions are required")

# PR 6 shared operations must select only public shared buckets and use the
# existing owner-authorized ledger RPC. Never add private allowance reads here.
for token in ("owner_user_id: 'is.null'", "is_private: 'eq.false'"):
    require(token in SHARED_DATA, f"shared bucket read filter missing: {token}")
for token in ("bucket.owner_user_id !== null", "bucket.is_private !== false",
              "SHARED_TYPES.includes(bucket.bucket_type)", "'post_bucket_transaction'",
              "p_transaction_type: 'allocation'", "p_amount: amount"):
    require(token in OPERATIONS, f"shared allocation guard missing: {token}")
require("getSharedBucketTransactions" in SHARED_PAGE
        and "allocateToSharedBucket" in SHARED_PAGE
        and "item.membership.role === 'owner'" in SHARED_PAGE,
        "shared bucket screen must show ledger and gate allocation UI to household owners")
require("personalAllowance" not in OPERATIONS and "personal_allowance" not in OPERATIONS,
        "shared operations module must not reference Personal Allowance")
require("shared_activity_events" not in OPERATIONS,
        "shared operation module must not directly write shared activity")
require("ordinary member cannot mutate shared bucket balance" in TESTS
        and "shared ledger event should be visible in shared activity" in TESTS,
        "existing disposable RLS tests must retain shared-owner authorization and activity assertions")

# A cached token is not sufficient to unlock or call protected data. Refresh
# expired sessions, serialize concurrent refreshes, and retain a session during
# transient outages while rejecting a definitively invalid refresh token.
for token in ("async function verifySession()", "authRequest<AuthUser>('user', undefined, session.access_token)",
              "const verifiedSession = await verifySession()", "Your session is no longer valid",
              "let refreshInFlight: Promise<AuthSession | null> | null = null",
              "session.expires_at * 1000 <= Date.now() + 30_000",
              "session = await refreshSession()", "class AuthRequestError",
              "else throw error", "error.status)) persist(null)"):
    require(token in SUPABASE, f"live Auth session lifecycle guard missing: {token}")
require("if (error instanceof AuthRequestError && [400, 401, 403].includes(error.status))" in SUPABASE
        and "throw error;" in SUPABASE,
        "live Auth verification must clear only definitively rejected sessions and preserve cached sessions on transient failures")
require("supabase.verifySession()" in AUTH_PROVIDER and "window.setInterval" in AUTH_PROVIDER
        and "window.addEventListener('focus'" in AUTH_PROVIDER
        and "setSession(supabase.getSession())" in AUTH_PROVIDER,
        "auth provider must validate on startup/focus/interval and preserve cached session during transient Auth outages")
# Registration must explain mail-send throttling and avoid repeat submits after
# a confirmation request has already been accepted.
for token in ("Email confirmations are temporarily being sent too frequently",
              "Repeated attempts will not speed this up", "confirmationPending",
              "You do not need to register again"):
    require(token in AUTH_PAGES, f"registration rate-limit/confirmation UX missing: {token}")
require('"destination": "/"' in ROUTING and '"source": "/(.*)"' in ROUTING,
        "Vercel SPA routes must rewrite to the Vite application entry point")

print("PASS: Personal Allowance privacy, shared operations, resilient Auth lifecycle, registration rate-limit UX, and SPA routing contracts")
