# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-01 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-025 in `logs/DECISIONS.md`, the T59 rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58, T62 (database) and the plan. The live database has every migration up to `20270110`.
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Now: T59, stacked pull requests, merged in this order
1. **T59a**, PR 124 into `main`, folder `.worktrees/T59a`. All checks green on `ebacab2`, pictures good, review findings fixed. Another session merges PR 125 (three test files) into this branch; after that wait for green checks again, then merge only with the owner's yes.
2. **T59b**, PR 126 into the T59a branch, folder `.worktrees/T59`. Opus review done, findings fixed, T59a merged in (`4862a54`). After PR 124 is merged, point it at `main`.
3. **T59c** event team, draft PR 127 into the T59b branch.
4. **T59d** check-in, certificates, database clean-up, draft PR 128 into the T59c branch (318 app tests pass). Its SQL first runs in CI there.
The Opus review of PR 127 and 128 found nothing that blocks; its five findings are fixed in local commits on both branches. Push them when the running checks are done (a push cancels a run).
Left: green CI and pictures (artifact `looks`) for 126, 127 and 128, then ask the owner before each merge. When a lower branch changes, merge it upwards (no force push).

**Order for T59d:** migration `20270111000001` removes `create_event`. The app that is live today still calls it, so T59a must be live before this migration runs. After that the usual order works: merge, `db-deploy`, re-run `deploy`.

- **T59e** (owner approved on 2026-12-31): "Open in Google Sheets" button. Details are in the T59e row of `logs/TASKS.md` and in `git show b91c89b:logs/HANDOFF.md`. Needs ADR-026 and a Google Cloud client ID that the owner creates.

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
