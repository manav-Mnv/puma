# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-26 · **By:** Claude (Manager) · **Phase:** new design is live

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`. ADR-015 is the new look. ADR-012 (user levels) is built in T24. ADR-013 (sign-up) is not built yet.
- The new look is live (#29: T26, T30, colours of T34, and the QR fixes from T20). Party B can still ask for changes: design is shared 50-50.
- Live since #30: placeholders in lists, website saved in the browser.
- Loading screen (falling letters): `loading-page.web.tsx` + `global.css` for the website, `loading-page.tsx` for phones. New words on it need the small font cut again, see the note in `global.css`.
- T24 is in review (branch `feat/T24-user-levels`). The website needs the new database: after merging, run **db-deploy** straight away, or Clubs, Manage and roles show errors.
- T40 is in review on top of T24 (branch `feat/T40-club-pages`, ADR-016): Clubs tab, club pages, Add a club for staff. Merge T24, then T40, then run **db-deploy** once for both.
- A student becomes a host by being on the team of a club: Clubs, the club, Manage the team. A club needs 2 people on the team before it can host.
- T41 (branch `feat/T41-web-address`, on top of T40) moves the website to `edge.atparul.workers.dev`. Follow the order in ADR-017; merging it before the Cloudflare change makes the deploy check fail.
- After db-deploy: add the departments and give every AD a department (Manage roles). An AD without one gets no requests; Admins see them all.
- Database tests also run without Docker on PGlite, but CI is the real check.
- Files are saved by `public/sw.js`; raise the number in `CACHE` to throw old copies away.
- Do not merge `feat/T20-edge-design`. Its useful parts are in main.
- Party A did T26, T30 and most of T34, which were Party B's. Proposed in return: Party B takes T25 and T29. Party B has not answered yet.
- Scope for now: technical and science events only.
- Institute list: `docs/15_INSTITUTES.json`, 39 institutes. Not in the app yet (T25). PIAR is the short name of two institutes, so never use it as a key.
- Other open pull requests: #21 (short ticket code), #23 (Expo Observe). Both wait for Party A.

## How the design works
- Colours, corners, fonts: `src/constants/theme.ts`. One light theme, no dark mode.
- `src/lib/design/badge.ts` draws a badge from a title. Do not change what an old title gives: printed certificates show it.
- `src/lib/design/pile.ts` is the falling and stacking. `src/components/pile.tsx` shows it.
- `<ThemeScope value={Themes.yes}>` recolours a part of a screen (green yes, red no, black camera).
- New icons: `node scripts/make-icons.mjs`.

## Party A must do
1. Run **db-deploy** (dry run first; it should list `20261224000001_hardening.sql`, `20261227000001_user_levels.sql` once T24 is merged, and `20261228000001_club_pages.sql` once T40 is merged).
2. Run **mobile-build** and test the APK on a real phone. The icon, the splash screen and QR links need a new build.
3. Choose the first club and its approver by 10 January.

## Not checked yet
The new design on a real phone (only browser checks so far), push delivery on a real phone, iPhone, backup restore.
