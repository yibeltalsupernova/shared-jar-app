# Phase 4 Prep — Repository & CI

- **Repo:** yibeltalsupernova/shared-jar-app (main)
- **Status:** Phase 4 (Repository & CI) UNPAUSED for planning and safe CI foundation only; Phase 5 (Application & UI) remains PAUSED.
- **Baseline:** Phase 3 PASSED on 2026-12-21. Its four migrations are frozen.
- **Production boundary:** No Vercel deployment, Android APK release, Supabase remote migration, or Production access is part of Phase 4 CI.

## 1. Repository baseline and scope

The current main branch contains canonical docs/, Phase 3 SQL migrations under supabase/migrations/, and the executable T01–T14 regression suite under supabase/tests/shared_jar_phase3_security_tests.sql. At the Phase 4 start review, no .github/workflows/ directory or root package.json was present.

Product/security invariants remain:
- Shared buckets are visible to active household members.
- Personal Allowance buckets, entries, and ledger details remain private to their owner.
- Removed members lose household access.
- The seven reviewed authenticated SECURITY DEFINER RPCs are a frozen Phase 3 contract.
- Do not change the four frozen Phase 3 migrations as part of Phase 4.

## 2. Required CI checks and branch protection

### Initial safe CI foundation

The initial workflow at .github/workflows/ci.yml runs on pull requests and pushes to main. It is read-only and non-deploying:
1. Documentation/link check: validate relative Markdown links in the repository docs.
2. Phase 3 contract guard: verify the four frozen migration Git blob IDs, expected seven RPC names and hardened search path, the T01–T14 regression-suite markers, and the documented Phase 3 waivers.
3. Application lint/typecheck: not yet runnable because no application package manifest or TypeScript project exists. The workflow activates this job when package.json appears and requires lint and typecheck scripts. Do not treat a skipped job as evidence that lint/typecheck has passed.

### RLS invariant test gate — required before Phase 4 is CI-complete

The SQL suite currently uses four Auth user UUID fixtures and must run against a Supabase-compatible disposable database. Add a separate CI job only after a reproducible local/ephemeral fixture bootstrap is checked in:
- Start a fresh local Supabase stack or isolated disposable PostgreSQL/Supabase service for each run.
- Create four temporary Auth users and substitute their UUIDs into the suite without committing credentials or fixture secrets.
- Apply only the frozen Phase 3 migrations to that disposable target.
- Execute the complete T01–T14 suite in one privileged test session; it wraps its data changes in a transaction and ends with ROLLBACK.
- Assert the target is local/ephemeral; fail closed if a remote or Production URL is supplied.
- Keep any ephemeral service-role credential scoped to the fixture/test job. Never pass it to a web or Android build step.
- Add real PostgREST owner/member API checks only after an isolated API fixture harness is reproducible. Do not call a remote validation or Production project from ordinary PR CI.

The static contract guard is not a substitute for the live RLS invariant suite. Until the disposable fixture job exists and is green, record the RLS CI gate as planned / not yet automated, not passed.

### Branch protection / ruleset target

After the checks exist and have stable names, protect main with:
- Require a pull request before merging; no direct pushes for routine changes.
- Require the successful Documentation and Phase 3 Contract check.
- Require Application Lint and Typecheck once an application manifest and scripts exist.
- Require Disposable RLS Invariants once the isolated fixture job is implemented and proven non-destructive.
- Require branch to be up to date before merge; dismiss stale approvals if reviews are enabled.
- Block force pushes and branch deletion.
- Do not make a skipped/nonexistent check appear as a passed test. Do not configure a required check until its job is actually present and meaningful.

Current GitHub branch metadata reports main as unprotected. Branch protection/ruleset settings are not changed by the workflow commit; configure them separately with repository-admin access after reviewing actual check names.

## 3. Secret and environment boundaries

| Context | Allowed material | Prohibited boundary |
|---|---|---|
| Pull request / fork CI | Read-only GitHub token; public source; no deployment secrets | No write token, Vercel token, keystore, Supabase privileged key, or remote DB credential |
| Supabase client build (future Phase 5) | Public Supabase URL and anon/publishable key only | Never include service-role, database password, migration, or test-admin keys in client bundles or APKs |
| Disposable RLS test job | Short-lived, job-scoped credentials generated for a local/ephemeral test stack only | Must reject remote/Production targets; do not share with build jobs or artifacts |
| Vercel Preview (future, separately approved) | Preview-only Vercel credentials and preview-scoped public app configuration | Never reuse Production token/configuration in PR jobs |
| Vercel Production (future, separately approved) | Production token/configuration in a protected Production environment with explicit approval | No automatic deploy from this Phase 4 CI workflow |
| Android release signing (future, separately approved) | Keystore and signing secrets only in a protected release environment | No signing secrets in PR/fork jobs, logs, caches, or ordinary artifacts |

No Vercel or Android deployment job is included in the initial workflow. No secrets are required for the current documentation/static-contract checks.

## 4. Phase 3 freeze and accepted waivers

The following Phase 3 migration files are frozen. This includes the four baseline migrations and the later RPC search-path hardening migration, which carries the seven-RPC security contract. The CI contract guard pins all five Git blob IDs and fails if any are changed:
- supabase/migrations/20261221000000_shared_jar_phase3_revised_schema.sql
- supabase/migrations/20261221162500_phase3_fk_indexes_and_rls_initplan.sql
- supabase/migrations/20261221163000_move_rls_helpers_to_private_schema.sql
- supabase/migrations/20261221163500_fix_private_helper_function_qualification.sql
- supabase/migrations/20261221170000_harden_client_rpc_search_paths.sql

The seven reviewed authenticated SECURITY DEFINER RPCs remain the approved Phase 3 contract:
- accept_household_invitation
- create_household
- create_household_invitation
- post_bucket_transaction
- remove_household_member
- revoke_household_invitation
- transfer_household_ownership

The CI guard checks their presence in the search-path hardening migration and confirms the hardened pg_catalog, public search path is retained. Changes to any of these RPCs, their grants, authorization logic, or exposed signatures require a separately reviewed database/security change and explicit revalidation; they are not routine Phase 4 edits.

Known Phase 3 waivers remain non-blocking:
| Item | Treatment in CI | Re-review trigger |
|---|---|---|
| Leaked-Password Protection plan limitation | Documented accepted waiver; do not fail CI for the Advisor warning | Supabase plan/configuration change or Production-readiness review |
| Seven authenticated SECURITY DEFINER Advisor warnings | Accepted only for the reviewed seven RPCs; do not fail solely because these known warnings exist | Any RPC definition, grant, search path, or exposure change; any additional warning/function |
| Unused indexes | Deferred; no automatic index dropping or Advisor-count gate | Representative workload and query-plan evidence |

A waiver is not permission to ignore a regression. CI must fail if the frozen migration baseline changes unexpectedly, a required RPC disappears, the documented search-path hardening is absent, or the documented T01–T14 regression baseline is removed.

## 5. Workflow files

- .github/workflows/ci.yml — pull-request and main-branch, read-only CI.
- scripts/ci/check_repo_invariants.py — Markdown relative-link and Phase 3 contract guard.
- This document — scope, required-check roadmap, secrets policy, frozen RPC contract, and accepted waiver treatment.

## 6. Exact documentation index update

Add this entry under the phase documents section in docs/README.md:

[Phase 4 repository and CI plan](PHASE4_PREP.md) — required checks, branch protection, secrets boundaries, and frozen Phase 3 security contract.

The root README.md should also link to docs/PHASE4_PREP.md and show Phase 4 as active for CI planning only. Phase 5 remains paused.

## 7. Phase 4 completion gate

- [ ] Initial read-only CI workflow is committed and runs on PRs and pushes to main.
- [ ] Documentation/link and Phase 3 contract checks pass.
- [ ] Application lint/typecheck is active and required when application scaffolding exists.
- [ ] Disposable RLS invariant test job is implemented and green; static checks alone do not satisfy this gate.
- [ ] Secret/environment boundaries are reviewed; no privileged Supabase key enters client/APK artifacts.
- [ ] Branch protection/ruleset requires all meaningful checks and blocks direct pushes/force pushes.
- [ ] No deployment, Production migration, Vercel release, or Android signing was performed.
- [ ] Project owner reviews Phase 4 deliverables before Phase 5 is considered for unpause.

**Phase sequencing:** Phase 4 is unpaused for Repository & CI only. Phase 5 (Application & UI) remains PAUSED until separate explicit project-owner approval. Phase 4 work does not authorize Production changes.
