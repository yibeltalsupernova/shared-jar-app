# Phase 5 PR 3 — Household onboarding and invitations

**Status:** Proposed in PR 3; not merged or production-validated.  
**Base:** `main` at `bbcaaf1fbb28859fdf35126cc41a881b50bc8f8d`.  
**Scope:** Browser application onboarding and invitation acceptance using the seven already-approved Phase 3 RPC contract. No SQL migration or Phase 3 policy change is included.

## Implemented in this PR

- Create a household through `public.create_household(text,text,text,text)`. The database creates the owner membership and assigns the `owner` role.
- Read the signed-in user's active membership rows and the corresponding household records through authenticated PostgREST SELECT requests subject to existing RLS.
- Display active household members and their database-assigned roles.
- Allow an active owner to create an invitation through `public.create_household_invitation(uuid,text)`. The raw bearer token is held only in component memory and rendered as a shareable `/invite/:token` link; it is not logged, persisted, or sent to analytics.
- Accept invitations through `public.accept_household_invitation(text,text)`. The database assigns the `member` role; the client cannot choose or update roles.
- Preserve an invitation URL through the existing protected-route login redirect. Invalid, expired, revoked, already-used, email-mismatched, malformed, and duplicate-membership cases receive calm, actionable messages.

## Security boundaries

- The client uses only the configured public anon/publishable key and the current signed-in access token.
- Household and membership reads use RLS-protected PostgREST SELECT endpoints. Lifecycle writes use only the existing approved RPCs.
- No direct INSERT/UPDATE/DELETE is issued against `households`, `members`, or `household_invitations`.
- No balance columns, ledger rows, personal entries, shared activity, buckets, or Personal Allowance records are queried or mutated by these screens.
- `/app/allowance` remains a separate placeholder with no imports from the household data module.
- The five frozen Phase 3 migrations, seven approved RPC definitions/grants, and Phase 3 waivers are unchanged.

## Validation and limitations

- Required PR checks: Documentation and Phase 3 Contract; Disposable RLS Invariants; Application Lint and Typecheck.
- Static CI can validate types, lint, frozen migrations, and the disposable Phase 3 SQL suite. It does not prove hosted Auth email behavior or execute these browser screens against a hosted project.
- End-to-end household creation, invitation creation/acceptance, and expiry/replay behavior still require manual testing with separate accounts on an explicitly designated non-production Supabase project.
- No Production Supabase, Vercel, or Android/Capacitor release configuration is accessed or changed.
