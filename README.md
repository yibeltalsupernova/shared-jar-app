# Shared Jar App

Shared Jar App is a calm, privacy-first household money allocation product. Its core model separates shared household planning from each member's private Personal Allowance.

## Project documentation

The canonical project documentation lives in [docs/](docs/README.md).

- [Repository and CI plan](docs/PHASE4_PREP.md)
- [Database architecture](docs/DATABASE.md)
- [Security and privacy model](docs/SECURITY.md)
- [Phase 3 validation gate](docs/PHASE3_VALIDATION.md)

**Documentation rule:** Update the relevant files in docs/ whenever database schema, security policy, or product rules change. Keep migrations and tests synchronized with those documented decisions.

## Project phase status — 2026-12-22

- **Phase 3 (Database and Security):** PASSED. Formal project-owner sign-off is recorded in [docs/PHASE3_VALIDATION.md](docs/PHASE3_VALIDATION.md), including the accepted Leaked-Password Protection plan limitation, the seven reviewed authenticated `SECURITY DEFINER` RPC warnings, and deferred unused-index cleanup.
- **Phase 4 (Repository and CI):** PASSED on 2026-12-22. PR #1 and PR #2 are merged; CI run #19 is green. The active `main` ruleset requires `Documentation and Phase 3 Contract` and `Disposable RLS Invariants`. See [docs/PHASE4_PREP.md](docs/PHASE4_PREP.md).
- **Phase 5 (Application and UI):** PR 1 ONLY is authorized for read-only documentation reconciliation and a static scaffold. PRs 2–8 remain unapproved.
- **Production / Vercel / Android release:** UNTOUCHED. CI run #17 used only a disposable local Supabase stack.

### Phase 3 migrations (reference from repo root)

- `supabase/migrations/20261221000000_shared_jar_phase3_revised_schema.sql` — base schema and security policies.
- `supabase/migrations/20261221162500_phase3_fk_indexes_and_rls_initplan.sql` — foreign-key indexes and RLS predicate performance.
- `supabase/migrations/20261221163000_move_rls_helpers_to_private_schema.sql` — move RLS authorization helpers out of exposed `public`.
- `supabase/migrations/20261221163500_fix_private_helper_function_qualification.sql` — forward correction for helper qualification in RPC bodies.
- `supabase/migrations/20261221170000_harden_client_rpc_search_paths.sql` — fixed search paths for the seven approved authenticated RPCs.

### Change-control rule

1. Update the applicable document in `docs/` first.
2. Update the SQL migration and test suite to match the documented rule.
3. Review the migration, tests, and docs together.
4. Record the change and test evidence in [docs/PHASE3_VALIDATION.md](docs/PHASE3_VALIDATION.md).
5. Never describe a control as validated until its test has actually run successfully against the target PostgreSQL/Supabase version.
