# Phase 4 Prep — Repository & CI (PAUSED)

- **Repo:** `yibeltalsupernova/shared-jar-app` (`main`)
- **Status:** Phase 4 & Phase 5 PAUSED; Vercel production & Android APK release untouched
- **Baseline:** Phase 3 PASSED (`2026-12-21`)
  - `docs/PHASE3_VALIDATION.md` (`7127db6da1af05abebe9abbeac377b203ae34d`)
  - `docs/README.md` (`3fcb605f87d50bdec1ae1284db7046870fc92369`)

## 1. Alignment Audit Against Existing Docs
- [ ] Verify branch protection & required checks are not yet wired (no `.github/workflows/` present in `docs/` view).
- [ ] Cross-check product/access rules in `docs/01_PRODUCT_SPEC.md` and `docs/03_PHASE1_BLUEPRINT.md` against CI scope.
- [ ] Cross-check schema/security baselines in `docs/03_DB_SECURITY_SCHEMA.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, and `docs/PHASE3_LIVE_TESTS.md`.
- [ ] Confirm `supabase/shared_jar_phase3_security_tests*.sql` and `supabase/shared_jar_phase3_revised_sche*.sql` are referenced as the regression baseline.

## 2. Secret & Workflow Boundaries (Pre-Unpause)
- **Web (Vercel):** Preview/prod tokens isolated; never expose service-role keys to client builds.
- **Android APK (Capacitor / GitHub Actions):** Keystore/signing secrets restricted to protected release environments; keep PR/fork workflows read-only.
- **Supabase:** Keep anon key separate from any privileged migration/test credentials; prohibit pointing CI fixtures at production.

## 3. RLS Invariant Checklist for Future CI Fixtures
- [ ] Shared buckets: visible to active members; denied to non-members/removed members (align with member-removal simulation in `docs/DATABASE.md` & `docs/SECURITY.md`).
- [ ] Personal Allowance: strictly private to owner; denied to all other users including co-members.
- [ ] Treat the 7 authenticated `SECURITY DEFINER` RPCs as frozen until explicitly re-reviewed.

## 4. Known Phase 3 Waivers (Do Not Flag as Regressions)
| Item | Status | Notes / Re-review Trigger |
|---|---|---|
| Leaked-Password Protection | Accepted / Deferred | Supabase plan limitation; re-check on plan upgrade |
| `SECURITY DEFINER` RPC warnings (7) | Accepted / Deferred | Logged in Phase 3 sign-off; re-check on RPC changes |
| Unused indexes | Deferred | Re-evaluate after Phase 5 query traffic |

## 5. Phase 4 Unpause Gate
- [ ] All items in Sections 1–4 reviewed and merged to `main`.
- [ ] Explicit decision to unpause Phase 4 (Phase 5 stays paused until CI green).
