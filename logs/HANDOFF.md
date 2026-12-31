# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-01 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-025 in `logs/DECISIONS.md`, the T59 rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58, T62 (database), the plan, **T59a** (PR 124, `6a8b5cd`), **T59b** (PR 126, `db2a7d7`) and **T59c** (PR 127, `cead35b`), merged on 2027-01-01. The live database has every migration up to `20270110`.
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Now: T59, stacked pull requests, merged in this order
1. **T59a**, **T59b**, **T59c**: done.
2. **T59d** check-in, certificates, database clean-up: PR 128 into `main`, folder `.claude/worktrees/t59-event-people-work-27c24b`. Opus review found nothing that blocks; its findings and two small picture flaws are fixed. All four checks passed on the same code (run 53025154698); they run once more because `main` was merged in.
Left: rehearse the migration on staging (`db-deploy`, staging, from the branch), then with the owner's yes: merge, `db-deploy` (production, dry run first), re-run `deploy`, check the live site.

**After each squash merge:** merge `main` into the next branch with `git merge -s ours origin/main`, but only when that branch already contains the merged branch and `main` has exactly its files. Then merge upwards.
**Order for T59d:** migration `20270111000001` removes `create_event`. T59a is live, so the usual order works: merge, `db-deploy`, re-run `deploy`. People with an old tab open must reload to create an event.

- **T59e** (owner approved on 2026-12-31): "Open in Google Sheets" button. Details are in the T59e row of `logs/TASKS.md` and in `git show b91c89b:logs/HANDOFF.md`. ADR-026 done; PR 129 merged and live, and the owner made a sheet with it. Follow-up on `feat/T59e-sheet-table` (draft PR): column order and table design. Left: the owner's yes to merge it.

## Facts to know
- The React Compiler runs only in the real build. Do not use `data!.x` in functions that run later. Only the browser tests catch this.
- The database answers with 1,000 rows at most. Use `allRows` in `src/lib/api/private-query.ts` for lists that can be longer.
- In `create.tsx` use the screen's own `navigation.setParams`; `router.setParams` changes whichever screen is in front.
- Known limits: labels of removed questions cannot be read ("Removed question 1"); an export over 1,000 people is logged once per page; the edit warning can be wrong for an own-area event that was reviewed before (`event_feed` has no `decided_at`).
- Next free ADR: 026. Next free migration day: `20270112`.
- Do not create a department without an institute (Tinkering Hub) in the live app before its screens are built (after T60).
- No Docker and little free memory here: use `npx jest --maxWorkers=2`. Database tests, browser tests and pictures run in GitHub CI.
- Never merge `demo/web-redesign`. Never copy `demo.ts`, `demo-office.ts`, `sample-*.ts`, `views.tsx`, `phone.tsx`, `isDark`. Do not change what `badge.ts` draws.
- Ask the owner before any merge to `main`, live database change or deploy.
