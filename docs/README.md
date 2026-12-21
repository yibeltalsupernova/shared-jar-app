# Shared Jar App — Documentation

This directory is the canonical source of truth for product, database, security, and validation decisions. When SQL migrations, tests, or application code change, update the relevant document here in the same change.

## Phase 3 documents

- [Database architecture and schema](DATABASE.md) — tables, relationships, constraints, ledger model, triggers, and database functions.
- [Security and privacy model](SECURITY.md) — RLS, authorization, Personal Allowance isolation, invitations, ownership, and operational security rules.
- [Phase 3 validation record](PHASE3_VALIDATION.md) — required test coverage, execution procedure, and current validation status.

## Change-control rule

1. Update the applicable document in `docs/` first.
2. Update the SQL migration and test suite to match the documented rule.
3. Review the migration, tests, and docs together.
4. Record the change and test evidence in [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md).
5. Never describe a control as validated until its test has actually run successfully against the target PostgreSQL/Supabase version.

Phase 3 is not approved for production deployment until the validation gate in `PHASE3_VALIDATION.md` is complete.