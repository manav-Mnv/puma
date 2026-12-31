# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
1. `docs/20_FINAL_APP_PLAN.md`: build order T56 to T68, approved by the owner on 31 Dec with the changes in ADR-025.
2. `logs/TASKS.md` (last table), ADR-024 and ADR-025 in `logs/DECISIONS.md`
3. Rules for events and roles: `docs/16_UNIVERSAL_PLATFORM_SPEC.md`

## Live now
- `main` = `c455411` or later. PRs 113 and 114 are merged. The live database has every migration up to `20270108`, each update with a backup (runs 52962047847 and 52962622809, kept 30 days).
- The website deploy stops when the live database is behind `main`: run `db-deploy` (production), then re-run `deploy`.

## Open pull requests
| PR | What | State on 31 Dec |
|---|---|---|
| 111 | T52 data hooks | Owner approved the merge. Duplicate text key fixed in `bff641a`. Merge when its checks are green. |
| 117 | T68 own-area publishing, organiser rules | Opus review: no blockers. A removed admin's live event now goes back for approval when edited (`ef3b5ee`, 729 database tests pass). Needs the owner's yes, then `db-deploy`. |
| 118 | T58 part 1, dark mode | Draft. Local: typecheck clean, 157 of 157 tests. Pictures per role come from CI (artifact `looks`). Needs the owner's yes. |
| 116 | Plan, ADRs, logs | Documents only. |

## Facts to know
- Next free ADR: 026. Next free migration day: `20270110`.
- No Docker on this computer and about 0.5 GB of free memory. Database tests and page pictures run in GitHub CI through draft PRs. Test timeouts of 5000 ms here come from low memory: run that file alone.
- An agent can only write in its own worktree under `.claude/worktrees/` (Agent option `isolation: worktree`).
- Staff menu needs `useMyRoles` from PR 111.
- The demo has no form for speakers, agenda, FAQ, contact or images.

## To fix in T59
- `create.tsx` still calls the old `create_event`, which lets faculty and admins publish in any department without approval. Use draft and submit, then close the old function in a migration.
- An institute admin does not see events of institute-wide clubs (`src/lib/api/portal.ts:68,73`, `src/app/ad.tsx:121`). Smaller: `portal.ts:27`, `admin.ts:134`, `tickets.ts:70` (error handling).
- Missing texts: `event_published_own_area`, `not_event_owner`, `person_not_verified`.

## Design rules
- Source: `af66fd0` (`demo/web-redesign`). Never merge it. Do not change what `src/lib/design/badge.ts` draws for an old title: certificates show it.
- Demo only, never copy: `src/lib/demo.ts`, `src/lib/demo-office.ts`, `src/components/sample-*.ts`, `src/app/views.tsx`, `src/app/phone.tsx`, the constant `isDark`.

## Next
Merge 111, finish 117 and 118, then T58 part 2 (staff left menu), T62 (database), T59.
