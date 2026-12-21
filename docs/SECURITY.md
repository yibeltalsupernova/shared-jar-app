# Security and Privacy Model — Phase 3

**Status:** Phase 3 NOT PASSED. T01–T14 SQL regression suite, two-session ownership race, private-helper route isolation, invitation authorization through real PostgREST access tokens, and member-removal authorization/RLS role simulations passed on a disposable Supabase PostgreSQL 17.12 project; remaining authenticated API checks are incomplete. Leaked-password protection is unavailable on the validation project's current Supabase plan.  
**Scope:** PostgreSQL authorization, row-level security, household membership, invitation lifecycle, balance ledger, and privacy boundaries.

## 1. Non-negotiable privacy rules

### Shared buckets

The following buckets are shared and visible to active household members:

- Fixed Obligations (`fixed_obligations`)
- Safety Reserve (`safety_reserve`)
- Future Goals (`future_goals`)

### Personal Allowance

Personal Allowance is private to its owning user at the database level.

Other household members must not be able to retrieve private allowance information by:

- Selecting the bucket or its balance.
- Reading personal entries or ledger rows.
- Joining shared tables to private tables.
- Querying views or materialized views.
- Calling RPCs or helper functions.
- Reading shared activity history.
- Guessing object IDs or issuing direct PostgREST/API requests.

Personal Allowance transactions must never be copied to `shared_activity_events`. Shared activity must not include private amounts, notes, transaction IDs, or details that permit inference of an individual's private activity.

## 2. Identity and membership

- All user-scoped operations require an authenticated Supabase identity.
- Membership is created through the household-creation function or invitation-acceptance function, not by direct client INSERT.
- The server assigns the `member` role during invitation acceptance.
- A user cannot set or update their own role.
- The owner is the only user who can create or revoke invitations, remove members, or transfer ownership.
- Removed members immediately lose household access because RLS authorization helpers require active membership.
- Invitation tokens are single-use and expire after seven days.
- Invitations may be restricted to a specific normalized email address; acceptance must match the authenticated email.

## 3. Role and permission matrix

| Action | Active owner | Active member | Removed / outsider |
|---|---:|---:|---:|
| Read shared buckets | Yes | Yes | No |
| Read own Personal Allowance | Yes, if owner of that allowance | Yes, if owner of that allowance | No |
| Read another user's Personal Allowance | No | No | No |
| Read another user's personal entries/ledger | No | No | No |
| Create or revoke invitations | Yes | No | No |
| Remove household member | Yes | No | No |
| Transfer household ownership | Yes, to another active member | No | No |
| Update household settings | Yes | No | No |
| Change own display name | Yes | Yes | No |
| Post shared bucket ledger transaction | Yes | No, pending explicit shared-approval product decision | No |
| Post own Personal Allowance ledger transaction | Yes, for own allowance only | Yes, for own allowance only | No |
| Directly update bucket balance | No | No | No |
| Directly write ledger rows | No | No | No |

The shared financial approval model remains owner-controlled for Phase 3. Any future change to multi-member approval must be explicitly designed, documented, and tested before changing database permissions.

## 4. Row-level security policy requirements

RLS must be enabled on every application table, including:

- `households`
- `members`
- `household_invitations`
- `buckets`
- `bucket_transactions`
- `allocations`
- `personal_entries`
- `recurring_commitments`
- `drawdown_plans`
- `shared_activity_events`

Policy rules:

- Households: active members can select; owner can update.
- Members: active household members can see household membership; users may update only their own display name. Client role/status changes are forbidden.
- Invitations: household owner only.
- Buckets: active household members can select shared buckets; private bucket select is limited to the owner.
- Personal entries: owner-only SELECT/INSERT/UPDATE/DELETE, with bucket ownership/type validation.
- Bucket transactions: shared rows visible to active household members; private allowance rows visible only to the owner. No direct client DML.
- Allocations, commitments, and drawdown plans: household visibility and owner-controlled mutations according to the documented policy.
- Shared activity: active household members can read shared events; private allowance operations are excluded at the trigger/function layer as well as by RLS.

RLS is not a substitute for relationship constraints. Composite foreign keys and validation triggers must also prevent cross-household references.

## 5. Balance mutation security

Clients must never directly mutate `buckets.balance`.

- Revoke direct balance INSERT/UPDATE privileges from `authenticated` and `anon`.
- Revoke direct writes to `bucket_transactions` from client roles.
- The only client entry point for balance changes is the narrowly scoped `post_bucket_transaction` RPC.
- The RPC must be `SECURITY DEFINER` with `SET search_path = public`.
- Revoke EXECUTE from `PUBLIC` and `anon`; grant EXECUTE to `authenticated`.
- Validate caller identity, household membership, bucket ownership/type, transaction type, and authorization before inserting a ledger row.
- Ledger trigger updates the balance atomically and rejects a negative resulting balance.
- Ledger rows are append-only for client purposes.

Do not add a generic RPC that accepts arbitrary table names, SQL fragments, owner IDs, or caller-supplied actor IDs.

## 6. Ownership integrity and concurrency

- A partial unique index must ensure no more than one active owner membership exists per household.
- Ownership transfer locks the household row using `SELECT ... FOR UPDATE` before authorization and target validation.
- A deferred constraint trigger checks at commit that `households.owner_user_id` equals the user ID of exactly one active `members.role = 'owner'` row. Its trigger function uses JSON row extraction for both trigger tables and safely handles DELETE, when `NEW` is unassigned.
- This consistency check applies to privileged database writes as well as ordinary RPC flows.
- Transfer failure must roll back the entire operation.

## 7. Invitation token handling

The current portable Phase 3 design uses a high-entropy random token generated from PostgreSQL UUID randomness and stores its value in the owner-readable invitation table. The token is returned once to the owner and must be delivered to the intended invitee through a secure channel.

Because the token is stored rather than hashed, access to the database and owner invitation rows is especially sensitive. A later hardening change may introduce a vetted cryptographic hash function once the extension setup and deployment environment are standardized. Do not expose invitation token values to ordinary members, logs, analytics, shared activity, or client error messages.

## 8. SECURITY DEFINER requirements

Every client-callable privileged function must:

- Use `SECURITY DEFINER` only when necessary.
- Set a fixed safe search path (product RPCs use a fixed `pg_catalog, public` path with schema-qualified objects; private RLS helpers use `SET search_path = pg_catalog, public`).
- Validate `auth.uid()` internally; never trust a client-supplied actor identity.
- Apply least-privilege logic and return only the minimum required information.
- Have explicit `REVOKE` statements for `PUBLIC` and `anon`.
- Have explicit `GRANT EXECUTE` statements only to intended roles.
- Avoid dynamic SQL unless identifiers are strictly controlled and safely quoted.

Internal trigger functions are not directly executable by client roles.

## 8A. Internal RLS authorization helpers

The helper functions `is_household_member(uuid)` and `is_household_owner(uuid)` are stored in the non-exposed `private` schema as `private.is_household_member` and `private.is_household_owner`.

- Do not add `private` to Supabase Project Settings → API → Exposed schemas.
- Revoke schema access from `PUBLIC` and `anon`; grant schema `USAGE` and helper `EXECUTE` only to `authenticated`, as RLS expressions need to invoke them in the requesting role.
- Both functions are `STABLE SECURITY DEFINER`, use `SET search_path = pg_catalog, public`, and fully qualify the `public.members` table and `auth.uid()`.
- Product RPCs and RLS policies call the helpers using the `private.` schema qualifier.
- The helpers are not application endpoints and must not be directly exposed through PostgREST.

Supabase Security Advisor should no longer list these two helpers as public RPCs. The remaining authenticated-callable SECURITY DEFINER warnings are the seven intended lifecycle/ledger RPCs and require separate review of their input validation and authorization checks.

## 8B. Client-callable privileged RPC review — 2026-12-21

The seven intended public lifecycle/ledger RPCs were individually inspected: `accept_household_invitation`, `create_household`, `create_household_invitation`, `post_bucket_transaction`, `remove_household_member`, `revoke_household_invitation`, and `transfer_household_ownership`.

- Each function validates the authenticated identity directly or through `private.is_household_owner` / `private.is_household_member`.
- Sensitive table and helper references are schema-qualified.
- All seven now use `SET search_path = pg_catalog, public` through forward migration `20261221170000_harden_client_rpc_search_paths.sql`.
- Catalog inspection confirms `anon` has no EXECUTE privilege and `authenticated` has EXECUTE on each, which is required for the app's signed-in RPC calls.
- Catalog inspection confirms `authenticated` and `anon` cannot CREATE objects in `public`.
- Supabase Security Advisor's seven authenticated-callable SECURITY DEFINER warnings are therefore expected for these intended RPC endpoints and are explicitly accepted with this rationale. They are not anonymous access: `anon` cannot execute them.

A separate Security Advisor warning reports that leaked-password protection is disabled in Supabase Auth. The user attempted to enable **Prevent use of leaked passwords** in Authentication → Attack Protection, but Supabase rejected the change because HaveIBeenPwned.org leaked-password protection is available on Pro plans and above. This is a Supabase plan limitation, not a database migration or RLS defect. Do not upgrade solely to clear a validation warning; document it as an accepted limitation for this disposable project and enable it on a supported plan before production launch.


### Invitation RPC verification — 2026-12-21

Database role/JWT simulation confirmed owner invitation creation and revocation succeed, while member creation and revocation are denied with SQLSTATE `42501`; member invitation visibility was zero rows.

A separate real PostgREST test used owner/member access tokens against the disposable validation project:

- Member invitation listing returned zero rows.
- Member revocation of an active invitation returned HTTP 403 with SQLSTATE `42501` and message `Invitation not found or not revocable by this user`.
- Owner revocation of that same invitation succeeded. The RPC response body was empty, so success was verified independently in the database: `revoked_at = 2026-12-21 18:11:42.702188+00`.

**Result:** Owner invitation creation, member creation denial, member-list isolation, member revocation denial, and owner revocation success are verified through real authenticated API sessions. The invitation was a disposable validation record.

## 9. Security test requirements

The test suite must run under authenticated role contexts and verify:

1. Shared bucket visibility for active members.
2. Personal Allowance bucket, entries, and ledger read isolation.
3. Personal Allowance write ownership and rejection of shared-bucket links.
4. No Personal Allowance ledger event in shared activity.
5. Cross-household reads, writes, and foreign-key links are blocked.
6. Self-promotion and unauthorized invitation/removal are denied.
7. Active ordinary members cannot see or revoke invitations.
8. Removed members lose all household access.
9. Direct balance updates/inserts and direct ledger writes are denied.
10. Authorized RPC ledger posting updates balance; unauthorized posting fails.
11. Invalid ownership transfers fail.
12. Concurrent ownership transfer is serialized by household row lock.
13. Owner/member consistency constraint rejects inconsistent privileged writes.
14. DELETE-trigger execution safely reads OLD when NEW is unassigned and rejects removal of the only active owner.
15. Successful ownership transfer leaves exactly one active owner matching the household row.

Tests must use separate accounts in at least two households. UI-only checks are insufficient.

## 10. Operational security

- Never place Supabase service-role keys in browser or mobile client bundles.
- Keep database secrets in trusted server-side secret storage.
- Use TLS for all database/API access.
- Enable backups and test restore procedures before production.
- Review Supabase Auth email verification, password recovery, session expiry/revocation, account deletion, and removed-member data retention before launch.
- Avoid logging invitation tokens, Personal Allowance amounts, notes, or raw private ledger records.
- Review every new view, RPC, trigger, and reporting endpoint for privacy leakage before release.

## 10A. Member-removal verification — 2026-12-21

A rollback-only authenticated-role/JWT simulation confirmed that a member cannot remove their own membership (SQLSTATE `42501`), the owner can mark an active member removed, and the removed member then sees zero shared buckets and zero household-member rows under RLS. The transaction was rolled back and the fixture membership was verified active afterward. This is SQL role simulation, not a real PostgREST access-token test; real API removal and post-removal session verification remain outstanding.

## 11. Current status

The corrected T01–T14 SQL regression suite completed without an uncaught SQL error on the disposable validation project using authenticated-role/JWT simulation. Member-removal authorization and post-removal RLS isolation also passed a separate rollback-only authenticated-role/JWT simulation. The two-session ownership race passed, and the private helper PostgREST route returned HTTP 404 after the user confirmed the `private` schema is not exposed. Invitation member-list isolation and revocation authorization also passed through real authenticated PostgREST sessions; other authenticated API checks remain partially complete. Leaked-password protection is unavailable on the current validation-project plan and remains a documented pre-launch hardening item. The security gate remains open.

After the private-schema migration, Supabase Security Advisor reports seven authenticated-callable SECURITY DEFINER functions: the seven intended lifecycle/ledger RPCs. It no longer reports the two authorization helpers. The `anon` role has no schema usage or helper execute privileges. The `private` schema must still be confirmed absent from the project's API Exposed schemas before the PostgREST check. See [PHASE3_VALIDATION.md](PHASE3_VALIDATION.md) for exact environment and evidence.