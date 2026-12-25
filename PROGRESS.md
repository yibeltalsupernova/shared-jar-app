# Shared Jar — Project Progress & Handoff

> Update this file only at verified checkpoints (merged PRs or confirmed builds). Never paste secret values or API keys here.

## Current State
- **Last updated:** 2026-12-25
- **Active branch / PR:** PR #15 (`phase6/android-apk-build`) — draft, ready for final review & merge
- **Merged PRs:** #10, #13, #14 (UI/UX redesign: mobile tabs, role badges, responsive desktop layout)
- **Web (Vercel):** Verified — signing in cleanly and loading the household dashboard
- **Android (Capacitor APK):** Verified — signing in cleanly to the same Supabase backend

## Tech Stack & Backend
- **Frontend:** React / Vite
- **Mobile:** Capacitor + GitHub Actions (`.github/workflows/android-apk.yml`)
- **Backend / Auth:** Supabase (Auth + RLS)
- **Supabase Project Ref:** `hupcrduvrzbxzvzykjgb`
- **Supabase URL:** `https://hupcrduvrzbxzvzykjgb.supabase.co`

## Environment Variables & Secrets
- **Vercel (`Production` & `Preview`):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY` (Supabase Publishable key, `sb_publishable_...`)
- **GitHub Actions Secrets:**
  - `NEXT_PUBLIC_SUPABASE_URL` (mapped to `VITE_SUPABASE_URL` in workflow)
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (mapped to `VITE_SUPABASE_ANON_KEY` in workflow)
  - *Optional cleanup:* Standardize GitHub secret names to `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and update `.github/workflows/android-apk.yml` accordingly.

## Guardrails (Do Not Touch Without Explicit Request)
- Database schema & migrations
- RLS policies & RPCs
- PR #11
- Production deployments (unless explicitly deploying verified changes)

## Next Up
1. Review and merge PR #15 (`phase6/android-apk-build`)
2. Warm & joyful UI polish
3. Ethiopian localization: ETB currency, Ethiopian Calendar, Amharic language

## Latest Verified Checkpoints
- **Web preview & latest deployment:** Confirmed sign-in against `hupcrduvrzbxzvzykjgb`
- **Android Debug APK (`shared-jar-debug-apk`):** Confirmed sign-in on device
  - *Workflow run #:* (fill in)
  - *Commit SHA:* (fill in)
