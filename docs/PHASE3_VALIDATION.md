# Phase 3 — Database and Security Validation

**Current status: PARTIALLY VALIDATED — SQL regression suite passed; concurrency and API checks pending**  
**Scope:** PostgreSQL schema, RLS, invitation/membership RPCs, ledger balance mutation, ownership integrity, and privacy.

This document is the authoritative record of Phase 3 validation. Static review, file generation, and code inspection do not count as database test execution.

## 1. Required environment

Run against a disposable PostgreSQL 15+ or Supabase project. Do not run the initial validation against production.

Prepare:

- Two households.
- Household A owner and at least one active member.
- Household B owner.
- One outsider account.
- A removed-member test account.
- A test invitation recipient account with an authenticated email.
- A test runner able to execute SQL as database owner and then switch to the Supabase `authenticated` role with valid JWT claims.

Replace all documented placeholder UUIDs in the SQL test file with actual test account IDs. Verify the test harness's JWT claim setup against the selected Supabase/PostgreSQL test environment.

## 2. Validation gate

| Gate | Required evidence | Status |
|---|---|---|
| Migration applies cleanly | Fresh disposable database migration output | PASS |
| Schema invariants | Ten application tables created; RLS enabled on all ten; catalog inspection completed | PASS |
| Shared bucket RLS | Active member reads shared buckets under authenticated role/JWT simulation | PASS |
| Personal Allowance isolation | Other member cannot read bucket, entries, or ledger | PASS |
| Private write isolation | Other member cannot write another member's private data | PASS |
| No private activity leak | Personal ledger posts create no shared activity event | PASS |
| Cross-household isolation | Read/write/link attempts denied | PASS |
| Role protection | Self-promotion and unauthorized role changes denied | PASS |
| Invitation authorization | Owner-only creation/revocation; active member cannot view invitation | PASS |
| Member removal | Removed user loses household access | PASS |
| Balance ledger | Direct balance/ledger writes denied; authorized RPC works | PASS |
| Ownership transfer | Invalid transfers denied; successful transfer leaves one matching owner | PASS |
| Ownership concurrency | Lock definition verified; true two-session race test still required | PENDING |
| Privileged consistency | Inconsistent owner/member write rejected at commit, including DELETE trigger path | PASS |
| Regression | Corrected GitHub SQL suite completed without uncaught SQL errors | PASS |

## 3. Test execution sequence

1. Create a fresh disposable database/project.
2. Apply the complete schema migration once.
3. Confirm all tables, RLS policies, grants, indexes, triggers, and functions exist.
4. Create test Auth users and replace placeholder IDs in the SQL security test file.
5. Run the SQL test suite using the documented privileged setup and authenticated-role/JWT simulation.
6. Run the ownership-transfer concurrency test using two independent database sessions. Start competing transfers against the same household and confirm serialization, authorization re-check after lock acquisition, and exactly one active owner at commit.
7. Inspect the database after tests for unexpected rows, balance changes, leaked activity, or orphaned memberships.
8. Record database version, migration commit, test commit, command/tool used, date, and complete pass/fail output in this document.
9. Fix failures, rerun the entire suite, and preserve the evidence.


## 4. Executed validation evidence — 2026-12-21

**Disposable target:** Supabase project `Shared Jar - Phase 3 Validation`  
**Project reference:** `hupcrduvrzbxzvzykjgb`  
**Database:** PostgreSQL 17.12.0.010  
**Migration history:** `20261221161836` (`shared_jar_phase3_revised_schema`) and `20261221162228` (`phase3_fk_indexes_and_rls_initplan`)  
**Migration source blobs:** `c8470abd062f8591d43f12e1af92f1f00877a65a` (base schema) and `c98c86a78fdc0e17de6d993b3d68fd43fd278c60` (performance hardening)  
**Security test source blob:** `a148c7bddec64e12fbffe2ae6cd9a4c61d57270b`

Results:

- The GitHub migration applied successfully to the new, empty validation project.
- All ten expected application tables were present and had RLS enabled.
- The corrected SQL regression suite (T01–T13) completed without an uncaught SQL error. Its final transaction rollback completed; the only returned row was the expected JWT setup output from the final test context.
- The suite used four disposable Auth fixture users and authenticated-role/JWT claim simulation. Those users were deleted after the run; the validation database returned to zero application rows and zero fixture users.
- The suite verifies SQL-level RLS/grants and RPC behavior. It does **not** replace a PostgREST/API request test with real signed-in sessions.
- T09 verifies the transfer function contains `FOR UPDATE`; it is not a two-session race test. The true concurrent transfer test remains pending.
- Supabase Security Advisor reported nine authenticated SECURITY DEFINER callable functions. These are the seven intended client RPCs plus the two RLS authorization helpers; `anon` had no EXECUTE privilege on any SECURITY DEFINER function. The helper exposure should be reviewed before production.
- The forward performance-hardening migration added covering indexes for all 15 foreign keys and wrapped direct `auth.uid()` calls in RLS predicates. A fresh Performance Advisor run no longer reported unindexed foreign keys or RLS initialization-plan findings.
- Performance Advisor now reports 18 unused indexes because the disposable database has no representative workload. Do not drop them solely on this empty-database result; review index usage after realistic test data and query traffic.
- Security Advisor continues to report nine authenticated-callable SECURITY DEFINER functions. `anon` has no EXECUTE privilege; seven are intended RPCs, while the two public authorization helpers should be reviewed for movement to a non-exposed schema before production.

## 5. Test coverage mapping

| Test area | Expected result |
|---|---|
| Shared bucket select | Active members can read shared buckets. |
| Private bucket select | Only the owning user can read their Personal Allowance. |
| Private entries and ledger | Other household members see zero rows and cannot write. |
| Private activity | Personal Allowance ledger operations create no shared activity event. |
| Cross-household links | Composite FK/trigger rejects mismatched household and bucket IDs. |
| Role changes | Member cannot promote self or change role/status. |
| Invitations | Only owner can create/revoke; active member cannot select invitation rows. |
| Removal | Removed member cannot access household, shared buckets, members, or activity. |
| Balance writes | Direct balance and ledger DML fail for client roles. |
| Ledger RPC | Authorized transaction changes balance atomically; unauthorized transaction fails. |
| Transfer | Self, outsider, removed, and non-owner transfer attempts fail. |
| Transfer concurrency | Household row lock serializes competing ownership transfers. |
| Owner consistency | Exactly one active owner matches `households.owner_user_id` at commit. |

## 6. Known validation limitations

- The SQL test harness may require environment-specific Auth user fixtures and JWT claim setup.
- A sequential SQL assertion that checks the RPC definition and lock statement is not a substitute for a real two-session concurrency test.
- A successful static inspection is not proof that RLS behavior is correct through PostgREST.
- Views, future RPCs, and reporting queries must be separately reviewed for Personal Allowance leakage.
- Invitation token values are stored in the owner-only table in the portable schema; database and owner-row access must remain tightly restricted.

## 7. Completion criteria

Phase 3 may be marked PASSED only when:

- The migration applies cleanly to the disposable target.
- Every executable security assertion passes.
- The two-session ownership race test passes.
- Security Advisor findings are reviewed and either remediated or explicitly accepted with documented rationale.
- Performance Advisor findings are reviewed; foreign-key indexing and RLS initialization-plan improvements are addressed before production-scale rollout.
- RLS behavior is verified through authenticated API/database sessions.
- No Personal Allowance information appears in shared activity, views, joins, or household RPC responses.
- Documentation and migration comments match the tested schema.
- Evidence is recorded above.

Until then, Phase 4 repository/CI setup and Phase 5 application implementation remain blocked by the approved project sequence.