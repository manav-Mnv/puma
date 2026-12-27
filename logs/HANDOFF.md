# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-28 · **By:** Antigravity (Manager) · **Phase:** Pre-pilot feature freeze prep (`#39` DB lane open)

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`.
- **Live web:** `https://edge.atparul.workers.dev` (includes T24, T25, T26, T27, T28, T30, T31, T33 legal pages, T34 `/ad`, T40, T41).
- **Live database (`edge-prod`):** Up to date through T31 (`db-deploy` run `52145590942` on `c95386b`; `#88`, `#89`, `#90`, and `#85` added no migrations).
- **Latest Android preview APK:** `mobile-build` run `52165364557` from `ef069aa` (`https://expo.dev/accounts/mnvdev/projects/edge-parul/builds/808a477f-c551-4c4e-96bd-83453c4bfcad`).
- **Database lane lock:** Clear and reserved for **Party B (`#39` / T29: event helpers)**. Do **not** open another DB-changing PR (`#49` T32 or `#21`) until `#39` is merged and deployed.
- **Done on main since 2026-12-26:**
  - `T23` (`#58` frontend guide), `T24` (`#33` user levels & change log), `T40` (`#34` Clubs tab & club pages), `T41` (`#43` `edge.atparul.workers.dev`), `T27` (`#59` Sentry DSN + security checks).
  - `T25` (`#70` shorter sign-up + 39 institutes), `T28` (`#73` rotating projector check-in code + cancel/re-approval), `T31` (`#71` seat limit & FIFO waiting list).
  - `T33` (`#88` public `/privacy` and `/terms`, `#90` isolated backup restore drill verified in 2.92 s with matching counts and documented in `docs/08_CICD_AND_REPO.md`).
  - `T34` (`#89` `/ad` department portal, Manage cleaned up for Admin/AD clarity).
  - CI & repo hygiene (`#72` README, `#74`–`#76` / `#82` Dependabot Expo SDK 57 guard + actions bumps, `#85` Supabase CLI bump; closed `#84`/`#86`/`#87`, requested rebase on `#83`).
- Files are saved by `public/sw.js`; raise the number in `CACHE` to throw old copies away.
- Database tests also run without Docker on PGlite, but CI is the real check.
- Scope for now: technical and science events only. Institute list: `docs/15_INSTITUTES.json` (39 institutes; `PIAR` is the short name of two institutes, so never key by abbreviation).
- Open decision PRs waiting on Party A: `#21` (short entry code `K7P-4QX`, changes DB, conflicting) and `#23` (EAS Observe performance metrics, app-only, conflicting).

## How the design works
- Colours, corners, fonts: `src/constants/theme.ts`. One light theme, no dark mode.
- `src/lib/design/badge.ts` draws a badge from a title. Do not change what an old title gives: printed certificates show it.
- `src/lib/design/pile.ts` is the falling and stacking. `src/components/pile.tsx` shows it.
- `<ThemeScope value={Themes.yes}>` recolours a part of a screen (green yes, red no, black camera).
- New icons: `node scripts/make-icons.mjs`.

## Next up
1. **Party A (`#46`, `#48`):** Share `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` privately with Hemanta, enable 2FA on Google/GitHub/Supabase/Cloudflare, meet Umang Sir with the demo + `/terms` + `/privacy` (to close `#48`) + pilot club/AD/room/5-phone Wi-Fi check, decide `#21` & `#23`.
2. **Party B (`#39` T29, then `#40` T35):** Implement `feat/T29-helpers` -> review/merge -> `db-deploy`.
3. **Party A (`#49` T32):** Admin student-ID tools + delete account (only after `#39` merges) -> `db-deploy` -> new `mobile-build`.

## Not checked yet
Fresh preview APK (`52165364557`) on a real phone + 5-phone room Wi-Fi check, push delivery on a real phone, iPhone build (`T37`), and `#40` load test (`T35`).
