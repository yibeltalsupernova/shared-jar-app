# Phase 5 PR 6 — Controlled shared-bucket allocations

**Status:** Draft pull request; not merged.  
**Base:** `main` after documentation reconciliation PR #9.  
**Scope:** Owner-authorized positive allocations to existing household-shared buckets, with shared ledger history. No database schema or RPC definition changes.

## Included

- Add a shared-bucket operation client limited to Fixed Obligations, Safety Reserve, and Future Goals.
- Validate the household and bucket relationship, shared bucket type, public/non-private flags, positive amount, two-decimal precision, supported amount range, and memo length before submitting.
- Record a positive `allocation` through the existing `post_bucket_transaction` RPC. The database remains authoritative for active membership and household-owner authorization.
- Show the recent shared ledger entries for each shared bucket to active household members through the existing RLS-protected read policy.
- Show allocation controls only to the household owner. Non-owners retain read-only shared bucket and ledger views.
- Preserve the existing shared activity trigger path; the client does not write shared activity directly.
- Add CI static contract assertions for shared-bucket filtering, RPC use, owner-only UI gating, and separation from Personal Allowance.

## Explicit exclusions

- No changes to Phase 3 migrations, schema, triggers, policies, or any of the seven reviewed authenticated SECURITY DEFINER RPC definitions.
- No direct client writes to bucket balances, ledger rows, or shared activity.
- No negative/debit operations, withdrawals, transfers, recurring commitments, or payday planning.
- No Personal Allowance references or operations in the shared transaction module or shared bucket page. `/app/allowance` remains a separate owner-only route and its existing client boundary remains unchanged.
- No service-role key or privileged credential in browser code; the existing anon/publishable key and signed-in access token remain the only client credentials.
- No Production Supabase, Vercel production/deployment configuration, or Android/Capacitor release workflow changes.

## Registration and email-rate-limit UX

- Registration displays a clear confirmation-pending state after Supabase accepts a signup without returning a session. The form cannot be submitted repeatedly from that state.
- The confirmation guidance tells users to check inbox and spam folders, open the link on the same Preview site, and avoid registering again.
- Supabase email-send throttling is translated into a calm, actionable message explaining that the user should wait and check for an earlier email; the UI does not offer an immediate resend action or encourage repeated submissions.
- Existing accounts are directed toward sign-in or password recovery rather than repeated registration attempts.
- This UX does not change Supabase Auth rate limits, SMTP configuration, or email delivery settings. Custom SMTP remains a separately configured operational improvement.

## Validation

- Application Lint and Typecheck must pass.
- Documentation and Phase 3 Contract must pass, including the Personal Allowance privacy guard and the new shared-allocation/auth UX contract assertions.
- Disposable RLS Invariants must pass. Existing T04 assertions verify that the household owner can post a shared ledger transaction, an ordinary member cannot mutate a shared bucket, and shared activity is produced through the database trigger.
- Hosted browser verification against separate owner and member accounts remains required before merge. Verify that only the owner sees allocation controls, a successful owner allocation updates the shared balance/history/activity, a member cannot submit a shared mutation, and neither account can see another user's Personal Allowance data.

## Preview routing and deleted-account session handling

- Vercel serves the Vite single-page application through a catch-all rewrite to `index.html`, so direct visits and email-confirmation redirects to routes such as `/app` resolve to the React Router application.
- On startup, browser focus, and a 60-second interval, the client validates its cached access token against the Supabase Auth `/user` endpoint before protected routes are unlocked. An invalid, deleted, or mismatched account clears the local session and is redirected to sign-in.
- Before live `/user` validation, an expired or nearly expired access token is refreshed using its refresh token. Concurrent timer, focus, and API-triggered refresh attempts share one in-flight refresh, and a stale refresh response cannot overwrite a newer session.
- A refresh token explicitly rejected by Supabase clears the local session. A temporary network or server failure does not itself prove that the account is invalid: the cached session is retained for a later retry, while protected Data API requests remain gated on live Auth verification.
- Every Supabase Data API request repeats the live Auth user check before issuing the database request. The client never treats the presence of a cached localStorage token as proof of a valid account.
- This is an application-layer rejection. Supabase access tokens are JWTs and deletion does not guarantee immediate rejection of a previously issued JWT by direct PostgREST/RLS calls until expiry. Strict database-level immediate revocation requires a database-side session validity check (for example, validating the JWT `session_id` against `auth.sessions` in authorization policies/functions). Phase 3 is frozen for this PR, so no Phase 3 policies, migrations, triggers, schema, or reviewed RPC definitions are changed. That stronger database control must be separately authorized as a Phase 3 security change if required.
- Validation must include: confirmation link to the deployed Preview `/app` route loads the application; an active account passes Auth validation; deleting that account in Supabase causes the next focus/periodic/API validation to clear the browser session and block protected routes; an expired session refreshes successfully; concurrent refresh triggers do not invalidate the new session; a temporary Auth/network failure does not erase a still-present cached session; and existing Phase 3 disposable RLS invariants remain unchanged.

## Hosted Preview verification — 2026-12-23

The following checks were completed against the PR #10 Preview deployment
(`00162fa51495a8fc9fb2277bf61476a74de338a8`) using the existing validation
household and test accounts. No owner allocation was submitted.

### Browser checks

- **Owner view — PASS:** `nowner@test.local` signed in and opened
  `/app/buckets`. The Preview displayed the existing Phase 3 Live Validation
  household, all three shared buckets, their balances and recent history, and
  the Amount, optional Note, and Record allocation controls for each bucket.
- **Member view — PASS:** `invitee@test.local` signed in and opened
  `/app/buckets`. The Preview displayed the same three shared buckets,
  balances, recent ledger history, and shared activity, but no allocation
  form, amount input, note input, or Record allocation button.
- The member's read-only view retained the shared Personal Allowance boundary
  notice. No Personal Allowance information was displayed.
- An initial empty-household screen was resolved by signing out and signing
  back in as the owner; the existing household and membership then loaded.
  No household was created and no membership was changed.

### Database authorization probe — PASS

A non-mutating authorization probe was run against the existing
`post_bucket_transaction(uuid,uuid,numeric,text,text)` RPC using PostgreSQL's
`authenticated` role and the existing `invitee@test.local` user ID, targeting
the existing Fixed Obligations shared bucket with a nominal positive
allocation. The RPC rejected the member with:

`Not authorized to mutate this bucket`

The probe ran inside a transaction that was rolled back. A follow-up read
confirmed the Fixed Obligations balance remained `101.00`, its transaction
count remained `2`, and no probe memo row existed. No ledger entry, balance
change, or shared activity event was persisted.

This is a database-role/RPC authorization test, not a browser-issued raw HTTP
request to PostgREST. It directly exercises the database authorization
boundary under the member identity. The ordinary member cannot gain write
authority by bypassing the owner-only UI.

### Remaining pre-merge validation

- The owner-side successful allocation flow has **not** been exercised in the
  hosted Preview; no test allocation was submitted.
- Personal Allowance privacy checks remain governed by the existing Phase 3
  and PR #5 validation evidence; this session did not attempt to inspect or
  alter private entries.
- Required PR CI checks must be confirmed on the updated commit.
- PR #10 remains a draft and must not be merged without separate review and
  explicit approval. Production remains untouched.
