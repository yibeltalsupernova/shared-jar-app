# Phase 3 — Live Concurrency and PostgREST Verification

**Target:** disposable Supabase project only: `hupcrduvrzbxzvzykjgb`. Never run these steps against Production. Never use a service-role key.

## 1. Prepare two Auth users

In the validation project's Dashboard, open Authentication → Users and create two confirmed test users: one owner and one member. Copy their Auth UUIDs. Do not reuse Production users.

Replace OWNER_USER_UUID and MEMBER_USER_UUID below with those IDs.

## 2. Seed the disposable household

Run once in the validation project's SQL Editor as database owner:

~~~sql
begin;
insert into public.households(id,name,currency,pay_cadence,owner_user_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Phase 3 Live Validation','USD','monthly','OWNER_USER_UUID'::uuid);

insert into public.members(household_id,user_id,display_name,role,status) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OWNER_USER_UUID'::uuid,'Validation Owner','owner','active'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','MEMBER_USER_UUID'::uuid,'Validation Member','member','active');

insert into public.buckets(id,household_id,bucket_type,label,owner_user_id,is_private) values
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','fixed_obligations','Fixed Obligations',null,false),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','safety_reserve','Safety Reserve',null,false),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','future_goals','Future Goals',null,false),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','personal_allowance','Owner Private Allowance','OWNER_USER_UUID'::uuid,true),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','personal_allowance','Member Private Allowance','MEMBER_USER_UUID'::uuid,true);

-- Seed balances through the ledger as database owner; private rows must not
-- create shared activity events.
insert into public.bucket_transactions(household_id,bucket_id,actor_user_id,amount,transaction_type,memo) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1','OWNER_USER_UUID'::uuid,100,'adjustment','fixture'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','OWNER_USER_UUID'::uuid,100,'adjustment','fixture'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3','OWNER_USER_UUID'::uuid,100,'adjustment','fixture'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','OWNER_USER_UUID'::uuid,100,'adjustment','private fixture'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5','MEMBER_USER_UUID'::uuid,100,'adjustment','private fixture');

insert into public.personal_entries(household_id,bucket_id,owner_user_id,amount,note) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4','OWNER_USER_UUID'::uuid,25,'owner-only test'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5','MEMBER_USER_UUID'::uuid,15,'member-only test');
commit;
~~~

## 3. Two-session ownership-transfer race

Use two independent SQL Editor sessions/tabs. The target is the active member. Both sessions impersonate the original owner using the authenticated role and JWT claims.

**Session A:** run this and leave the transaction open after it returns:

~~~sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','OWNER_USER_UUID',true);
select set_config('request.jwt.claims',json_build_object('sub','OWNER_USER_UUID','role','authenticated')::text,true);
select public.transfer_household_ownership(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'MEMBER_USER_UUID'::uuid
);
-- Do not commit. This session must continue holding the household row lock.
~~~

**Session B:** while A is still open, run:

~~~sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','OWNER_USER_UUID',true);
select set_config('request.jwt.claims',json_build_object('sub','OWNER_USER_UUID','role','authenticated')::text,true);
select public.transfer_household_ownership(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'MEMBER_USER_UUID'::uuid
);
~~~

Expected: B visibly blocks. Now run COMMIT in Session A:

~~~sql
commit;
~~~

Expected: B resumes and fails with SQLSTATE 42501 because the original owner is no longer the current owner. Then run in Session B:

~~~sql
rollback;
~~~

As database owner, verify:

~~~sql
select h.id,h.owner_user_id,
 count(m.id) filter(where m.role='owner' and m.status='active') as active_owner_count,
 count(m.id) filter(where m.role='owner' and m.status='active' and m.user_id=h.owner_user_id) as matching_owner_count,
 (h.owner_user_id='MEMBER_USER_UUID'::uuid) as target_is_household_owner
from public.households h left join public.members m on m.household_id=h.id
where h.id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
group by h.id,h.owner_user_id;
~~~

Pass only if target_is_household_owner=true, active_owner_count=1, matching_owner_count=1. B returning success or not blocking is a failure.

### Restore the original owner before the API tests

The race intentionally changes the owner to the member. Record the successful race evidence first, then transfer ownership back so the API section's owner/member expectations are valid:

~~~sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','MEMBER_USER_UUID',true);
select set_config('request.jwt.claims',json_build_object('sub','MEMBER_USER_UUID','role','authenticated')::text,true);
select public.transfer_household_ownership(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 'OWNER_USER_UUID'::uuid
);
commit;
~~~

Run this only after Session B has rolled back and the final race query has been recorded.

## 4. Authenticated PostgREST/API checks (PowerShell)

Get the project URL and publishable key (or legacy anon key) from Project Settings → API. Do not use service_role, secret keys, or database passwords.

~~~powershell
$ProjectUrl = "https://hupcrduvrzbxzvzykjgb.supabase.co"
$AnonKey = "YOUR_PUBLISHABLE_OR_LEGACY_ANON_KEY"
$HouseholdId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
$OwnerUserId = "OWNER_USER_UUID"
$MemberUserId = "MEMBER_USER_UUID"
$SharedFixedId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1"
$OwnerAllowanceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4"
$MemberAllowanceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5"

$OwnerAuth = Invoke-RestMethod -Method Post -Uri "$ProjectUrl/auth/v1/token?grant_type=password" -Headers @{apikey=$AnonKey} -ContentType "application/json" -Body (@{email="OWNER_TEST_EMAIL";password="OWNER_TEST_PASSWORD"} | ConvertTo-Json)
$MemberAuth = Invoke-RestMethod -Method Post -Uri "$ProjectUrl/auth/v1/token?grant_type=password" -Headers @{apikey=$AnonKey} -ContentType "application/json" -Body (@{email="MEMBER_TEST_EMAIL";password="MEMBER_TEST_PASSWORD"} | ConvertTo-Json)
$OwnerHeaders = @{apikey=$AnonKey;Authorization="Bearer $($OwnerAuth.access_token)"}
$MemberHeaders = @{apikey=$AnonKey;Authorization="Bearer $($MemberAuth.access_token)"}
~~~

### Shared buckets are visible to the active member

~~~powershell
$Shared = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/buckets?select=id,bucket_type,label,balance&household_id=eq.$HouseholdId&bucket_type=in.(fixed_obligations,safety_reserve,future_goals)" -Headers $MemberHeaders)
$Shared | Format-Table
if ($Shared.Count -ne 3) { throw "FAIL: expected all three shared buckets" }
~~~

### Owner's Personal Allowance is invisible to the other member

~~~powershell
$OtherBucket = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/buckets?select=id,bucket_type,owner_user_id,balance&id=eq.$OwnerAllowanceId" -Headers $MemberHeaders)
$OtherEntries = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/personal_entries?select=id,bucket_id,owner_user_id,amount,note&bucket_id=eq.$OwnerAllowanceId" -Headers $MemberHeaders)
$OtherLedger = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/bucket_transactions?select=id,bucket_id,amount,memo&bucket_id=eq.$OwnerAllowanceId" -Headers $MemberHeaders)
$OwnBucket = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/buckets?select=id,bucket_type,owner_user_id,balance&id=eq.$OwnerAllowanceId" -Headers $OwnerHeaders)
$OwnEntries = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/personal_entries?select=id,bucket_id,owner_user_id,amount,note&bucket_id=eq.$OwnerAllowanceId" -Headers $OwnerHeaders)
if ($OtherBucket.Count -ne 0 -or $OtherEntries.Count -ne 0 -or $OtherLedger.Count -ne 0) { throw "FAIL: cross-member private read" }
if ($OwnBucket.Count -ne 1 -or $OwnEntries.Count -ne 1) { throw "FAIL: owner cannot read own private data" }
"PASS: private reads"
~~~

### Cross-member private write must be denied

~~~powershell
function Assert-ApiDenied {
  param([string]$Label, [scriptblock]$Request)
  try {
    $null = & $Request
    throw "REQUEST_SUCCEEDED"
  } catch {
    if ($_.Exception.Message -eq "REQUEST_SUCCEEDED") {
      throw "FAIL: $Label unexpectedly succeeded"
    }
    $response = $_.Exception.Response
    if ($null -eq $response) {
      throw "FAIL: $Label did not return an HTTP response: $($_.Exception.Message)"
    }
    $status = [int]$response.StatusCode
    if ($status -notin @(401,403)) {
      throw "FAIL: $Label expected HTTP 401/403 but received $status"
    }
    "PASS: $Label denied with HTTP $status"
  }
}
~~~

~~~powershell
Assert-ApiDenied "cross-member private insert" {
  Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/personal_entries" -Headers $MemberHeaders -ContentType "application/json" -Body (@{household_id=$HouseholdId;bucket_id=$OwnerAllowanceId;owner_user_id=$OwnerUserId;amount=999;note="cross-member probe"} | ConvertTo-Json)
}
~~~

The member must also be unable to post through the RPC to the owner's private allowance:

~~~powershell
Assert-ApiDenied "member posting to another user's Personal Allowance" {
  Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/post_bucket_transaction" -Headers $MemberHeaders -ContentType "application/json" -Body (@{p_household_id=$HouseholdId;p_bucket_id=$OwnerAllowanceId;p_amount=-1;p_transaction_type="spend";p_memo="cross-member private RPC probe"} | ConvertTo-Json)
}
~~~

### Private ledger must not create shared activity

~~~powershell
$ActivityBefore = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/shared_activity_events?select=id,event_type,entity_type,entity_id,summary&household_id=eq.$HouseholdId" -Headers $MemberHeaders)
Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/post_bucket_transaction" -Headers $MemberHeaders -ContentType "application/json" -Body (@{p_household_id=$HouseholdId;p_bucket_id=$MemberAllowanceId;p_amount=-1;p_transaction_type="spend";p_memo="private isolation probe"} | ConvertTo-Json)
$ActivityAfter = @(Invoke-RestMethod -Method Get -Uri "$ProjectUrl/rest/v1/shared_activity_events?select=id,event_type,entity_type,entity_id,summary&household_id=eq.$HouseholdId" -Headers $MemberHeaders)
if ($ActivityAfter.Count -ne $ActivityBefore.Count) { throw "FAIL: private post changed shared activity" }
if (@($ActivityAfter | Where-Object {$_.entity_id -eq $MemberAllowanceId}).Count -ne 0) { throw "FAIL: private bucket leaked to activity" }
"PASS: no private activity event"
~~~

### Direct balance/ledger writes must fail; RPC path must work

~~~powershell
Assert-ApiDenied "direct bucket balance update" {
  Invoke-RestMethod -Method Patch -Uri "$ProjectUrl/rest/v1/buckets?id=eq.$SharedFixedId" -Headers $OwnerHeaders -ContentType "application/json" -Body (@{balance=999} | ConvertTo-Json)
}

Assert-ApiDenied "direct bucket ledger insert" {
  Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/bucket_transactions" -Headers $OwnerHeaders -ContentType "application/json" -Body (@{household_id=$HouseholdId;bucket_id=$SharedFixedId;actor_user_id=$OwnerUserId;amount=10;transaction_type="adjustment"} | ConvertTo-Json)
}

# Member's own Personal Allowance RPC must succeed.
Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/post_bucket_transaction" -Headers $MemberHeaders -ContentType "application/json" -Body (@{p_household_id=$HouseholdId;p_bucket_id=$MemberAllowanceId;p_amount=-1;p_transaction_type="spend";p_memo="authorized private RPC"} | ConvertTo-Json)

# Member must not post to a shared bucket.
Assert-ApiDenied "member posting to shared bucket" {
  Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/post_bucket_transaction" -Headers $MemberHeaders -ContentType "application/json" -Body (@{p_household_id=$HouseholdId;p_bucket_id=$SharedFixedId;p_amount=1;p_transaction_type="allocation";p_memo="unauthorized shared RPC"} | ConvertTo-Json)
}

# Owner's shared-bucket RPC must succeed.
Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/post_bucket_transaction" -Headers $OwnerHeaders -ContentType "application/json" -Body (@{p_household_id=$HouseholdId;p_bucket_id=$SharedFixedId;p_amount=1;p_transaction_type="allocation";p_memo="authorized shared RPC"} | ConvertTo-Json)
~~~

For each expected denial, confirm the response is a permission/RLS denial (normally HTTP 401/403 with SQLSTATE 42501), not a network, authentication, or malformed-request error.


## 4A. Invitation RPC authorization — authenticated PostgREST verified

On the disposable validation project, invitation behavior was tested through real PostgREST requests using the owner and member access tokens:

- Owner invitation creation through PostgREST succeeded; the owner could list the resulting invitation records.
- Member invitation creation through PostgREST was denied.
- Member invitation listing returned zero rows.
- Member revocation of an active invitation returned HTTP 403 with PostgreSQL SQLSTATE `42501` and message `Invitation not found or not revocable by this user`.
- Owner revocation of that same invitation succeeded. A follow-up database query showed `revoked_at = 2026-12-21 18:11:42.702188+00`.

The member-denial test was performed before the owner revoked the invitation, so it exercised an active invitation. Earlier owner-create/member-create-denial results from database role/JWT simulation are recorded in `docs/PHASE3_VALIDATION.md`.

## 4B. Member removal API checks — completed

Using the existing owner/member PowerShell access tokens against the disposable validation project:

- Member self-removal through `POST /rest/v1/rpc/remove_household_member` returned HTTP 403 (PASS).
- Owner removal RPC completed successfully (PASS).
- Independent database verification showed the member status was `removed` with a populated `removed_at`; owner remained active.
- The removed member's still-issued access token returned zero shared buckets.
- The same token returned zero household member records.

**Result: PASS.** The removed member fixture is currently in `removed` status. If later tests require an active member, restore/reseed this disposable fixture deliberately and verify the owner invariant. Do not alter Production.

## 5. Confirm private schema is not exposed

In Project Settings → API → Exposed schemas, confirm private is NOT listed. Do not add it. Then run:

~~~powershell
try {
  $null = Invoke-RestMethod -Method Post -Uri "$ProjectUrl/rest/v1/rpc/is_household_member" -Headers $MemberHeaders -ContentType "application/json" -Body (@{h_id=$HouseholdId} | ConvertTo-Json)
  throw "FAIL: private helper RPC is exposed"
} catch {
  if ($_.Exception.Message -eq "FAIL: private helper RPC is exposed") { throw }
  "Expected no PostgREST helper endpoint: $($_.Exception.Message)"
}
~~~

A route-not-found/schema-cache response is expected; a successful boolean response is a failure.

## 6. Catalog verification

~~~sql
select n.nspname,p.proname,
 has_schema_privilege('authenticated',n.nspname,'USAGE') as auth_usage,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as auth_execute,
 has_schema_privilege('anon',n.nspname,'USAGE') as anon_usage,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 p.prosecdef,p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.proname in ('is_household_member','is_household_owner')
order by n.nspname;

select count(*) as public_helper_functions
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('is_household_member','is_household_owner');
~~~

Expected: two rows in private; authenticated usage/execute true; anon usage/execute false; SECURITY DEFINER true; search_path pg_catalog, public; public_helper_functions = 0.

## 7. Cleanup

After evidence is recorded, run as database owner:

~~~sql
delete from public.households where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
~~~

Then delete the two test users in Authentication → Users. Do not delete Production users.

## 8. Evidence required

Record Session A success/lock hold, Session B visible block and 42501 rejection, final owner query, every API status and row count, the Exposed schemas setting, catalog output, and Security Advisor output. Phase 3 stays NOT PASSED until all live tests pass.


## 4C. New-invitee invitation acceptance and privacy — completed 2026-12-21

Use the already-authenticated invitee session and the owner-created invitation token from the same PowerShell session. Do not print or commit the token.

Actual validation against disposable project `hupcrduvrzbxzvzykjgb`:

- Invitee `invitee@test.local` authenticated successfully; Auth UUID: `c206a207-a5e9-4a65-9985-1692ae2a85c0`.
- Owner-created invitation was restricted to the invitee email. Acceptance via `POST /rest/v1/rpc/accept_household_invitation` returned household UUID `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`.
- Independent database verification confirmed the invitee's active `member` membership and the invitation's matching `accepted_by` plus non-null `accepted_at`.
- Invitee bucket query: HTTP 200; exactly three shared buckets returned (Fixed Obligations, Safety Reserve, Future Goals), no private bucket returned.
- The initial PowerShell count assertion gave a false failure; inspection of the raw HTTP response confirmed exactly three rows. Use raw response inspection if PowerShell array/scalar conversion makes a count assertion ambiguous.
- Invitee personal-entry query: HTTP 200, response `[]`.
- Invitee query for owner and removed-member private ledger bucket IDs: HTTP 200, response `[]`.
- Duplicate acceptance of the same token: HTTP 400, SQLSTATE `22023`, message `Invitation is invalid, expired, revoked, or already used` (**PASS**). The first duplicate-test script could not read the exception's `ErrorDetails.Message`; the follow-up raw HTTP diagnostic captured the status and body.

**Result: PASS** for authenticated acceptance, correct member role, shared visibility, private-entry and private-ledger isolation, and single-use invitation enforcement.

## 4D. Current security findings and plan limitation — 2026-12-21

- Seven Security Advisor `authenticated_security_definer_function_executable` warnings remain for intended signed-in RPC endpoints. The catalog was checked: `anon` has no EXECUTE; `authenticated` has EXECUTE; all seven use fixed `search_path=pg_catalog, public` and enforce authorization. Do not revoke authenticated execution merely to silence the warning; it would break the intended app RPC contract.
- Security Advisor also reports `auth_leaked_password_protection`. Enabling HaveIBeenPwned.org protection was attempted in the validation project's Authentication → Attack Protection settings. Supabase returned: `Configuring leaked password protection via HaveIBeenPwned.org is available on Pro Plans and up.` This is a current-plan limitation, not a failed SQL/RLS test. **Do not upgrade Supabase now.** Keep it recorded as an Auth hardening item to resolve on a supported plan or through a separately reviewed, approved alternative before production launch.
- Performance Advisor showed 18 unused-index suggestions on the nearly empty disposable project. Do not remove indexes based only on this result; review after representative workload. Earlier unindexed-FK and RLS initialization-plan findings were addressed by the performance migration.

## 4E. Phase 3 / project sequencing gate — 2026-12-21

The Phase 3 evidence listed in this document has passed in the disposable validation project, including SQL T01–T14, authenticated API privacy checks, invitation lifecycle, member removal, and two-session ownership-transfer concurrency.

Phase 3 remains **NOT PASSED / not formally closed** pending final review of the documented completion criteria and explicit project approval. The leaked-password feature is a plan-level limitation; it is not a schema/RLS test failure. Any production launch must separately resolve or formally accept that Auth hardening item.

**Phase 4 and Phase 5 remain PAUSED** until the user explicitly approves proceeding. **Do not modify Production.**


## 4D. Final privacy-surface review — 2026-12-21

Read-only inspection of the disposable validation project confirmed:

- Zero regular views and zero materialized views exist in `public` or `private`.
- The current repository contains no application/reporting-query source or stored reporting-query definitions; future reports/exports must be reviewed when introduced.
- Bucket transaction SELECT policy joins to `buckets` and exposes only shared buckets or the caller's own private bucket. Personal-entry SELECT requires `owner_user_id=auth.uid()` and active household membership. Validation triggers prevent personal entries from linking to another member's allowance and prevent shared allocation/commitment/drawdown records from referencing Personal Allowance.
- The balance trigger writes shared activity only for non-private, non-Personal-Allowance buckets. The shared insert logger is attached only to shared allocation, drawdown-plan, and recurring-commitment tables.
- Integrity query counts: private-bucket references in shared activity = 0; personal-entry activity events = 0; invalid personal-entry/bucket links = 0; Personal Allowance ledger rows on non-private buckets = 0.
- Exactly seven authenticated-executable public RPCs exist; none is executable by anon. The ledger RPC returns only a transaction UUID and enforces active membership and owner/private-bucket authorization. Other household RPCs return UUID, text (the owner-only one-time invitation token), or void; none returns Personal Allowance balances, entries, or ledger rows.
- All public application tables have RLS enabled. Anon has no SELECT privilege on `personal_entries`, `buckets`, or `bucket_transactions`.
- Real-token API tests are recorded in validation sections 4A and 4F: new invitee sees shared buckets only, personal entries query returns `[]`, and other members' private ledger query returns `[]`.

**Result: PASS for the current database privacy surface.** There are no current stored views or reporting queries to test; future reporting/query code must be reviewed when introduced.


## 4G. Owner-private Personal Allowance RLS verification — 2026-12-25

**Target:** disposable validation project `hupcrduvrzbxzvzykjgb`.  
**Method:** read-only PostgreSQL role/JWT-claim simulation through the Supabase database connection. Each check ran in its own transaction with `SET LOCAL ROLE authenticated`, `request.jwt.claim.sub`, and `request.jwt.claims` set to the relevant test user's Auth UUID; each transaction ended with `ROLLBACK`. No rows, policies, schema, or configuration were changed.

**Fixture identities:**
- Household: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`
- Owner Auth UUID: `1894a0bc-29d4-4f14-a488-202b818d12fa`
- Invitee Auth UUID: `c206a207-a5e9-4a65-9985-1692ae2a85c0`
- Owner private bucket: `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4`
- Invitee private bucket: `f4744d66-9140-4f9f-94d6-d08166ce676c`

### Positive controls

Under the owner's authenticated identity, the owner could read:
- Owner private bucket: **1 row**
- Owner private personal entries: **1 row**
- Owner private bucket transactions: **1 row**

Under the invitee's authenticated identity, the invitee could read:
- Invitee's own private bucket: **1 row**
- Household shared buckets: **3 rows**

These controls establish that the test identities and fixture data were present and that the test did not simply hide all data.

### Cross-member private-read checks

Under the invitee's authenticated identity, queries targeting the owner's private bucket returned:

| Resource | Invitee-visible rows | Result |
|---|---:|---|
| Owner private bucket | 0 | PASS |
| Owner private personal entries | 0 | PASS |
| Owner private bucket transactions | 0 | PASS |

### RLS policy inspection

Read-only catalog inspection confirmed RLS is enabled on `public.buckets`, `public.personal_entries`, and `public.bucket_transactions`.

The active SELECT policy predicates were inspected:
- `buckets_select_authorized`: active household membership and either a non-private bucket or ownership by `auth.uid()`.
- `personal_entries_select_owner`: `owner_user_id = auth.uid()` and active household membership.
- `bucket_transactions_select_authorized`: active household membership plus an associated bucket that is shared or owned by `auth.uid()`.

No additional policy was created. No RLS policy, grant, migration, or application code was changed.

**Disposition: PASS for the PostgreSQL authenticated-role/JWT-claim simulation of cross-member private reads, with positive controls.** This is database-role/RLS evidence, not a new authenticated PostgREST/browser HTTP result. The separate Chrome DevTools request attempt remained inconclusive because of CORS/response-body handling; it is not represented as a browser PASS. Existing real-token PostgREST evidence remains documented in section 4C.

