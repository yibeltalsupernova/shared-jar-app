# Phase 5 PR 2 — Browser authentication foundation

**Scope:** Supabase browser authentication and route protection only. This change does not implement household reads, financial data access, writes, RPC calls, invitations, or Personal Allowance data access.

## Configuration

Copy `.env.example` to a local `.env` and provide:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (public anon key; a publishable key may also be supplied as `VITE_SUPABASE_PUBLISHABLE_KEY`)

These values are public browser configuration. Do not add `service_role`, database passwords, migration credentials, or admin/test secrets. Configure the Supabase Auth Site URL and redirect allow-list for the app's local and approved preview origins before testing email confirmation or recovery links.

## Implemented

- Email/password registration and sign-in.
- Sign-out and persisted browser session handling, including refresh-token renewal and cross-tab storage updates.
- Password recovery email and password update from the recovery link.
- Guest-only and authenticated route guards.
- Every `/app/*` route, including `/app/allowance`, requires a valid local session.
- The Personal Allowance route remains a separate placeholder and does not import or call any household data module. Route protection is not a substitute for database RLS.

## Deliberate exclusions

No Supabase database client/query layer is introduced in this PR. The small browser Auth REST adapter sends only the public anon/publishable key and the current user's access token to Supabase Auth endpoints. It does not call PostgREST, RPCs, Storage, or Realtime. No production Supabase settings, Vercel settings, or Android/Capacitor workflows are changed.

## Validation

CI must run the repository documentation contract, application lint/typecheck, and disposable Phase 3 RLS invariants. Email delivery, confirmation, and recovery-link behavior require a separate authenticated manual test against an explicitly designated non-production Supabase project; they must not be described as verified by static CI.
