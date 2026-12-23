# Phase 5 PR 5 — Private Personal Allowance

**Status:** MERGED — GitHub PR #8 was squash-merged into `main` on 2026-12-22.  
**Merge commit / resulting `main` HEAD at reconciliation baseline:** `20aaa156c9b3e84e2de5ae6ae172cc19a81277e7`.  
**PR head:** `5e082245d3fbad529b326ff5258cb023103a158e`.  
**CI evidence:** Run #37 passed all three required checks: Documentation and Phase 3 Contract, Application Lint and Typecheck, and Disposable RLS Invariants (T01–T14).  
**Scope:** Owner-only Personal Allowance display and private ledger-entry screen. No Phase 3 migration or approved SECURITY DEFINER RPC definition was changed.

## Included

- Display the signed-in user's own private Personal Allowance for each active household.
- Create the user's private allowance bucket on first visit when one does not exist, using the existing authenticated insert grant and RLS policy.
- Display the private allowance balance and the latest 30 private ledger transactions.
- Add money or record personal spending through the existing `post_bucket_transaction` RPC. No direct balance or ledger writes are issued by the browser.
- Keep notes and transaction history inside the private allowance screen; use neutral, non-judgmental language.

## Privacy and authorization boundary

- Every allowance bucket read is scoped by household ID, `bucket_type = personal_allowance`, `owner_user_id = auth.uid()`, and `is_private = true`.
- Ledger reads are scoped by household ID, the exact private bucket ID, and `actor_user_id = auth.uid()`; database RLS remains the authorization boundary.
- The existing database policy permits a member to read their own private bucket/ledger and denies other household members. The existing transaction RPC validates active membership and private bucket ownership.
- The allowance client does not query `shared_activity_events`, shared bucket data, reports, or another member's private data.
- Personal transactions continue to use the existing ledger trigger path; Personal Allowance transactions must not create shared activity.
- The browser uses only the existing anon/publishable key plus the signed-in user's access token. No privileged credential is added.

## Frozen scope

- All five Phase 3 migrations and seven reviewed authenticated SECURITY DEFINER RPC definitions remain unchanged.
- Phase 3 and Phase 4 remain PASSED; this PR does not reopen either phase.
- No Production Supabase, Vercel deployment/configuration, or Android/Capacitor release workflow is accessed or changed.
- CI passed Documentation and Phase 3 Contract, Application Lint and Typecheck, and Disposable RLS Invariants (T01–T14) in Run #37.
- Hosted browser verification against two active household accounts remains a separate validation requirement; CI evidence does not substitute for it.
