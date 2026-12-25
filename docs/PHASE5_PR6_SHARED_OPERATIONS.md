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

## Hosted Preview and database verification — 2026-12-23

### Earlier hosted Preview browser checks

The owner and member views were inspected on the PR #10 Preview using the
existing validation household and test accounts:

- **Owner view — PASS:** `nowner@test.local` opened `/app/buckets`.
  The page displayed all three shared buckets, balances, recent history, and
  the owner-only Amount, optional Note, and Record allocation controls.
- **Member view — PASS:** `invitee@test.local` opened `/app/buckets`.
  The same three shared buckets, balances, recent ledger history, and shared
  activity were visible, but the allocation form and submit control were
  absent.
- The member view did not display Personal Allowance balances or entries.
- An initial empty-household view was resolved by signing out and signing
  back in as the owner. No household was created and no membership changed.

### Live PostgreSQL authenticated-role owner allocation — PASS

On 2026-12-23, the existing `post_bucket_transaction(uuid,uuid,numeric,text,text)`
RPC was called against the hosted validation database in a PostgreSQL session
using `SET LOCAL ROLE authenticated` and the existing owner identity
(`nowner@test.local`). This was a committed database-side RPC test, not a
browser-submitted form test.

- Household: `Phase 3 Live Validation`
- Bucket: Fixed Obligations
- Allocation: `+$1.00`
- Balance before: `$101.00`
- Balance after: `$102.00`
- Transaction type: `allocation`
- Persisted ledger transaction ID:
  `9224c58d-cba4-434f-931b-7f22d884368c`
- The existing database trigger created one matching shared activity event.
- Safety Reserve and Future Goals were not changed.

The allocation was committed and persisted; it was not rolled back. The test
used the existing RPC and existing database authorization. No schema,
migration, policy, trigger, or RPC definition was changed.

### Live PostgreSQL authenticated-role privacy checks — PASS

Read checks were run in PostgreSQL sessions using the `authenticated` role
with the existing owner and member identities:

- Both owner and member could read all three shared buckets:
  Fixed Obligations, Safety Reserve, and Future Goals.
- The owner could read only the owner's own Personal Allowance bucket and
  entries.
- The member could read zero Personal Allowance buckets and zero
  Personal Allowance entries belonging to the owner.
- The shared allocation changed only the Fixed Obligations shared bucket.
  Personal Allowance balances and entries were not changed by this test.

These were database-role/RLS checks using the two test identities, not
browser-issued raw HTTP requests to PostgREST. The earlier member mutation
probe also remains valid: the member's attempted positive allocation was
rejected by the same RPC with `Not authorized to mutate this bucket`; that
probe was rolled back and left the balance, ledger count, and activity
unchanged.

### Remaining pre-merge validation

- **Pending — hosted Preview browser end-to-end owner submission:** the owner
  form was confirmed visible, and the database-side owner RPC allocation
  passed, but an owner has not yet submitted the allocation through the
  actual browser form in the hosted Preview. Do not describe the browser
  form-to-database flow as end-to-end verified until that check is completed.
- The member browser view was verified read-only. The database-side member
  denial and owner/member privacy checks passed as described above.
- GitHub Actions Run #52 for commit
  `aed507bfaabdb5dc4c00621b687ab0b7d646f498` passed all three required checks:
  Documentation and Phase 3 Contract, Application Lint and Typecheck, and
  Disposable RLS Invariants (T01–T14). The Vercel Preview deployment for the
  PR branch reported READY.
- PR #10 remains open as a draft and must not be marked ready or merged
  without separate explicit approval. Production remains untouched.

## Hosted Preview re-check attempt — 2026-12-23

The requested repeat browser test was attempted against the PR #10 Preview.
The browser was redirected to the Vercel login screen instead of loading the
Shared Jar application. The hosted owner allocation form could therefore not
be submitted, and owner/invitee browser views could not be re-opened in this
attempt.

- Browser-submitted owner allocation form-to-database: **BLOCKED / NOT RUN**.
- Owner shared-bucket view and allocation form: **NOT RE-VERIFIED** in this
  attempt.
- Invitee/member shared-bucket view and absence of allocation controls:
  **NOT RE-VERIFIED** in this attempt.
- Personal Allowance privacy in the two browser sessions: **NOT
  RE-VERIFIED** in this attempt.
- No allocation was submitted and no financial data was changed during this
  attempt.

This does not supersede the historical browser observations and the
authenticated-role PostgreSQL RPC/RLS evidence recorded above. It does mean
the requested fresh hosted end-to-end browser confirmation remains pending.
The prior database-side owner allocation is not a substitute for a
browser-submitted form test.

The Vercel Preview access/login gate is the current blocker. Obtain an
authorized browser session to the protected Preview, then repeat the owner
form submission and owner/member privacy checks. Do not use a direct database
RPC as a substitute for the browser form test.

PR #10 remains open as a draft. Do not mark it ready for review or merge it
until hosted checks and the Phase 3 RLS/auth audit sign-off are complete.
Production and `main` remain untouched.

## Vercel Preview protection inspection — 2026-12-23

Read-only inspection of Vercel project `shared-jar-app` (`prj_G6jNQ8TsAdcDAKosUfV6g3xgYKLP`) returned:

- Vercel Authentication / SSO protection: **enabled**.
- Protection deployment scope: **`all_except_custom_domains`**.
- Password protection: **disabled**.
- Trusted IP protection: **disabled**.

This scope protects Preview deployment URLs with Vercel Authentication; it explains why a browser that does not have an authorized Vercel session is redirected to the Vercel login page. No project protection setting was changed and no bypass was created during this inspection.

**Recommended access path:** keep SSO enabled and authorize only the named Preview tester using the user-scoped Deployment Protection bypass/access grant in Vercel. Do not disable Vercel Authentication project-wide and do not create a permanent public share link. Dashboard location: Project → Settings → Deployment Protection → Vercel Authentication. A short-lived shareable bypass is a secondary option if user-scoped access is unavailable.

### Latest browser-test disposition

No new owner allocation or privacy browser test could be run because this inspection did not provide an authenticated Preview browser session. The existing outcomes above remain unchanged:

- Browser-submitted owner allocation form-to-database: **BLOCKED / NOT RUN**.
- Owner/member/invitee browser privacy re-check: **NOT RE-VERIFIED**.
- Earlier hosted owner/member UI observations and authenticated-role PostgreSQL RPC/RLS tests remain historical evidence only; they are not upgraded to a fresh end-to-end browser PASS by this settings inspection.
- No allocation was submitted and no financial data was changed.

**Audit gate:** Phase 3 is formally recorded as PASSED in `docs/PHASE3_VALIDATION.md` (project-owner sign-off dated 2026-12-21). The separate Phase 3 RLS/auth audit sign-off required before marking this PR ready is not evidenced as complete by the current records and remains an independent gate.

PR #10 remains open as a draft. `main`, Production, and Supabase Production remain untouched.

## Re-run after user granted scoped Preview access — 2026-12-23

**Target deployment:** `dpl_5rohChgmUDq6Cwgj5AsqtKN6J1MJ`, URL `https://shared-jar-rczdud5vw-yibeltalsupernova.vercel.app`, READY, branch `phase5/pr6-shared-bucket-operations`, commit `1f9355965db59979870465118c294cc20857d430`.

**Browser result:** BLOCKED before app load. A fresh Playwright Chromium browser in the Vercel desktop sandbox navigated to the Preview and was redirected to `https://vercel.com/login?next=/sso-api...`; final page title was `Login – Vercel`, HTTP status 200. This sandbox browser did not inherit the user's Vercel account session or scoped access grant. The Vercel authenticated fetch helper separately returned HTTP 200 and the expected Shared Jar HTML (title `Shared Jar`), but an HTML fetch is not an interactive browser session and cannot submit the form.

- Owner browser allocation form submission: **BLOCKED / NOT RUN**.
- Owner and invitee shared-bucket browser visibility: **NOT RE-VERIFIED**.
- Owner/member/invitee Personal Allowance browser privacy: **NOT RE-VERIFIED**.
- Member allocation denial through browser: **BLOCKED / NOT RUN**.
- No allocation was submitted; no Supabase row, balance, ledger, or activity was changed by this attempt.

**Do not treat historical evidence as a new browser pass:** prior DB authenticated-role/PostgREST RLS tests and earlier browser observations remain historical. No direct RPC was used to substitute for the required browser form submission.

**Access limitation:** user reports granting scoped Preview access to their account. The isolated Vercel desktop Chromium session still has no corresponding interactive Vercel login cookie. I did not create a shareable bypass URL (which could be used by anyone holding it), alter Vercel protection, or ask for credentials. To proceed with browser testing, the authenticated browser session itself must be made available to the test browser, or the approved staging/local-dev route must be provisioned with the existing test sessions without sharing passwords/tokens.

**Phase 3 audit gate:** formal Phase 3 PASS remains recorded in `docs/PHASE3_VALIDATION.md`. The separate Phase 3 RLS/auth audit sign-off remains **NOT CONFIRMED / STILL MISSING** in the current evidence set. Keep PR #10 in draft.

## Manual browser results supplied — 2026-12-24

**Target Preview:** PR #10 protected Preview deployment
`dpl_5rohChgmUDq6Cwgj5AsqtKN6J1MJ`.

The following are user-observed manual browser outcomes supplied on
2026-12-24. They are recorded as observations, not as an independent
automated browser run.

### Owner workflow observations — 2026-12-24

- **Shared bucket visibility — OBSERVED:** the owner account
  `nowner@test.local` opened the shared buckets page and saw the three
  household-shared buckets: Fixed Obligations, Safety Reserve, and Future
  Goals.
- **Owner-only allocation controls — OBSERVED:** the owner page displayed
  the allocation form and its amount/note/submit controls.
- **Positive allocation through the browser form — OBSERVED:** the owner
  submitted a positive **$1.00** allocation to Fixed Obligations. The
  displayed balance changed from **$102.00 to $103.00**, and the matching
  shared activity entry was visible. The supplied note was
  `PR #10 browser allocation validation`.
- This was a real financial test transaction and is recorded as already
  completed; no additional transaction is authorized or implied by this
  documentation update.

### Invitee/member workflow observations — 2026-12-24

- **Shared bucket visibility — OBSERVED:** the invitee account
  `invitee@test.local` saw the same three shared buckets, including the
  updated Fixed Obligations balance of **$103.00**.
- **No allocation ability — OBSERVED:** the invitee page did not show the
  owner-only allocation form or submit control.
- **Shared history — OBSERVED:** shared activity, including the owner's
  allocation event, was visible to the invitee.
- **Personal Allowance page — OBSERVED:** the invitee's own Personal
  Allowance page showed **$0.00** and an empty private-entry list.
- **Observed member-side data boundary — OBSERVED:** the invitee's normal
  application data request returned only the invitee's own private allowance
  bucket (`is_private=true`) and no private ledger transaction rows
  (`bucket_transactions: []`). This is evidence about the invitee's own
  account view; it is not a direct-by-ID test against another user's private
  bucket.
- The member's attempted shared-bucket mutation was not newly attempted in
  this browser session. Its denial remains covered by the existing isolated
  T01–T14 regression suite and previously recorded database-side RPC test;
  do not describe this as a fresh browser denial test.

### Direct-by-ID Personal Allowance privacy test — INCOMPLETE / NOT EXECUTED

The attempted Chrome DevTools “Edit and Resend as fetch” request retained
the original filter for the invitee's own Personal Allowance rather than
substituting the owner's private bucket ID. The returned HTTP 200 therefore
did **not** test access to the owner's private bucket.

- Direct request for another user's private bucket by exact ID:
  **INCOMPLETE — NOT YET EXECUTED**.
- Direct request for another user's private entries/ledger by exact ID:
  **INCOMPLETE — NOT YET EXECUTED**.
- No pass or fail conclusion is drawn from the mistaken request. The direct
  by-ID privacy test remains an outstanding validation item.

### Browser verification limits and remaining gates — 2026-12-24

- The December 24 owner and invitee observations above are user-supplied
  manual browser observations. They do not mean the assistant's isolated
  hosted browser session can access the protected Preview.
- Automated/direct assistant browser verification remains **BLOCKED by
  Vercel Authentication / SSO** on Preview deployments, including
  `dpl_5rohChgmUDq6Cwgj5AsqtKN6J1MJ`. The isolated browser is redirected to
  the Vercel login page instead of the Shared Jar app. No protection setting
  was changed and no public bypass was created.
- The independent Phase 3 RLS/auth security audit remains
  **PENDING / UNSIGNED — NOT APPROVED**. Passing CI and the Phase 3
  project-owner validation PASS do not substitute for independent security
  sign-off.
- PR #11 manual UI checks remain **UNVERIFIED**: responsive layouts at the
  required phone/tablet widths, keyboard/focus behavior, keyboard-open
  spacing, and Android safe-area behavior have not been validated against
  the application/device.
- PR #10 and PR #11 must remain open as drafts. No merge or Production
  rollout is authorized by these observations.

## GitHub Actions CI record — 2026-12-23

- **GitHub Actions Run #62 — PASS** (run ID `51398090737`).
- Workflow: **Repository CI**.
- Status: **completed**; conclusion: **success**.
- Verified head commit: `3ddc4850b6af8d5e6a41a9c87e52a47cb0252df0`.
- This records automated CI only; it does not constitute hosted browser verification or the separate Phase 3 RLS/auth audit sign-off.

The manual browser checks listed above remain **NOT TESTED** pending real user-supplied results. PR #10 remains open as a draft. No changes were made to `main`, Production, authentication, RLS, database objects, Capacitor, or i18n.


## Separate Phase 3 RLS/auth audit sign-off — PENDING

The independent audit sign-off template is committed at
[`docs/PHASE3_RLS_AUTH_AUDIT.md`](./PHASE3_RLS_AUTH_AUDIT.md).

**Current state: PENDING / UNSIGNED — NOT APPROVED.** The reviewer has not
yet completed the reviewed commit SHA, evidence, findings disposition,
reviewer identity/date, APPROVED/BLOCKED decision, or signature. The template
must be completed against the exact commit reviewed. The Phase 3
project-owner validation PASS and successful CI runs do not substitute for
this separate audit approval.

Keep PR #10 and PR #11 open as drafts until the required gates and explicit
user approval are satisfied. Manual browser checks above remain **NOT TESTED**
until actual user-supplied results are recorded. No auth, RLS, database,
`main`, Production, Capacitor, or i18n changes are included in this
documentation-only update.


## Validation status update — 2026-12-24

- **PR #10 feature-code CI:** Run **#66** (run ID `51400501886`)
  completed with conclusion **SUCCESS** on the feature-code head commit
  `b50a48aa38f016e06b0e201d832fafabda5913ea`. All three jobs passed:
  Documentation and Phase 3 Contract; Disposable RLS Invariants (isolated
  T01–T14 suite); and Application Lint and Typecheck.
- **Documentation-update CI:** Run **#67** (run ID `51589914216`) was
  created for documentation commit `975764166e6a46c23b6ac2f77bf6c2dda20e0448`
  and later completed with conclusion **CANCELLED**. Its jobs did not complete the required checks, so this run is not a pass. Automated CI
  evidence, including Run #66, does not substitute for the outstanding
  direct-by-ID privacy test, hosted assistant browser access, or independent
  security audit.
- **Independent Phase 3 RLS/auth audit:** PENDING / UNSIGNED — NOT APPROVED.
- **Direct-by-ID privacy test:** INCOMPLETE / NOT YET EXECUTED.
- **PR #11 manual UI verification:** UNVERIFIED (responsive layouts,
  keyboard behavior, and Android safe-area behavior).
- **Hosted Preview assistant-browser access:** BLOCKED by Vercel SSO on
  protected Preview deployments, including
  `dpl_5rohChgmUDq6Cwgj5AsqtKN6J1MJ`.
- **Scope boundary:** this PR remains limited to its existing shared-bucket
  allocation scope. Capacitor and i18n remain on hold. The Ethiopia phase,
  including English, Amharic, and the Ethiopian calendar, remains planned as
  a separate future phase and is not pulled into PR #10.
- PR #10 and PR #11 remain open drafts. `main`, Production, all three test
  accounts, Supabase schema/security/auth configuration, and deployment
  configuration remain outside this documentation update.

## Final documentation-commit CI verification — 2026-12-24

- **Repository CI Run #70** (run ID `51590036195`) completed with conclusion **SUCCESS** on the exact documentation commit `c7a4f95e5cd469fd232903bf50fb679e1f2d3c54`.
- Trigger: `pull_request`; branch: `phase5/pr6-shared-bucket-operations`; workflow: `.github/workflows/ci.yml`.
- All three required jobs passed: **Application Lint and Typecheck**, **Disposable RLS Invariants** (isolated T01–T14 suite), and **Documentation and Phase 3 Contract**.
- Run details: https://github.com/yibeltalsupernova/shared-jar-app/actions/runs/51590036195
- This confirms automated checks for the documentation commit. It does **not** complete the direct-by-ID Personal Allowance privacy test, the independent Phase 3 RLS/auth audit, or outstanding hosted/device browser checks.
- **Direct-by-ID privacy test: INCOMPLETE / NOT YET EXECUTED.**
- **Independent Phase 3 RLS/auth audit: PENDING / UNSIGNED — NOT APPROVED.**
- PR #10 and PR #11 remain open drafts. No merge, Production rollout, schema/auth/RLS change, Capacitor setup, or i18n work is authorized by this CI result.


## Follow-up documentation-commit CI verification — 2026-12-24

- **Repository CI Run #71** (run ID `51591440509`) completed with conclusion **SUCCESS** on the exact documentation commit `b2b1f5f118ed0ad2b0ebee2d854c6910ecab4cc9`.
- All three required jobs passed: **Documentation and Phase 3 Contract**, **Application Lint and Typecheck**, and **Disposable RLS Invariants** (isolated T01–T14 suite).
- Run details: https://github.com/yibeltalsupernova/shared-jar-app/actions/runs/51591440509
- The lint and typecheck steps passed; the workflow's informational step `Report application checks not yet applicable` was skipped as designed.
- This confirms automated checks for this documentation commit only. It does **not** complete the direct-by-ID Personal Allowance privacy test, the independent Phase 3 RLS/auth audit, or outstanding PR #11 device/UI checks.
- **Direct-by-ID privacy test: INCOMPLETE / NOT YET EXECUTED.**
- **Independent Phase 3 RLS/auth audit: PENDING / UNSIGNED — NOT APPROVED.**
- PR #10 and PR #11 remain open drafts. No merge, Production rollout, schema/auth/RLS change, Capacitor setup, or i18n work is authorized by this CI result.


## Supplemental private-by-ID RLS verification — 2026-12-25

A read-only PostgreSQL authenticated-role/JWT-claim simulation was run directly against the disposable validation project `hupcrduvrzbxzvzykjgb`. Each query used `SET LOCAL ROLE authenticated`, set the owner or invitee JWT subject/claims, and rolled back its transaction.

Positive controls confirmed:
- Owner could read the target private bucket, its personal entries, and its bucket transactions (one row in each table).
- Invitee could read their own private bucket (one row) and all three household-shared buckets.

Cross-member checks, using the invitee identity and the owner's exact private bucket ID, returned:
- Owner private bucket: **0 rows**.
- Owner private personal entries: **0 rows**.
- Owner private bucket transactions: **0 rows**.

RLS was confirmed enabled on all three tables, and the existing SELECT policy predicates were inspected. No policies, grants, schema, data, or application code were changed.

**Disposition:** PASS for the PostgreSQL authenticated-role/JWT-claim RLS simulation, with positive controls. This is not an authenticated PostgREST/browser HTTP result. The earlier Chrome DevTools request remained inconclusive because of CORS and response-body handling; it must not be described as a browser PASS. Detailed SQL evidence is recorded in the documentation follow-up PR #12.



## Auth session resilience code-review correction — 2026-12-25

Code review found that `verifySession()` previously cleared the cached session for every failure from the Supabase Auth `/user` request. That included transient network and server failures, contradicting the documented behavior that temporary outages must not sign users out.

The implementation now distinguishes:
- Definitive invalid/rejected authentication responses (HTTP 400/401/403): clear the matching cached session.
- Network failures and other Auth server errors: preserve the matching cached session and propagate the error so protected Data API calls remain blocked until live verification succeeds.
- Stale verification responses for a session that has since changed: do not clear or overwrite the newer session.
- A successful `/user` response with a missing or mismatched user ID: clear the matching session.

A CI contract assertion was added to guard the distinction. Runtime behavior is not claimed as independently exercised by a dedicated unit test; the updated repository CI run is the verification gate for this change.

