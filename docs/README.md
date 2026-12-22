# Shared Jar App — Documentation

This directory is the canonical source of truth for product, database, security, and validation decisions. When SQL migrations, tests, or application code change, update the relevant document here in the same change.

## Project phase status — 2026-12-22

- **Phase 3 (Database and Security): PASSED.** Formal project-owner sign-off is recorded in [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md), including the accepted Leaked-Password Protection plan limitation, the seven reviewed authenticated SECURITY DEFINER RPC warnings, and deferred unused-index cleanup.
- **Phase 4 (Repository and CI): PASSED on 2026-12-22.** PR #1 merged as `d3b1bd23784f98db13b3f6b200326d465b722b23`; CI run [#17](https://github.com/yibeltalsupernova/shared-jar-app/actions/runs/51069443038) at `875d45d4adba9116f13d7e922c943e564c8be5a5` verified the documentation/Phase 3 contract and disposable local T01–T14 security suite. The active `main` ruleset still needs `Disposable RLS Invariants` added as a required check; this connection lacked ruleset write permission.
- **Phase 5 (Application and UI): PAUSED** pending the project owner's separate, explicit approval.
- **Production / Vercel / Android release:** UNTOUCHED. CI run #17 used only a disposable local Supabase stack.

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
4. Record the change and test evidence in [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md).
5. Never describe a control as validated until its test has actually run successfully against the target PostgreSQL/Supabase version.

Phase 3 is not approved for production deployment until the validation gate in `PHASE3_VALIDATION.md` is complete.