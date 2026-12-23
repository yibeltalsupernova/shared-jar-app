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
