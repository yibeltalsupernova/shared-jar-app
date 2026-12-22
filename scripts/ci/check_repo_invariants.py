#!/usr/bin/env python3
"""Read-only repository documentation and frozen Phase 3 contract checks."""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
FROZEN_MIGRATIONS = {
    "supabase/migrations/20261221000000_shared_jar_phase3_revised_schema.sql": "c8470abd062f8591d43f12e1af92f1f00877a65a",
    "supabase/migrations/20261221162500_phase3_fk_indexes_and_rls_initplan.sql": "c98c86a78fdc0e17de6d993b3d68fd43fd278c60",
    "supabase/migrations/20261221163000_move_rls_helpers_to_private_schema.sql": "43809f57d2b4dbab315f03fe1f8e4b12af7d7894",
    "supabase/migrations/20261221163500_fix_private_helper_function_qualification.sql": "bd1bd380b59bf30ed9f0b144048fb211a2951b66",
    "supabase/migrations/20261221170000_harden_client_rpc_search_paths.sql": "d85f515f7e1e79083f5aa349f3fa284411168131",
}
RPCS = (
    "accept_household_invitation",
    "create_household",
    "create_household_invitation",
    "post_bucket_transaction",
    "remove_household_member",
    "revoke_household_invitation",
    "transfer_household_ownership",
)


def fail(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def check_markdown_links() -> None:
    files = [ROOT / "README.md", *sorted((ROOT / "docs").glob("*.md"))]
    pattern = re.compile(r"!?(?:\[[^\]]*\])\(([^)]+)\)")
    errors: list[str] = []
    for source in files:
        text = source.read_text(encoding="utf-8")
        for raw in pattern.findall(text):
            target = raw.strip().split(maxsplit=1)[0].strip("<>")
            parsed = urlsplit(target)
            if parsed.scheme or parsed.netloc or not parsed.path:
                continue
            destination = (source.parent / unquote(parsed.path)).resolve()
            try:
                destination.relative_to(ROOT.resolve())
            except ValueError:
                errors.append(f"{source.relative_to(ROOT)}: link escapes repository: {target}")
                continue
            if not destination.exists():
                errors.append(f"{source.relative_to(ROOT)}: missing link target: {target}")
    if errors:
        fail("Markdown link check failed:\n" + "\n".join(errors))
    print(f"PASS: checked relative Markdown links in {len(files)} files")


def check_frozen_migrations() -> None:
    for path, expected in FROZEN_MIGRATIONS.items():
        actual = subprocess.check_output(
            ["git", "rev-parse", f"HEAD:{path}"], cwd=ROOT, text=True
        ).strip()
        if actual != expected:
            fail(f"frozen Phase 3 migration changed: {path}; expected {expected}, got {actual}")
    print("PASS: all four frozen Phase 3 migration blobs match the signed-off baseline")


def check_rpc_contract() -> None:
    hardening_path = ROOT / "supabase/migrations/20261221170000_harden_client_rpc_search_paths.sql"
    if not hardening_path.is_file():
        fail("RPC search-path hardening migration is missing")
    hardening = hardening_path.read_text(encoding="utf-8").lower()
    for rpc in RPCS:
        if rpc not in hardening:
            fail(f"approved SECURITY DEFINER RPC missing from hardening migration: {rpc}")
    if "pg_catalog, public" not in hardening:
        fail("expected fixed search_path pg_catalog, public is missing")

    test_path = ROOT / "supabase/tests/shared_jar_phase3_security_tests.sql"
    if not test_path.is_file():
        fail("Phase 3 T01–T14 SQL regression suite is missing")
    tests = test_path.read_text(encoding="utf-8")
    for number in range(1, 15):
        if not re.search(rf"\bT{number:02d}\s*:", tests):
            fail(f"Phase 3 SQL regression suite is missing T{number:02d}")

    validation = (ROOT / "docs/PHASE3_VALIDATION.md").read_text(encoding="utf-8")
    waiver_phrases = (
        "Accepted plan limitation — Supabase Leaked-Password Protection",
        "Reviewed/accepted seven SECURITY DEFINER Advisor warnings",
        "Deferred unused-index cleanup",
    )
    for phrase in waiver_phrases:
        if phrase not in validation:
            fail(f"Phase 3 accepted disposition is missing from validation record: {phrase}")
    print("PASS: seven RPC contract, hardened search_path, T01–T14 suite, and Phase 3 waiver record")


def main() -> None:
    check_markdown_links()
    check_frozen_migrations()
    check_rpc_contract()
    print("PASS: repository CI static contract checks complete (not a live RLS test)")


if __name__ == "__main__":
    main()
