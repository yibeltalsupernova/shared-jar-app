# Database Architecture — Phase 3

**Status:** T01–T14 SQL regression suite and two-session ownership race passed on the disposable Supabase project; authenticated PostgREST/API validation is partially complete. Phase 3 is NOT PASSED.  
**Database target:** PostgreSQL 15+; Supabase-compatible  
**Canonical rule:** This document is the source of truth for database behavior. Keep the SQL migration and SQL security tests synchronized with it.

## 1. Core invariants

1. Every household has exactly one active owner membership.
2. The owner recorded in `households.owner_user_id` must match that active owner membership at transaction commit.
3. Active household members can read shared buckets: Fixed Obligations, Safety Reserve, and Future Goals.
4. A Personal Allowance belongs to exactly one household member and is private at the database layer.
5. Personal Allowance entries and ledger transactions must reference that owner's Personal Allowance in the same household.
6. Personal Allowance data must never be exposed through shared activity events, shared views, joins, or household-level RPC output.
7. Bucket balances are maintained only by the append-only transaction ledger and its controlled posting function. Client roles cannot directly insert or update balance values.
8. Household-scoped records must reference buckets in the same household.
9. A recurring commitment may reference a shared bucket only; it cannot reference a Personal Allowance.
10. Invitation acceptance is authenticated, single-use, expires after seven days, and can be restricted to an email address.

## 2. Tables

| Table | Purpose | Privacy / integrity notes |
|---|---|---|
| `households` | Household identity, currency, pay cadence, owner | Owner consistency is checked by deferred constraint triggers. |
| `members` | Household membership and role | Active-owner partial unique index; clients cannot change roles. |
| `household_invitations` | Owner-created invitation records | Owner-readable only; ordinary members cannot list or revoke invitations. |
| `buckets` | Shared and private allocation buckets | Shared bucket types have no owner and are non-private; Personal Allowance has one owner and is private. |
| `bucket_transactions` | Append-only balance ledger | Direct client writes revoked; rows visible only to authorized users. |
| `allocations` | Payday allocation records | Household and bucket relationship validated. |
| `personal_entries` | Private Personal Allowance details | Owner-only select/insert/update/delete. |
| `recurring_commitments` | Shared recurring commitments | May only link to shared buckets. |
| `drawdown_plans` | Safety Reserve drawdown and refill plans | Must reference the household Safety Reserve. |
| `shared_activity_events` | Shared household activity history | Contains shared operations only; no Personal Allowance transaction events or private notes. |

## 3. Bucket model

The application has four stable bucket types. Labels are customizable; the underlying `bucket_type` is not.

| Bucket type | Owner | Private | Household visibility |
|---|---|---:|---|
| `fixed_obligations` | NULL | No | Active household members |
| `safety_reserve` | NULL | No | Active household members |
| `future_goals` | NULL | No | Active household members |
| `personal_allowance` | Required member | Yes | Owning user only |

Database checks enforce the owner/private combination. Unique indexes prevent duplicate shared buckets of the same type and duplicate Personal Allowance buckets for the same member.

## 4. Relationships and constraints

- Bucket records carry a unique `(household_id, id)` key.
- Household-scoped records use composite foreign keys to ensure a referenced bucket belongs to the same household.
- Personal entries use a household/member relationship and a trigger to verify the referenced bucket is the authenticated owner's private Personal Allowance.
- Recurring commitments are rejected if they reference a Personal Allowance.
- Drawdown plans are rejected unless they reference the household's Safety Reserve.
- The partial unique index `one_active_owner_per_household` allows at most one active owner membership.
- Deferred constraint triggers verify owner membership parity at commit, including changes made through privileged database writes. The shared trigger function extracts table-specific keys from `to_jsonb(NEW)` / `to_jsonb(OLD)`, handles DELETE without dereferencing an unassigned `NEW`, and checks both household IDs if a member is moved.

## 5. Balance ledger

### 5.1 Source of truth

`bucket_transactions` is the financial mutation ledger. Each transaction has a household, bucket, actor, non-zero amount, transaction type, optional memo, and creation timestamp.

Positive amounts credit a bucket; negative amounts debit it. The balance is updated by a database trigger that applies ledger entries. A transaction that would make a bucket balance negative is rejected.

### 5.2 Write boundary

- Revoke direct INSERT and UPDATE access to `buckets.balance` from `authenticated` and `anon`.
- Revoke direct INSERT, UPDATE, and DELETE access to `bucket_transactions` from client roles.
- Expose balance mutation only through `public.post_bucket_transaction(...)`, a narrowly scoped `SECURITY DEFINER` RPC.
- The RPC uses `SET search_path = pg_catalog, public`, validates the authenticated actor, membership, bucket privacy/type, and owner authorization, then inserts the ledger row.
- Explicitly revoke function execution from `PUBLIC` and `anon`; grant only to `authenticated`.

The migration must retain explicit grants and revokes. Do not add broad table-level write grants that re-enable balance mutation.

### 5.3 Shared activity boundary

The ledger trigger must not create shared activity events for `personal_allowance` buckets. Shared activity events may record shared bucket operations and non-sensitive shared planning events, but must not contain Personal Allowance amounts, notes, transaction IDs, or other private details.

## 6. Database functions and triggers

| Function / trigger family | Responsibility |
|---|---|
| `validate_bucket_membership` | Ensures Personal Allowance owner is an active member of the same household. |
| `validate_personal_entry_bucket` | Restricts personal entries to the owner's private Personal Allowance. |
| `validate_allocation_bucket` | Ensures allocations target valid shared buckets in the same household. |
| `apply_bucket_transaction` | Applies append-only ledger entries to bucket balances and prevents invalid negative balances. |
| `validate_commitment_bucket` | Rejects Personal Allowance and cross-household commitment links. |
| `validate_drawdown_bucket` | Requires Safety Reserve for drawdown plans. |
| `log_shared_insert` | Records shared activity without private allowance information. |
| `assert_household_owner_consistency` | Deferred consistency check between household owner ID and active owner membership. |
| `private.is_household_member`, `private.is_household_owner` | Non-exposed RLS authorization helpers; callable by `authenticated` for policy evaluation, not exposed as PostgREST RPC endpoints. |
| `create_household` | Creates household and initial owner membership. |
| `create_household_invitation` | Owner-only invitation creation with seven-day expiry. |
| `accept_household_invitation` | Authenticated, single-use acceptance; server assigns member role. |
| `revoke_household_invitation` | Owner-only invitation revocation. |
| `remove_household_member` | Owner-only member removal. |
| `transfer_household_ownership` | Serializes transfer using a household row lock and updates ownership membership. |
| `post_bucket_transaction` | Authorized ledger posting and balance mutation entry point. |

All `SECURITY DEFINER` functions must use a fixed safe search path, explicitly qualify sensitive objects, and have explicit execute revokes/grants. The two RLS authorization helpers live in the `private` schema, which must not be included in Supabase API Exposed schemas. Grant `USAGE` on `private` and `EXECUTE` on those two helpers only to `authenticated`, because RLS policy expressions invoke them in the caller's database role. They are not product RPC endpoints.

## 7. Ownership transfer concurrency

The ownership-transfer function must:

1. Lock the household row with `SELECT ... FOR UPDATE`.
2. Verify the caller is the current active owner.
3. Verify the target is an active member of that household and is not the current owner.
4. Demote the former owner and promote the target within the same transaction.
5. Update `households.owner_user_id`.
6. Let the deferred consistency trigger verify exactly one active owner matches the household owner at commit.

The partial unique index prevents two active owner rows from coexisting. Invalid, stale, or unauthorized transfers must fail without leaving partial state.

## 8. Migration and change control

- Apply the Phase 3 schema to a disposable database first.
- Keep migration comments and this document synchronized.
- Never edit an applied migration in place in a deployed environment; create a forward migration for changes after deployment.
- Back up data and review migration compatibility before any production rollout.
- Do not claim runtime validation based on static inspection alone.

## 9. Current validation state

The base schema, performance-hardening migration, and private-schema authorization-helper migration have been applied to the disposable Supabase PostgreSQL 17.12 validation project. The corrected T01–T14 SQL regression suite completed without an uncaught SQL error under authenticated-role/JWT simulation. The private helper migration moved both RLS helpers out of `public`, redirected policy and RPC references, and removed the public helper functions. The two-session ownership race passed using two independent PostgreSQL backends: one competing transfer succeeded and the other was denied with SQLSTATE 42501 after the household lock serialized the calls. The original owner was restored and the exactly-one-matching-owner invariant rechecked. Authenticated API checks are partially complete; invitation API checks confirmed the member sees zero invitation rows, member revocation of an active invitation is denied with HTTP 403 / SQLSTATE 42501, and owner revocation succeeds with a verified non-null revoked_at timestamp (owner creation succeeded and member creation was denied through PostgREST); member-removal authorization and RLS isolation passed rollback-only authenticated-role/JWT simulation (member self-removal denied, owner removal marked the member removed, removed member saw zero shared buckets and member rows); real PostgREST removal checks remain outstanding; the private helper route check passed with HTTP 404; leaked-password protection could not be enabled because Supabase requires a Pro plan or above for HaveIBeenPwned.org checks. The seven intended callable SECURITY DEFINER RPCs now use `search_path=pg_catalog, public`; `anon` has no EXECUTE privilege. See [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md) for evidence and remaining gates.