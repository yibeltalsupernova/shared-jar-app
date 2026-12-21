# Phase 3 — Database and Security Validation

**Current status: NOT PASSED — runtime execution pending**  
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
| Migration applies cleanly | Fresh disposable database migration output | Pending |
| Schema invariants | Tables, constraints, indexes and triggers inspected | Pending |
| Shared bucket RLS | Active member reads shared buckets | Pending |
| Personal Allowance isolation | Other member cannot read bucket, entries, or ledger | Pending |
| Private write isolation | Other member cannot create/update/delete private data | Pending |
| No private activity leak | Personal ledger post creates no shared activity event | Pending |
| Cross-household isolation | Read/write/link attempts denied | Pending |
| Role protection | Self-promotion and member role changes denied | Pending |
| Invitation authorization | Owner-only creation/revocation; active member cannot view invitation | Pending |
| Member removal | Removed user loses all household access | Pending |
| Balance ledger | Direct balance/ledger writes denied; authorized RPC works | Pending |
| Ownership transfer | Invalid transfer denied; successful transfer consistent | Pending |
| Ownership concurrency | Household row lock and partial unique index verified; two-session race test | Pending |
| Privileged consistency | Inconsistent owner/member write rejected at commit, including the DELETE trigger path where NEW is unassigned | Pending |
| Regression | Full suite passes after any correction | Pending |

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

## 4. Test coverage mapping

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

## 5. Known validation limitations

- The SQL test harness may require environment-specific Auth user fixtures and JWT claim setup.
- A sequential SQL assertion that checks the RPC definition and lock statement is not a substitute for a real two-session concurrency test.
- A successful static inspection is not proof that RLS behavior is correct through PostgREST.
- Views, future RPCs, and reporting queries must be separately reviewed for Personal Allowance leakage.
- Invitation token values are stored in the owner-only table in the portable schema; database and owner-row access must remain tightly restricted.

## 6. Completion criteria

Phase 3 may be marked PASSED only when:

- The migration applies cleanly to the disposable target.
- Every executable security assertion passes.
- The two-session ownership race test passes.
- RLS behavior is verified through authenticated API/database sessions.
- No Personal Allowance information appears in shared activity, views, joins, or household RPC responses.
- Documentation and migration comments match the tested schema.
- Evidence is recorded above.

Until then, Phase 4 repository/CI setup and Phase 5 application implementation remain blocked by the approved project sequence.