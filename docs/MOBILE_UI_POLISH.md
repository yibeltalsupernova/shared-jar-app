# Mobile and Responsive UI Polish

Status: implementation branch in progress; no Capacitor/native project setup is included.

## Scope

This branch is limited to presentation, responsive layout, and accessibility:
- CSS tap targets of at least 44px for primary navigation, buttons, and common form controls.
- Safe-area padding for notched devices using `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- A compact tablet layout and single-column narrow-phone layouts.
- Wrapping for page and household headings at narrow widths.
- A semantic, labelled navigation landmark, a skip-to-content link, and visible keyboard focus.
- Reduced-motion support and horizontal navigation that remains touch-scrollable.

## Explicit exclusions

No authentication/session code, Supabase client, database schema, migrations, RLS, triggers, RPCs, financial-operation logic, or backend code is changed. No Capacitor dependencies, configuration, Android project, signing, or native build setup is added. PR #10 remains a separate draft and is not changed by this branch.

## Validation

Automated checks to run on this branch:
- `npm ci`
- `npm run lint`
- `npm run typecheck`
- `npm run build`

## Manual hosted-preview checklist

After a preview is available, verify with the existing PR #10 owner and invitee test sessions without submitting any financial action:
- 320px, 360px, and 390px viewport widths: no horizontal page overflow; navigation can be horizontally scrolled.
- Tablet widths: sidebar and content remain readable; bucket cards use the available columns cleanly.
- Keyboard: skip link is reachable, focus indicator is visible, and navigation is announced as a navigation landmark.
- Android safe areas: header and bottom content are not obscured by system insets.
- On PR #10 Preview, confirm owner/member shared-bucket visibility and Personal Allowance privacy remain unchanged; this UI-only branch does not replace PR #10's pending hosted owner-form end-to-end check.

## Hosted Preview verification attempt — 2026-12-23

Preview deployment: `dpl_37NTgomzXNZYpVsuA5QDLB9Mbi3o`  
Branch: `phase5/mobile-capacitor-ui-polish`  
Commit: `b5b6152c53e3f6a4a1548876f144121076595480`  
Deployment status: **READY**  
Preview HTML: HTTP 200; title `Shared Jar`; viewport meta includes
`width=device-width, initial-scale=1.0, viewport-fit=cover`.

### Browser checks — blocked, not passed

A browser session was opened against the hosted Preview using the temporary
Vercel access link. The browser was redirected to the Vercel login screen
(`Login – Vercel`) instead of loading the Shared Jar application. Therefore
the following measurements were not valid measurements of the application:

| Requested check | Attempted result | Disposition |
|---|---|---|
| 320px phone | Browser displayed Vercel login; document width equalled 320px | **BLOCKED** — app shell did not load |
| 360px phone | Browser displayed Vercel login; document width equalled 360px | **BLOCKED** |
| 390px phone | Browser displayed Vercel login; document width equalled 390px | **BLOCKED** |
| 768px tablet | Browser displayed Vercel login; document width equalled 768px | **BLOCKED** |
| 1024px tablet | Browser displayed Vercel login; document width equalled 1024px | **BLOCKED** |
| Skip-to-content / keyboard focus | First Tab focused the Vercel login page's own skip link; the app's `.skip-link` was absent | **BLOCKED** |
| Horizontal app navigation | App navigation landmark and sidebar were absent | **BLOCKED** |
| Keyboard-open behavior | A 500px viewport-height resize was attempted on the Vercel login page only | **BLOCKED** — no app form/input was available |
| Android safe-area behavior | Viewport-fit metadata was confirmed in HTML; physical safe-area inset behavior was not observable | **PARTIAL** — code-level metadata only; device check pending |

The browser test did not reach the app. No app-level layout, navigation,
focus, form, keyboard, or privacy behavior is claimed as passed from this
attempt. In particular, a desktop viewport-height resize is not equivalent
to testing the Android software keyboard.

### Automated and deployment evidence

GitHub Actions **Run #55** (run ID `51392301779`, commit
`b5b6152c53e3f6a4a1548876f144121076595480`) completed successfully:
- Documentation and Phase 3 Contract — PASS.
- Application Lint and Typecheck — PASS (dependency installation, lint,
  and typecheck steps all successful).
- Disposable RLS Invariants — PASS; the T01–T14 suite completed successfully.

The Vercel Preview build also completed successfully and deployment is READY.
No Capacitor dependencies or native project setup were added.

### Remaining blockers before UI verification / sign-off

1. Obtain a browser session that can reach the protected Preview app rather
   than the Vercel login screen.
2. Repeat the 320px, 360px, 390px, and tablet layout checks against the app.
3. Verify the app skip link, focus ring, horizontal navigation, and actual
   interactive form behavior.
4. Verify keyboard-open and safe-area behavior on a real or suitable Android
   device/emulator.
5. Complete the separate PR #10 hosted owner-form submission and owner/member
   privacy checks recorded in the PR #10 validation document.

PR #11 remains a draft. It must not be marked ready for review until the
Phase 3 RLS/auth audit sign-off and the required hosted checks are complete.
Production and `main` remain untouched.

## Vercel Preview protection inspection — 2026-12-23

Read-only inspection of Vercel project `shared-jar-app` (`prj_G6jNQ8TsAdcDAKosUfV6g3xgYKLP`) returned:

- Vercel Authentication / SSO protection: **enabled**.
- Protection deployment scope: **`all_except_custom_domains`**.
- Password protection: **disabled**.
- Trusted IP protection: **disabled**.

This scope protects Preview deployment URLs with Vercel Authentication. It explains why an unauthenticated browser is redirected to the Vercel login page instead of loading the app. No Vercel protection setting was changed and no bypass was created.

**Recommended access path:** keep SSO enabled and authorize only the named Preview tester with the user-scoped Deployment Protection bypass/access grant. Dashboard location: Project → Settings → Deployment Protection → Vercel Authentication. Avoid disabling protection project-wide or creating a permanent public share link. A short-lived shareable bypass is a secondary option if scoped access is unavailable.

### Latest browser-test disposition

No new app-level layout or accessibility test could be run without an authenticated Preview browser session. The existing table above remains the accurate result:

- 320px, 360px, 390px, 768px, and 1024px: **BLOCKED** (browser displayed Vercel login, not the app).
- App skip-to-content and keyboard focus: **BLOCKED**.
- Horizontal app navigation: **BLOCKED**.
- Keyboard-open behavior: **BLOCKED**.
- Android safe-area behavior: **PARTIAL** (HTML viewport metadata only; no device-level inset verification).

These are not application PASS results. No new viewport measurement against the app was obtained.

**Audit gate:** Phase 3 is formally recorded as PASSED in `docs/PHASE3_VALIDATION.md` (project-owner sign-off dated 2026-12-21). The separate Phase 3 RLS/auth audit sign-off required before marking this PR ready is not evidenced as complete by the current records and remains an independent gate.

PR #11 remains open as a draft. No Capacitor/native or i18n changes were made. `main` and Production remain untouched.

## Re-run after user granted scoped Preview access — 2026-12-23

**Target deployment:** `dpl_9poVUXyfeMJfitfLgJjBk3gNxTNc`, URL `https://shared-jar-qc3r0ykgn-yibeltalsupernova.vercel.app`, READY, branch `phase5/mobile-capacitor-ui-polish`, commit `604b78f5b261616f2d60f6d2f927c84b16646bfd`.

**Browser result:** BLOCKED before app load. Fresh Playwright Chromium navigation was redirected to `https://vercel.com/login?next=/sso-api...`; final page title was `Login – Vercel`, HTTP status 200. The isolated desktop browser did not inherit the user's Vercel account session or scoped access grant. An authenticated Vercel HTML fetch returned the expected Shared Jar document, but did not provide interactive DOM access.

| Requested check | Attempt result |
|---|---|
| 320px layout | BLOCKED — Vercel login page, not app |
| 360px layout | BLOCKED — Vercel login page, not app |
| 390px layout | BLOCKED — Vercel login page, not app |
| 768px layout | BLOCKED — Vercel login page, not app |
| 1024px layout | BLOCKED — Vercel login page, not app |
| App skip-to-content / keyboard focus | BLOCKED — app not loaded |
| App horizontal navigation | BLOCKED — app not loaded |
| Keyboard-open spacing | BLOCKED — app not loaded |
| Android safe-area spacing | NOT TESTED — no device/emulator app session |

At each requested viewport, the login page's document width equalled the configured viewport width. These measurements describe only the Vercel login page and are **not** Shared Jar layout passes.

**Access limitation:** user reports granting scoped Preview access to their account, but the isolated browser does not have the user's interactive Vercel login session. I did not create a public/shareable bypass URL, change protection settings, or request credentials. The next viable route is an authorized browser session available to the test browser, or an explicitly provisioned staging/local-dev environment.

**Phase 3 audit gate:** formal Phase 3 PASS remains recorded in `docs/PHASE3_VALIDATION.md`. The separate Phase 3 RLS/auth audit sign-off remains **NOT CONFIRMED / STILL MISSING** in the current evidence set. Keep PR #11 in draft.

## Manual browser results supplied — 2026-12-23

**Target deployment:** `dpl_9poVUXyfeMJfitfLgJjBk3gNxTNc`.

No real manual browser outcomes have been supplied yet. Keep these checks explicitly **NOT TESTED** until the user provides actual observations:

- Viewports (320px, 360px, 390px, 768px, 1024px): **NOT TESTED**.
- Skip-to-content and keyboard focus: **NOT TESTED**.
- Horizontal navigation: **NOT TESTED**.
- Keyboard-open spacing: **NOT TESTED**.
- Android safe-area behavior: **NOT TESTED**.

No new browser run was performed for this documentation entry. The earlier Vercel SSO-blocked attempt remains separately recorded and is not reclassified.

**Audit gate:** keep PR #11 open as a draft until the separate Phase 3 RLS/auth audit sign-off is explicitly recorded. Formal Phase 3 project-owner PASS does not satisfy this separate audit gate. This documentation update makes no auth, RLS, database, `main`, Production, Capacitor, or i18n changes.


## GitHub Actions CI record — 2026-12-23

- **GitHub Actions Run #63 — PASS** (run ID `51398097599`).
- Workflow: **Repository CI**.
- Status: **completed**; conclusion: **success**.
- Verified head commit: `e05aee932f1c039d05f4836a3869a3a1b91dfd50`.
- This records automated CI only; it does not constitute responsive/accessibility browser verification or the separate Phase 3 RLS/auth audit sign-off.

The manual browser checks listed above remain **NOT TESTED** pending real user-supplied results. PR #11 remains open as a draft. No changes were made to `main`, Production, authentication, RLS, database objects, Capacitor, or i18n.


## Mobile navigation code-review correction — 2026-12-25

Review found that the sidebar's links are now nested inside a semantic `nav` element, while the mobile overflow/flex styles were applied only to the outer `aside`. The inner navigation therefore did not explicitly form the intended horizontal scroll-content row.

The mobile CSS now makes `.sidebar nav` a max-content-width flex row and keeps each navigation link non-shrinking and non-wrapping. The outer sidebar remains the horizontal scroll container. This is a code-level correction; real viewport/touch verification remains pending because the protected Preview browser has not been able to load the application.

