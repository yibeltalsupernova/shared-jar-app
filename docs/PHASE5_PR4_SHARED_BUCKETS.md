# Phase 5 PR 4 — Shared buckets (read-only)

**Status:** Open for review; not merged and not production-validated.  
**Base:** `main` at `0d1dccc4e80ac03bbe42f6d0dc3c43caa6d8b7d3`.  
**Scope:** Read-only browser presentation of the three household-shared bucket types and shared activity. No SQL migration, database policy, RPC, or Phase 3 contract change is included.

## Included

- Display Fixed Obligations, Safety Reserve, and Future Goals for each active household.
- Display the database-configured bucket label, current balance, and a planned amount when one exists.
- Show a neutral not-yet-set-up state when a shared bucket row is absent. The current household-creation RPC does not seed bucket rows; this PR does not invent records or add setup writes.
- Display the latest shared activity events and attribute them to active household display names where available.
- Keep the existing responsive, calm visual language and use neutral, forward-looking copy.

## Read and authorization boundary

- The client reads only `buckets` rows matching the three shared bucket types, `owner_user_id IS NULL`, and `is_private = false`.
- The client reads `shared_activity_events` only. Active-member RLS policies remain the authorization boundary for both datasets.
- The client does not query `personal_entries`, `bucket_transactions`, Personal Allowance rows, or any private activity source.
- The screen has no bucket creation, balance mutation, ledger posting, or other financial write controls. It does not call `post_bucket_transaction` or any RPC.
- `/app/allowance` remains routed to the separate `AllowanceBoundaryPage`; that page and its zero-query boundary are unchanged.
- The browser continues to use only the public anon/publishable key and the signed-in user's access token.

## Frozen scope and validation

- All five Phase 3 migrations, seven approved authenticated SECURITY DEFINER RPCs, Phase 3 waivers, and Phase 4 CI/branch-protection configuration remain unchanged.
- CI must pass all three required checks: Documentation and Phase 3 Contract; Application Lint and Typecheck; Disposable RLS Invariants.
- Static CI and code review do not replace hosted browser verification. A designated non-production Supabase project and separate active-member accounts are required to verify the shared read experience end-to-end.
- No Production Supabase, Vercel deployment/configuration, or Android/Capacitor release workflow is accessed or changed.
