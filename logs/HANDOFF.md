# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-01 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-025 in `logs/DECISIONS.md`, the T59 rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58, T62 (database), the plan and **T59a** (PR 124, merged and published on 2027-01-01, commit `6a8b5cd`). The live database has every migration up to `20270110`.
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Now: T59, stacked pull requests, merged in this order
1. **T59a**: done and live.
2. **T59b**, PR 126 into `main`, folder `.worktrees/T59`. Opus review done, findings fixed, `main` merged in.
3. **T59c** event team, draft PR 127 into the T59b branch.
4. **T59d** check-in, certificates, database clean-up, draft PR 128 into the T59c branch (318 app tests pass). Its SQL first runs in CI there.
The Opus review of PR 127 and 128 found nothing that blocks; its five findings are fixed and pushed. All 337 app tests pass on the T59d branch.
Pictures of 126, 127 and 128 are good; two small flaws found there (an empty gap, "1 of 1 days") are fixed on T59d. Left: green CI after the last push, then ask the owner before each merge. When a lower branch changes, merge it upwards (no force push).

**After each squash merge:** merge `main` into the next branch with `git merge -s ours origin/main`, but only when that branch already contains the merged branch and `main` has exactly its files. Then merge upwards.
**Order for T59d:** migration `20270111000001` removes `create_event`. T59a is live, so the usual order works: merge, `db-deploy`, re-run `deploy`. People with an old tab open must reload to create an event.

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
