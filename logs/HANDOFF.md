# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-29 · **By:** Antigravity (Manager) · **Phase:** Pre-pilot (`T29` & `T32` deployed live; `T35` + Practice Week next)

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`.
- **Live web:** `https://edge.atparul.workers.dev` (deployed through `2439f3e`: includes `T29` Helpers, `T32` `/delete-account` + Admin student-ID tools, `T33` `/privacy` & `/terms`, `T34` `/ad`).
- **Live database (`edge-prod`):** Up to date through `T32` (`db-deploy` run `52567207937`, all 19 migrations applied, pre-deploy backup `pre-deploy-backup-52567207937` saved).
- **Android preview APK:** `mobile-build` run `52567650536` triggered from `2439f3e` (previous `52165364557` from `ef069aa`).
- **Done on main (`2026-12-29`):**
  - `T29` (`#92`, closes `#39`): `event_helpers` table + RLS + GRANTs + `added_by` index, `can_check_in` (max 10 helpers, 2h pre/post window), helper scanner UI + mid-session revocation lock, 21 pgTAP checks (`017_event_helpers`).
  - `T32` (`#95`, closes `#49`): `admin_update_student_id` + `delete_my_account` (`auth.uid()` only, blocks Super Admin and staff with historical records, promotes waitlist, retains anonymized `change_log`), `/admin/roles` Student ID editor, Profile two-step deletion, and public `/delete-account` page (browser-verified HTTP 200).
- Files are saved by `public/sw.js`; raise the number in `CACHE` to throw old copies away.
- Database tests run in CI (`supabase test db`, 18 pgTAP files / 306 assertions passing).
- Scope for now: technical and science events only. Institute list: `docs/15_INSTITUTES.json` (39 institutes; `PIAR` is the short name of two institutes, so never key by abbreviation).
- Open decision PRs waiting on Party A: `#21` (short entry code `K7P-4QX`, changes DB, conflicting), `#23` (EAS Observe performance metrics, app-only, conflicting), and `#83` (Dependabot lockfile failure).

## How the design works
- Colours, corners, fonts: `src/constants/theme.ts`. One light theme, no dark mode.
- `src/lib/design/badge.ts` draws a badge from a title. Do not change what an old title gives: printed certificates show it.
- `src/lib/design/pile.ts` is the falling and stacking. `src/components/pile.tsx` shows it.
- `<ThemeScope value={Themes.yes}>` recolours a part of a screen (green yes, red no, black camera).
- New icons: `node scripts/make-icons.mjs`.

## Next up
1. **Security / bug triage (`#93`, `#94`):** External reports filed `2026-12-29` (`#93` P1 premature event completion / post-completion check-in; `#94` P2 plaintext AsyncStorage cache). Decide product behavior before editing.
2. **Party B (`#40` T35):** User-level journey tests and 500-student load test.
3. **Party A (`#46`, `#48`):** First club + AD setup, 5-phone room Wi-Fi check, Parul logo/signature permissions in private folder, close `#48`, decide `#21`/`#23`/`#83`.
4. **Practice week (`#41`, 18–24 Jan)** -> First pilot event (last week of Jan).

## Not checked yet
Fresh preview APK (`52567650536`) on a real phone + 5-phone room Wi-Fi check, push delivery on a real phone, iPhone build (`T37`), and `#40` load test (`T35`).
