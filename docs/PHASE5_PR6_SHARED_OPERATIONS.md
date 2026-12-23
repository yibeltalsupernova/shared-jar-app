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

## Validation

- Application Lint and Typecheck must pass.
- Documentation and Phase 3 Contract must pass, including the Personal Allowance privacy guard and the new shared-allocation client contract assertions.
- Disposable RLS Invariants must pass. Existing T04 assertions verify that the household owner can post a shared ledger transaction, an ordinary member cannot mutate a shared bucket, and shared activity is produced through the database trigger.
- Hosted browser verification against separate owner and member accounts remains required before merge. Verify that only the owner sees allocation controls, a successful owner allocation updates the shared balance/history/activity, a member cannot submit a shared mutation, and neither account can see another user's Personal Allowance data.
