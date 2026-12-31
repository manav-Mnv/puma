# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
1. `docs/20_FINAL_APP_PLAN.md`: build order T56 to T68, approved by the owner on 31 Dec with the changes in ADR-025.
2. `logs/TASKS.md` (last table), ADR-024 and ADR-025 in `logs/DECISIONS.md`
3. Rules for events and roles: `docs/16_UNIVERSAL_PLATFORM_SPEC.md`

## Live now
- `main` = `3d1dac3` or later. PRs 111, 113, 114, 117 (own-area publishing) and 118 (dark mode) are merged and the website is deployed. The live database has every migration up to `20270109`, each update with a backup (last run 52978192577, kept 30 days).
- The website deploy stops when the live database is behind `main`: run `db-deploy` (production), then re-run `deploy`.

## Open pull requests
| PR | What | State on 31 Dec |
|---|---|---|
| 116 | Plan, ADRs, logs | Documents only. |
| 120 | T58 part 2, staff left menu | Draft, `main` merged in (`286445f`). Pictures checked by the Manager. Opus review running. Then the owner's yes; no database change. |
| 119 | T62, university department, club members, team of 8 | Draft, `main` merged in (`239fe7b`). Opus review and recheck: merge. Needs green checks and the owner's yes, then `db-deploy`. |

## Facts to know
- Next free ADR: 026. Next free migration day: `20270111` (T62 uses `20270110`).
- No Docker on this computer and about 0.5 GB of free memory. Database tests and page pictures run in GitHub CI through draft PRs. Test timeouts of 5000 ms here come from low memory: run that file alone.
- An agent can only write in its own worktree under `.claude/worktrees/` (Agent option `isolation: worktree`).
- The demo has no form for speakers, agenda, FAQ, contact or images.

## To fix in T59
- `create.tsx` still calls the old `create_event`, which lets faculty and admins publish in any department without approval. Use draft and submit, then remove the old function in a migration (ADR-023 allows it).
- An institute admin does not see events of institute-wide clubs (`src/lib/api/portal.ts:68,73`, `src/app/ad.tsx:121`). Smaller: `portal.ts:27`, `admin.ts:134`, `tickets.ts:70` (error handling).
- The change log shows raw words for `admin_scope_added`, `admin_scope_removed`, `batch_changed`, `event_draft_deleted`, `helper_limit_changed`, `list_downloaded`, `questions_changed`, `self_approved`.
- `set_event_questions` writes no log row for an own-area event (`decided_at` is empty): next migration.
- Labels for T62: `club_add_limit`, `club_member_added`, `club_member_removed`; texts that still say 5 people.
- Missing texts: `event_published_own_area`, `not_event_owner`, `person_not_verified`.

## Design rules
- Source: `af66fd0` (`demo/web-redesign`). Never merge it. Do not change what `src/lib/design/badge.ts` draws for an old title: certificates show it.
- Demo only, never copy: `src/lib/demo.ts`, `src/lib/demo-office.ts`, `src/components/sample-*.ts`, `src/app/views.tsx`, `src/app/phone.tsx`, the constant `isDark`.

## Next
Finish 119 and 120, then T59.
