#!/usr/bin/env python3
"""Static guardrails for the private Personal Allowance client boundary."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
DATA = (ROOT / "src/lib/personalAllowance.ts").read_text(encoding="utf-8")
PAGE = (ROOT / "src/pages/AllowanceBoundaryPage.tsx").read_text(encoding="utf-8")
SUPABASE = (ROOT / "src/lib/supabase.ts").read_text(encoding="utf-8")
TESTS = (ROOT / "supabase/tests/shared_jar_phase3_security_tests.sql").read_text(encoding="utf-8")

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
print("PASS: Personal Allowance client scope, owner filters, ledger RPC, and privacy regression guards")
