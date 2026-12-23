# Shared Jar App — Documentation

This directory is the canonical source of truth for product, database, security, and validation decisions. When SQL migrations, tests, or application code change, update the relevant document here in the same change.

## Project phase status — 2026-12-22

- **Phase 3 (Database and Security): PASSED.** Formal project-owner sign-off is recorded in [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md), including the accepted Leaked-Password Protection plan limitation, the seven reviewed authenticated SECURITY DEFINER RPC warnings, and deferred unused-index cleanup.
- **Phase 4 (Repository and CI): PASSED on 2026-12-22.** PR #3 and PR #4 are merged; CI run #24 is green. The active `main` ruleset requires Documentation and Phase 3 Contract, Disposable RLS Invariants, and Application Lint and Typecheck.
- **Phase 5 (Application and UI): PRs 1–5 are merged.** PR 5 (Private Personal Allowance) was squash-merged as GitHub PR #8 at `20aaa156c9b3e84e2de5ae6ae172cc19a81277e7`. CI Run #37 passed all three required checks: Documentation and Phase 3 Contract, Application Lint and Typecheck, and Disposable RLS Invariants (T01–T14). PR 5's review is closed.
- **Production / Vercel / Android release:** UNTOUCHED.

## Phase 5 application milestones

- [PR 4 — Shared buckets (read-only)](PHASE5_PR4_SHARED_BUCKETS.md) — merged as GitHub PR #7; three shared bucket types and active-member shared activity.
- [PR 5 — Private Personal Allowance](PHASE5_PR5_PRIVATE_ALLOWANCE.md) — squash-merged as GitHub PR #8; owner-only balance and private ledger-entry screen. CI Run #37 passed all three required checks.

- [PR 2 — Browser authentication foundation](PHASE5_PR2_AUTH.md).
- [PR 3 — Household onboarding and invitations](PHASE5_PR3_HOUSEHOLD.md) — approved RPC-based lifecycle, RLS-protected membership display, and invitation acceptance.

## Phase 4 document

- [Phase 4 repository and CI plan](PHASE4_PREP.md) — required checks, branch protection, secrets boundaries, disposable RLS fixture, and frozen Phase 3 security contract.

## Phase 3 documents

- [Database architecture and schema](DATABASE.md) — tables, relationships, constraints, ledger model, triggers, and database functions.
- [Security and privacy model](SECURITY.md) — RLS, authorization, Personal Allowance isolation, invitations, ownership, and operational security rules.
- [Phase 3 validation record](PHASE3_VALIDATION.md) — required test coverage, execution procedure, and current validation status.
- [Phase 3 live tests](PHASE3_LIVE_TESTS.md) — exact two-session ownership race SQL, disposable fixtures, authenticated PostgREST checks, and private-schema verification.

### Phase 3 migrations

- `../supabase/migrations/20261221000000_shared_jar_phase3_revised_schema.sql` — base schema and security policies.
- `../supabase/migrations/20261221162500_phase3_fk_indexes_and_rls_initplan.sql` — foreign-key indexes and RLS predicate performance.
- `../supabase/migrations/20261221163000_move_rls_helpers_to_private_schema.sql` — move RLS authorization helpers out of exposed `public`.
- `../supabase/migrations/20261221163500_fix_private_helper_function_qualification.sql` — forward correction for helper qualification in RPC bodies.
- `../supabase/migrations/20261221170000_harden_client_rpc_search_paths.sql` — fixed search paths for the seven approved authenticated RPCs.

## Change-control rule

1. Update the applicable document in `docs/` first.
2. Update the SQL migration and test suite to match the documented rule.
3. Review the migration, tests, and docs together.
4. Record database/security changes in [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md).
5. Never describe a control as validated until its test has actually run successfully against the target PostgreSQL/Supabase version.

Phase 3 and Phase 4 remain PASSED. PR 3 does not authorize a Production rollout; any Production deployment or migration requires separate explicit approval.
