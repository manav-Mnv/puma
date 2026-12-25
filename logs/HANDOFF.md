# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-26 · **By:** Claude (Manager) · **Phase:** new design in review

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`. ADR-015 is the new look. ADR-012 (user levels) and ADR-013 (sign-up) are not built yet.
- The new look is on branch `feat/T26-pile-design` (T26, T30, colours of T34, and the QR fixes from T20). **Do not merge it before Party A has seen it.** Party B should review it too: design is shared 50-50.
- Do not merge `feat/T20-edge-design`. Its useful parts are in the T26 branch.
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
1. Look at the new design and say yes or no to merging it.
2. Run **db-deploy** (dry run first; it should list only `20261224000001_hardening.sql`).
3. After the merge: run **mobile-build** and test the APK on a real phone. The icon, the splash screen and QR links need a new build.
4. Choose the first club and its approver by 10 January.

## Not checked yet
The new design on a real phone (only browser checks so far), push delivery on a real phone, iPhone, backup restore.
