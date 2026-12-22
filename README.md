# Shared Jar App

Shared Jar App is a calm, privacy-first household money allocation product. Its core model separates shared household planning from each member's private Personal Allowance.

## Project documentation

The canonical project documentation lives in [docs/](docs/README.md).

- [Repository and CI plan](docs/PHASE4_PREP.md)
- [Database architecture](docs/DATABASE.md)
- [Security and privacy model](docs/SECURITY.md)
- [Phase 3 validation gate](docs/PHASE3_VALIDATION.md)
- [Phase 5 PR 3 household onboarding scope](docs/PHASE5_PR3_HOUSEHOLD.md)

**Documentation rule:** Update the relevant files in docs/ whenever database schema, security policy, or product rules change. Keep migrations and tests synchronized with those documented decisions.

## Project phase status — 2026-12-22

- **Phase 3 (Database and Security):** PASSED. Formal project-owner sign-off is recorded in [docs/PHASE3_VALIDATION.md](docs/PHASE3_VALIDATION.md). All five Phase 3 migrations remain frozen.
- **Phase 4 (Repository and CI):** PASSED on 2026-12-22. PR #3 and PR #4 are merged; CI run #24 is green. The active `main` ruleset requires Documentation and Phase 3 Contract, Disposable RLS Invariants, and Application Lint and Typecheck. See [docs/PHASE4_PREP.md](docs/PHASE4_PREP.md).
- **Phase 5 (Application and UI):** PR 1 and PR 2 are merged. PR 3 (Household onboarding and invitations) is open for review. PR 4+ remain unapproved.
- **Production / Vercel / Android release:** UNTOUCHED.

No Production Supabase migration, Vercel deployment, or Android/Capacitor release is authorized by this PR.
