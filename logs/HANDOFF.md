# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
1. `docs/20_FINAL_APP_PLAN.md`: build order T56 to T68. Approved by the owner on 31 Dec with the changes in ADR-025.
2. `logs/TASKS.md` (last table), ADR-024 and ADR-025 in `logs/DECISIONS.md`
3. Rules for events and roles: `docs/16_UNIVERSAL_PLATFORM_SPEC.md`

## In progress
| Task | Branch | Folder | Based on |
|---|---|---|---|
| T68 own-area publishing, assigned organiser (database) | `feat/T68-own-area-publish` | `M:/ry/puma/.worktrees/T68` | PR 114 |
| T58 part 1: dark mode, profile switch | `feat/T58-dark-mode` | `.claude/worktrees/edge-app-final-build-912030` | `main` |
| Docs and logs | `docs/T56-final-changes` | `M:/ry/puma/.worktrees/docs` | `docs/T56-new-design-plan` |

## Waiting on the owner
- Yes to T57, in this order: merge 113, `db-deploy` production from `main` (4 migrations), merge 114, `db-deploy` again (1 migration), merge 111. `db-deploy` makes a backup first. All three were green on 31 Dec.

## Facts to know
- Live database lacks `20270104` to `20270107`. Staging has all 24 migrations of `main`, no users or events.
- Next free ADR number: 026. Next free migration day after T68: `20270110`.
- Docker Desktop did not start on 31 Dec: its error window was answered with "Reset to factory defaults" and it quit. Database tests run in GitHub CI (job `db`) through draft pull requests.
- Free memory on the computer is about 1 GB. Run one heavy command at a time.
- The demo has no form for speakers, agenda, FAQ, contact or images.
- Staff menu needs `useMyRoles` from PR 111. A menu pull request must be based on PR 111.

## Design rules
- Source: `af66fd0` (`demo/web-redesign`). Never merge it. Do not change what `src/lib/design/badge.ts` draws for an old title: certificates show it.
- Demo only, never copy: `src/lib/demo.ts`, `src/lib/demo-office.ts`, `src/components/sample-*.ts`, `src/app/views.tsx`, `src/app/phone.tsx`, the constant `isDark`.

## Next
Review T68 (Opus), click through T58 part 1, then T58 part 2 (staff left menu), T62 (database), T59.
