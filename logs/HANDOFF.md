# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-30 · **By:** Antigravity (Manager) · **Phase:** Pre-pilot (`T29`, `T32`, `#93`/`#94` security fixes deployed live; `T35` + Practice Week next)

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`.
- **Live web:** `https://edge.atparul.workers.dev` (deployed through `54ea8b9` + UI polish: includes `#93` post-completion check-in lock, `#94` memory-only PII cache, `T29` Helpers, `T32` `/delete-account` + Admin student-ID tools, `T33` `/privacy` & `/terms`, `T34` `/ad`).
- **Live database (`edge-prod`):** Up to date through `20270103000001_lock_completed_checkin.sql` (`db-deploy` run `52576361031`, all 20 migrations applied, pre-deploy backup `pre-deploy-backup-52576361031` saved).
- **Android preview APK:** Triggered fresh `mobile-build` from updated `main` (previous builds: `52567650536` from `2439f3e`, `52165364557` from `ef069aa`).
- **Done on main (`2026-12-29` – `2026-12-30`):**
  - `T29` (`#92`, closes `#39`): `event_helpers` table + RLS + GRANTs + `added_by` index, `can_check_in` (max 10 helpers, 2h pre/post window), helper scanner UI + mid-session revocation lock, 21 pgTAP checks (`017_event_helpers`).
  - `T32` (`#95`, closes `#49`): `admin_update_student_id` + `delete_my_account` (`auth.uid()` only, blocks Super Admin and staff with historical records, promotes waitlist, retains anonymized `change_log`), `/admin/roles` Student ID editor, Profile two-step deletion, and public `/delete-account` page (browser-verified HTTP 200).
  - **Security (`#97`, closes `#94` & resolves `#93` + UI polish):** Locked `check_in_by_ticket`, `self_check_in`, and helper `can_check_in` once `status = 'completed'` (`20270103000001_lock_completed_checkin.sql`, `019_lock_completed_checkin.test.sql`); kept sensitive data (`profile`, `tickets`, `certificates`, `notifications`) strictly in memory while persisting only public catalogs (`events`, `clubs`, `institutes`) in `edge.data.2` and scrubbing legacy `edge.data.1`/`edge.tickets.*`; added early-completion warning and hid scan/display tools once completed.
- Files are saved by `public/sw.js`; raise the number in `CACHE` to throw old copies away.
- Database tests run in CI (`supabase test db`, 19 pgTAP files / 313 assertions passing).
- Scope for now: technical and science events only. Institute list: `docs/15_INSTITUTES.json` (39 institutes; `PIAR` is the short name of two institutes, so never key by abbreviation).
- Open decision PRs waiting on Party A: `#21` (short entry code `K7P-4QX`, changes DB, conflicting), `#23` (EAS Observe performance metrics, app-only, conflicting), and `#83` (Dependabot lockfile failure).

## How the design works
- Colours, corners, fonts: `src/constants/theme.ts`. One light theme, no dark mode.
- `src/lib/design/badge.ts` draws a badge from a title. Do not change what an old title gives: printed certificates show it.
- `src/lib/design/pile.ts` is the falling and stacking. `src/components/pile.tsx` shows it.
- `<ThemeScope value={Themes.yes}>` recolours a part of a screen (green yes, red no, black camera).
- New icons: `node scripts/make-icons.mjs`.

## Next up
1. **Party B (`#40` T35):** User-level journey tests and 500-student load test.
2. **Party A (`#46`, `#48`):** First club + AD setup, 5-phone room Wi-Fi check, Parul logo/signature permissions in private folder, close `#48`, decide `#21`/`#23`/`#83`.
3. **Practice week (`#41`, 18–24 Jan)** -> First pilot event (last week of Jan).

## Not checked yet
Fresh preview APK (post-`#97` build) on a real phone + 5-phone room Wi-Fi check, push delivery on a real phone, iPhone build (`T37`), and `#40` load test (`T35`).
