# Shared Jar App

Shared Jar App is a calm, privacy-first household money allocation product. Its core model separates shared household planning from each member's private Personal Allowance.

## Project documentation

The canonical project documentation lives in [docs/](docs/README.md).

- [Database architecture](docs/DATABASE.md)
- [Security and privacy model](docs/SECURITY.md)
- [Phase 3 validation gate](docs/PHASE3_VALIDATION.md)

**Documentation rule:** Update the relevant files in docs/ whenever database schema, security policy, or product rules change. Keep migrations and tests synchronized with those documented decisions.

**Current project stage:** Phase 3 — Database and Security (**NOT PASSED**). The corrected T01–T14 SQL regression suite and two-session ownership race have passed in a disposable Supabase validation project. Foreign-key/RLS performance hardening is applied, both authorization helpers are in the non-exposed `private` schema, and the seven intended privileged RPCs have hardened search paths. Invitation lifecycle checks have passed through real authenticated PostgREST tests. Member-removal authorization and post-removal RLS isolation have passed rollback-only database role/JWT simulation; real PostgREST removal and removed-session tests, plus invitation acceptance with a separate invitee, remain outstanding; the private helper route check passed (HTTP 404). Leaked-password protection is unavailable on the validation project's current Supabase plan and is documented as a pre-launch hardening limitation. Phase 4 repository/CI setup and Phase 5 application implementation remain blocked.
