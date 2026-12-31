# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024)

## Read first
1. `docs/20_FINAL_APP_PLAN.md`: what exists, what is missing, build order T56 to T67
2. `logs/TASKS.md` (last table), ADR-024 in `logs/DECISIONS.md`
3. Rules for events and roles: `docs/16_UNIVERSAL_PLATFORM_SPEC.md`

## Done
- A: demo saved, commit `11e9d92` on local branch `demo/web-redesign`. No secrets found. Not pushed (the repo is public). Never merge it.
- B: `archive/yellow-v1` pushed at `872ec99`, proven to be the live commit. Never change it.
- C and D: ADR-024, plan and tasks, on local branch `docs/T56-new-design-plan` (not pushed).

## Waiting on the owner
- Yes to the plan.
- Yes to T57, in this order: merge 113, `db-deploy` production from `main` (4 migrations), merge 114, `db-deploy` again (1 migration), merge 111. `db-deploy` makes a backup first.

## Facts to know
- Live website = newest `main`. Live database lacks `20270104` to `20270107`. Staging has all 24 migrations and no users or events.
- PR 114 uses ADR-022 and ADR-023. Next free ADR number: 025.
- Club team limit in the database is 5 (`set_club_team`); the owner wants 8.
- The demo has no form for speakers, agenda, FAQ, contact or images.
- Another session, "Fix EDGE web demo problems", was editing the demo folder on 31 Dec (a dark mode). Those edits are not in `11e9d92` and not in the plan.
- `node_modules` is missing in this worktree: run `npm ci` first. Docker Desktop is installed but was off.

## Design rules
- Colours, corners, fonts: `src/constants/theme.ts`. Do not change what `src/lib/design/badge.ts` draws for an old title: certificates show it.
- Demo only, never copy: `src/lib/demo.ts`, `src/lib/demo-office.ts`, `src/components/sample-*.ts`, `src/app/views.tsx`, `src/app/phone.tsx`.

## Next
T57 after the owner's yes, then T58 with the database part of T62 beside it.
