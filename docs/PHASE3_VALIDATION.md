# Phase 3 — Database and Security Validation

**Current status: PHASE 3 PASSED — formally approved by the project owner on 2026-12-21. Phase 4 and Phase 5 remain PAUSED pending separate explicit approval.**  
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
| Ownership concurrency | Two independent database sessions; one transfer succeeds, competing stale-owner transfer is denied; invariant verified | PASS |
| Privileged consistency | Inconsistent owner/member write rejected at commit, including DELETE trigger path | PASS |
| Regression | Corrected GitHub T01–T14 SQL suite completed without uncaught SQL errors after helper relocation | PASS |
| Private helper isolation | Both helpers moved to private schema; no public helper functions; catalog grants verified | PASS |
| Private schema API exposure | User confirmed `private` is absent from API Exposed schemas; helper RPC route returned HTTP 404 | PASS |
| Authenticated PostgREST | Shared/private reads, private writes, activity isolation, direct mutation denial, ledger RPC paths, and invitation authorization | PARTIAL — tested cases below passed; invitation visibility/revocation PASS |

## 3. Test execution sequence

1. Create a fresh disposable database/project.
2. Apply the complete schema migration once.
3. Confirm all tables, RLS policies, grants, indexes, triggers, and functions exist.
4. Create test Auth users and replace placeholder IDs in the SQL security test file.
5. Run the SQL test suite using the documented privileged setup and authenticated-role/JWT simulation.
6. Run the ownership-transfer concurrency test using two independent database sessions. Start competing transfers against the same household and confirm serialization, authorization re-check after lock acquisition, and exactly one active owner at commit.
7. Run the authenticated PostgREST/API checks using only the publishable/anon key and real Auth access tokens. Confirm private is not in API Exposed schemas.
8. Record every API status/row count and advisor output.
9. Inspect the database after tests for unexpected rows, balance changes, leaked activity, or orphaned memberships.
10. Record database version, migration commit, test commit, command/tool used, date, and complete pass/fail output in this document.
11. Fix failures, rerun the entire suite, and preserve the evidence.


## 4. Executed validation evidence — 2026-12-21

**Disposable target:** Supabase project `Shared Jar - Phase 3 Validation`  
**Project reference:** `hupcrduvrzbxzvzykjgb`  
**Database:** PostgreSQL 17.12.0.010  
**Migration history:** `20261221161836` (`shared_jar_phase3_revised_schema`), `20261221162228` (`phase3_fk_indexes_and_rls_initplan`), `20261221162742` (`move_rls_helpers_to_private_schema`), and `20261221162903` (`fix_private_helper_function_qualification`), and `20261221175354` (`harden_client_rpc_search_paths`)  
**Migration source blobs:** `c8470abd062f8591d43f12e1af92f1f00877a65a` (base schema), `c98c86a78fdc0e17de6d993b3d68fd43fd278c60` (performance hardening), `43809f57d2b4dbab315f03fe1f8e4b12af7d7894` (private helpers), and `bd1bd380b59bf30ed9f0b144048fb211a2951b66` (helper qualification correction), and `d85f515f7e1e79083f5aa349f3fa284411168131` (RPC search-path hardening)  
**Security test source blob:** `56744463ac2c3346b37bee6468014ee428081275`

Results:

- The GitHub migration applied successfully to the new, empty validation project.
- All ten expected application tables were present and had RLS enabled.
- The corrected SQL regression suite (T01–T14) completed without an uncaught SQL error after applying the private-helper migrations. Its final transaction rollback completed; the only returned row was the expected JWT setup output from the final test context.
- The suite used four disposable Auth fixture users and authenticated-role/JWT claim simulation. Those users were deleted after the run; the validation database returned to zero application rows and zero fixture users.
- The suite verifies SQL-level RLS/grants and RPC behavior. It does **not** replace a PostgREST/API request test with real signed-in sessions.
- T09 verifies the transfer function contains `FOR UPDATE`; it is not a two-session race test. The true concurrent transfer test remains pending.
- The private-helper migration moved both RLS helpers to `private`, updated policy/function references, and dropped the two public helper functions. Catalog verification found exactly two private helper functions; authenticated has schema USAGE and EXECUTE, anon has neither, both are SECURITY DEFINER with `search_path=pg_catalog, public`, and zero public helper functions remain.
- The first private-helper migration attempt exposed a qualification defect in RPC bodies; a forward corrective migration fixed it. The entire T01–T14 suite was rerun successfully afterward.
- The seven client-callable SECURITY DEFINER RPCs were individually reviewed. Each checks `auth.uid()` directly or through a private authorization helper; sensitive table/function references are schema-qualified; all seven now use `search_path=pg_catalog, public`. Catalog checks show `anon` cannot execute them, while `authenticated` can, as required by the product RPC contract. `authenticated` and `anon` cannot CREATE objects in `public`.
- Security Advisor reports seven authenticated-callable SECURITY DEFINER warnings for the intended lifecycle/ledger RPCs; these are documented as accepted because `anon` cannot execute them and the signed-in RPCs enforce authorization. It also reports `auth_leaked_password_protection`. The user attempted to enable Prevent use of leaked passwords in the validation project's Authentication → Attack Protection page, but Supabase rejected the change with: `Configuring leaked password protection via HaveIBeenPwned.org is available on Pro Plans and up.` This is a validation-project plan limitation, not a SQL/RLS failure. Record as an accepted launch-hardening limitation unless the project plan is upgraded; do not upgrade solely for this test.
- The user confirmed `private` is absent from Project Settings → API → Exposed schemas. An authenticated PostgREST request to `/rest/v1/rpc/is_household_member` returned HTTP 404, confirming the private helper is not exposed as a public RPC route.
- The forward performance-hardening migration added covering indexes for all 15 foreign keys and wrapped direct `auth.uid()` calls in RLS predicates. A fresh Performance Advisor run no longer reported unindexed foreign keys or RLS initialization-plan findings.
- Performance Advisor now reports 18 unused indexes because the disposable database has no representative workload. Do not drop them solely on this empty-database result; review index usage after realistic test data and query traffic.
- The current Security Advisor result is seven authenticated-callable SECURITY DEFINER RPC warnings plus one separate Auth leaked-password-protection warning. The two authorization helpers are no longer in `public`; `anon` has no execute privilege on the seven intended RPCs.

## 4A. Additional live evidence — 2026-12-21

**Forward migration:** `20261221175354_harden_client_rpc_search_paths` applied successfully to the disposable validation project only. Catalog verification confirmed all seven RPCs now have `search_path=pg_catalog, public`; `anon_execute=false` and `authenticated_execute=true` for each.

**Authenticated API checks completed:**
- Member bucket query returned the three shared buckets and only the member's own Personal Allowance; owner's Personal Allowance was absent.
- Owner and member each read their own personal entries; neither could read the other's entries.
- Owner could not read member private ledger rows; member could not read owner private ledger rows.
- Both owner and member could read the three shared ledger rows.
- Cross-member private-entry insert: HTTP 403.
- Member RPC against owner's Personal Allowance: HTTP 403.
- Member's own Personal Allowance RPC succeeded; shared activity count stayed at 1 and zero shared events referenced that private bucket.
- Direct bucket balance update: HTTP 403.
- Direct ledger insert: HTTP 403.
- Member shared-bucket posting RPC: HTTP 403.
- Owner shared-bucket posting RPC succeeded and returned transaction ID `b2491643-f7f1-4bae-ab53-7fb14e01b84c`. The first probe used unsupported type `income` and was rejected as invalid input; retry with supported type `adjustment` succeeded.

**Two-session ownership race:** Two concurrent SQL transactions ran on independent PostgreSQL backends `18713` and `18716`. Both authenticated as the original owner and attempted to transfer the same household to the same active member. Session `18713` succeeded; session `18716` waited for the row lock and then was denied with SQLSTATE `42501` because the original user was no longer current owner. The final invariant query showed exactly one active owner matching `households.owner_user_id`. Ownership was then restored to the original owner; a final query confirmed the original owner ID, active_owner_count = 1, matching_owner_count = 1.

**Status update:** The separate-invitee acceptance flow and its privacy/one-time-use checks were subsequently completed through real PostgREST access tokens; see section 4F. Owner invitation creation, member creation denial, member-list isolation, member revocation denial, owner revocation success, member self-removal denial, owner removal success, and post-removal access revocation also passed. The private helper route isolation check is PASS. Leaked-password protection cannot be enabled on the current validation project plan; it remains a plan-level Auth hardening limitation and must be resolved or formally accepted before production launch. Phase 3 remains NOT PASSED pending the final completion-gate review and explicit project approval.
 

## 4B. Invitation authorization checks — 2026-12-21

Executed directly against the disposable validation database using the connected Supabase SQL tool, with the authenticated role and explicit owner/member JWT claim simulation. These are database/RPC authorization checks, **not** real PostgREST requests.

- Owner called create_household_invitation for a disposable .invalid test address; the RPC succeeded and created one invitation with a seven-day expiry.
- Member call to create_household_invitation was rejected with SQLSTATE 42501 (Only the household owner can invite members).
- Member invitation query returned visible_invitation_rows = 0.
- Member call to revoke_household_invitation was rejected with SQLSTATE 42501 (Invitation not found or not revocable by this user).
- Owner call to revoke_household_invitation succeeded. A follow-up query confirmed revoked_at IS NOT NULL for the test invitation.

The test invitation remains as a revoked validation record; no production data was touched. This closes invitation authorization behavior at the SQL/RPC role-simulation layer. Real authenticated PostgREST invitation endpoint requests remain part of the outstanding API verification.

## 4C. Invitation authorization through real PostgREST access tokens — 2026-12-21

Using real owner and member access tokens against the disposable validation project:

- Owner invitation creation through PostgREST succeeded.
- Member invitation creation through PostgREST was denied.
- Member invitation listing returned zero rows.
- Member attempted to revoke active invitation `aeb09b4c-7df2-4853-9f75-43ccc5cd6bb4`. PostgREST returned HTTP 403 with PostgreSQL error code `42501` and message `Invitation not found or not revocable by this user`.
- Owner then called the same revoke RPC. The response body was empty; success was verified independently in the database, where `revoked_at = 2026-12-21 18:11:42.702188+00`.

**Result: PASS** for member invitation-list isolation, member revocation denial, and owner revocation success through the authenticated API. The empty RPC response alone was not treated as proof; the stored timestamp was independently checked. Owner creation and member create-denial were also verified through the authenticated PostgREST API. No production data was touched.

## 4D. Member-removal authorization and post-removal RLS — SQL role/JWT simulation — 2026-12-21

On the disposable validation project, a rollback-only transaction exercised `remove_household_member` under authenticated-role/JWT claims:

- Member attempted to remove their own membership: denied with SQLSTATE `42501` (**PASS**).
- Owner removed the active member: the member row changed to `status='removed'` with a non-null `removed_at` inside the test transaction (**PASS**).
- While that removal was in effect, the member's authenticated RLS queries returned zero shared buckets and zero household-member rows (**PASS**).
- The transaction was rolled back. A separate query confirmed the member fixture remains `status='active'` with `removed_at IS NULL`.

These are database role/JWT simulation results, not real PostgREST calls using access tokens. Real API removal and removed-session checks remain outstanding. Invitation acceptance with a separate, newly authenticated invitee also remains outstanding; the current two-user fixture cannot safely represent a new invitee who has no existing household membership.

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
| Private RLS helpers | Helpers exist only in private schema; authenticated can execute for RLS; anon cannot; public RPC names absent. |

## 6. Known validation limitations

- The SQL test harness may require environment-specific Auth user fixtures and JWT claim setup.
- A sequential SQL assertion that checks the RPC definition and lock statement is not a substitute for a real two-session concurrency test.
- A successful static inspection is not proof that RLS behavior is correct through PostgREST.
- The exact race and PostgREST steps are documented in [PHASE3_LIVE_TESTS.md](PHASE3_LIVE_TESTS.md).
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

## 4E. Member removal and access revocation through real PostgREST access tokens — 2026-12-21

Using the existing owner and member access tokens against the disposable validation project:

- Member attempted to remove their own membership through `POST /rest/v1/rpc/remove_household_member`: HTTP 403 (**PASS**).
- Owner called the same RPC to remove the active member: request completed successfully (**PASS**).
- Independent database query confirmed the member row had `status='removed'` and a non-null `removed_at`; the owner remained active with role `owner` (**PASS**).
- Using the member's already-issued access token after removal, a query of shared buckets returned zero rows (**PASS**).
- Using the same token, a query of household member records returned zero rows (**PASS**).

**Result: PASS** for member self-removal denial, owner removal, and immediate household data access revocation through real authenticated API sessions. This test was performed only in the disposable validation project. The member fixture is currently removed; do not assume it has been restored. Invitation acceptance with a separate authenticated invitee remains outstanding. Phase 3 remains NOT PASSED.


## 4F. New-invitee acceptance and privacy through real PostgREST access tokens — 2026-12-21

A third, separately confirmed Auth user was created in the disposable validation project and authenticated with a real password-grant access token:

- Invitee: `invitee@test.local`; Auth UUID `c206a207-a5e9-4a65-9985-1692ae2a85c0`.
- Owner created an email-restricted invitation for `invitee@test.local`; the invitation token remained in the local PowerShell session and was not included in this repository documentation.
- The invitee authenticated successfully and accepted the invitation through `POST /rest/v1/rpc/accept_household_invitation`. The RPC returned the expected household UUID `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`.
- Independent database verification confirmed an active membership with role `member`, matching `accepted_by`, and non-null `accepted_at`.
- The invitee's bucket API query returned HTTP 200 and exactly the three shared buckets: `fixed_obligations`, `safety_reserve`, and `future_goals`; no private buckets were returned.
- The first PowerShell count assertion incorrectly reported failure even though the raw HTTP response contained exactly those three shared buckets. The raw response was inspected and confirms the expected result; this was a test-script/assertion issue, not an RLS failure.
- The invitee's `GET /rest/v1/personal_entries?select=*` returned HTTP 200 with `[]`.
- The invitee's query for the existing owner and removed-member Personal Allowance ledger bucket IDs returned HTTP 200 with `[]`.
- The same accepted invitation token was submitted a second time. PostgREST returned HTTP 400, SQLSTATE `22023`, message `Invitation is invalid, expired, revoked, or already used`. This confirms one-time acceptance.
- A preliminary PowerShell duplicate-acceptance assertion could not parse `ErrorDetails.Message` (empty in that exception shape); the subsequent raw HTTP diagnostic captured the actual response above. The final result is PASS.

**Result: PASS** for owner invitation creation, authenticated invitee acceptance, active member role assignment, shared-bucket visibility, private-entry isolation, private-ledger isolation, and duplicate-token rejection. These requests were run only against disposable validation project `hupcrduvrzbxzvzykjgb`. No Production changes were made.

## 4G. Current Phase 3 disposition and remaining items — 2026-12-21

**Passed validation evidence:** T01–T14 SQL regression suite; schema/RLS/catalog checks; authenticated shared/private read and write isolation; ledger RPC authorization and direct-write denial; private activity isolation; invitation authorization and full new-invitee acceptance; duplicate invitation rejection; member removal and post-removal session revocation; private-helper API isolation; hardened RPC search paths; and the independent two-session ownership-transfer race.

**Accepted Security Advisor warnings:** Seven authenticated-callable SECURITY DEFINER warnings correspond to the seven intended signed-in lifecycle/ledger RPCs. Catalog checks confirmed `anon` cannot execute them, `authenticated` can, the functions use fixed `search_path=pg_catalog, public`, and authorization checks are present. These are documented as reviewed/accepted warnings, not an instruction to revoke authenticated execution.

**Plan-level limitation (not a SQL/RLS blocker):** Security Advisor reports `auth_leaked_password_protection`. Enabling HaveIBeenPwned.org leaked-password protection was attempted in Authentication → Attack Protection and Supabase rejected the change because the current plan does not include the feature. Do not upgrade Supabase now. Record this as an outstanding Auth hardening item for a supported plan or a formally approved alternative before production launch.

**Performance Advisor note:** Eighteen unused-index suggestions were observed on the mostly empty disposable validation database. They are not treated as blockers; do not drop indexes without representative workload evidence. The foreign-key index and RLS initialization-plan findings from earlier checks were addressed by the performance migration.

**Phase disposition:** Phase 3 remains NOT PASSED / not formally closed until the project completion gate is reviewed and approved. Phase 4 (repository/CI) and Phase 5 (application/UI) remain PAUSED. No Production project, schema, Auth configuration, or data was changed during these validation tests.


## 4H. Final privacy-surface review and formal security disposition — 2026-12-21

**Review target:** Disposable Phase 3 validation project `hupcrduvrzbxzvzykjgb` only. This was a read-only catalog, definition, policy, and data-integrity review. No schema, Auth, project configuration, or application data was changed.

### Privacy-surface review

- **Views and materialized views:** Catalog inspection found zero views and zero materialized views in the `public` and `private` schemas. There are therefore no database view definitions that can expose Personal Allowance data or bypass RLS.
- **Reporting queries:** The current repository tree contains the Phase 3 SQL migrations/tests and documentation, but no application/reporting-query source or stored reporting-query definitions. There are no current reporting queries to certify. Any future reporting query, view, export, or dashboard aggregation must receive a separate privacy review before use.
- **Joins and row filters:** The `bucket_transactions_select_authorized` policy joins each transaction to its bucket and permits rows only when the bucket is shared (`is_private=false`) or owned by the authenticated user. The bucket SELECT policy independently restricts private buckets to `owner_user_id=auth.uid()`. The `personal_entries` SELECT policy requires both `owner_user_id=auth.uid()` and active household membership. The `validate_personal_entry_bucket()` trigger joins buckets to active membership and requires the row's owner to match the private Personal Allowance bucket owner. Allocation, recurring-commitment, and drawdown validation triggers require shared/non-private buckets; they cannot link those shared records to Personal Allowance.
- **Shared activity:** `apply_bucket_transaction()` creates a shared activity event only when the target bucket is not private and is not a Personal Allowance. `log_shared_insert()` is attached only to shared allocation, drawdown-plan, and recurring-commitment tables. A read-only integrity query returned zero shared activity events referencing private buckets, zero personal-entry activity events, zero invalid Personal Allowance entry/bucket links, and zero Personal Allowance ledger rows attached to non-private buckets.
- **Household RPC response surface:** Catalog inspection found exactly seven public functions executable by `authenticated` and none executable by `anon`: `accept_household_invitation`, `create_household`, `create_household_invitation`, `post_bucket_transaction`, `remove_household_member`, `revoke_household_invitation`, and `transfer_household_ownership`. Their return types are respectively UUID, UUID, text, UUID, void, void, and void. The only ledger-touching client RPC, `post_bucket_transaction`, returns a transaction UUID—not a bucket balance, personal entry, or ledger row—and enforces active membership plus owner/Personal Allowance ownership authorization before inserting. The invitation-creation RPC returns its one-time token only after checking that the caller is the household owner; this is invitation material, not Personal Allowance data. The remaining household lifecycle RPCs return identifiers or void. No client-callable household RPC returns Personal Allowance entries, balances, or transaction details.
- **RLS/grants catalog:** All public application tables have RLS enabled (zero public tables without RLS). The `anon` role has no SELECT privilege on the sensitive `personal_entries`, `buckets`, or `bucket_transactions` tables. The authenticated role has the required table SELECT grants, with row visibility controlled by the reviewed RLS policies.
- **Live API corroboration:** Earlier real-token tests confirmed a newly accepted member sees the three shared buckets, receives HTTP 200 with `[]` for personal entries, and receives HTTP 200 with `[]` when querying the owner's and removed member's private ledger bucket IDs. Existing owner/member API tests likewise confirmed cross-member private rows are hidden. These live tests are recorded in sections 4A and 4F.

**Privacy-surface result: PASS for the current database schema, policies, triggers, and existing household RPC surface.** There are no current view or reporting-query definitions. Future application/reporting queries remain subject to review when introduced; this is a forward-looking control, not a current Phase 3 database defect.

### Formal security disposition

The project owner has explicitly requested the following dispositions for the disposable validation project:

1. **Accepted plan limitation — Supabase Leaked-Password Protection:** The current Supabase plan does not permit enabling HaveIBeenPwned.org leaked-password checking; Supabase returned that the feature is available on Pro Plans and up. Do not upgrade Supabase now. Accept this as a documented plan-level limitation for this Phase 3 validation decision. It is not a schema, RLS, or API test failure. Revisit before production launch if the plan changes or a separately reviewed alternative is approved.
2. **Reviewed/accepted seven SECURITY DEFINER Advisor warnings:** Accept the seven `authenticated_security_definer_function_executable` warnings for the intended signed-in RPC endpoints listed above. Catalog verification confirms `anon` cannot execute them, `authenticated` can, all seven use fixed `search_path=pg_catalog, public`, and their function bodies enforce authentication/authorization. Do not revoke authenticated EXECUTE or change them to SECURITY INVOKER merely to silence the Advisor; that would break the designed RPC contract. Re-review if any RPC signature, body, grant, or exposure changes.
3. **Deferred unused-index cleanup:** Defer index removal until representative household data and realistic query workload/traffic are available. An earlier Performance Advisor snapshot recorded 18 unused-index findings; the latest read-only Advisor refresh on 2026-12-21 reports 9 current unused-index findings. Treat the 18 as the historical review set and 9 as the latest observed count. Do not drop any of these indexes based only on an empty/near-empty validation database. Reassess with `pg_stat_user_indexes`, query plans, and representative workload before production-scale optimization. The foreign-key indexes and RLS initialization-plan improvements remain in place.

### Completion-gate reconciliation

All Phase 3 completion-gate items are now supported by recorded evidence: clean disposable migration application; schema/RLS invariants; T01–T14; real authenticated API privacy and mutation tests; invitation creation/acceptance/single-use; member removal and access revocation; ownership transfer and independent two-session race; private helper isolation; hardened client RPC search paths; reviewed Advisor findings with explicit dispositions; foreign-key/RLS performance improvements; and this final Personal Allowance privacy-surface review.

**Recommendation: READY TO BE FORMALLY MARKED PHASE 3 PASSED**, subject to the project owner's explicit final sign-off. The accepted plan limitation and deferred index cleanup are documented dispositions, not unresolved Phase 3 functional blockers. No Production changes were made.

**Sequencing remains unchanged:** Phase 4 (repository/CI) and Phase 5 (application/UI) remain PAUSED until the user explicitly approves proceeding. A Phase 3 PASS decision does not itself authorize Phase 4 or Phase 5.


## 4I. Formal Phase 3 PASS sign-off — 2026-12-21

**Decision: PASSED.** The project owner explicitly approved formal closure of Phase 3 (Database and Security) on 2026-12-21. This sign-off records completion of the Phase 3 validation gate based on the disposable validation-project evidence and the privacy-surface review above.

### Accepted and deferred findings

1. **Accepted plan limitation — Leaked-Password Protection:** HaveIBeenPwned.org leaked-password protection could not be enabled because the current Supabase plan does not include the feature; Supabase reported that it is available on Pro Plans and up. The project owner accepts this as a documented plan-level limitation for this Phase 3 sign-off. No plan upgrade is authorized or performed. Revisit the control before Production launch if the plan changes or a separately reviewed alternative is approved.
2. **Seven reviewed SECURITY DEFINER warnings — accepted:** The seven `authenticated_security_definer_function_executable` Advisor warnings relate to the intended signed-in RPC endpoints: `accept_household_invitation`, `create_household`, `create_household_invitation`, `post_bucket_transaction`, `remove_household_member`, `revoke_household_invitation`, and `transfer_household_ownership`. Review confirmed `anon` has no EXECUTE privilege, `authenticated` has the required EXECUTE privilege, all seven use fixed `search_path=pg_catalog, public`, and authorization checks are present. These warnings are accepted as reviewed design behavior; do not revoke the intended authenticated RPC access merely to silence the Advisor.
3. **Unused indexes — cleanup deferred:** Do not drop indexes based on the mostly empty validation database. The earlier Advisor snapshot reported 18 unused-index findings; the latest read-only refresh on 2026-12-21 reported 9 current findings. Cleanup is deferred until representative data and realistic workload/query-plan evidence are available. The foreign-key indexes and RLS initialization-plan improvements remain in place.

### Phase sequencing and environment boundary

- **Phase 3 (Database and Security): PASSED** as of 2026-12-21.
- **Phase 4 (Repository and CI): PAUSED.**
- **Phase 5 (Application and UI): PAUSED.**
- This Phase 3 sign-off is not authorization to begin Phase 4 or Phase 5. Work on Phase 4 must wait for the project owner's separate, explicit approval.
- **Production boundary:** No Production project, schema, Auth configuration, or data was changed for this sign-off. All live validation evidence cited in this document was gathered against disposable validation project `hupcrduvrzbxzvzykjgb`.

**Sign-off authority:** Explicit approval provided by the project owner in the project conversation on 2026-12-21.
