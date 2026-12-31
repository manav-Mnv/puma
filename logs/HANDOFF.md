# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-01 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-025 in `logs/DECISIONS.md`, the T59 rows in `logs/TASKS.md`.

## Live now
- `main` (`d1875e6`) has T68, T58, T62 (database), the plan and **T59a to T59d** (PR 124, 126, 127, 128; all merged and published on 2027-01-01). The live and the staging database have every migration up to `20270111`.
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Next
- **T60**, staff screens 2: approvals, clubs, people, numbers, change log, profile. Not split into steps yet; do that first. Start a new branch from `main`. This note is on branch `docs/T59-released`: take it along in the first T60 pull request.
- Not tried yet: the door camera on a real phone, and the new staff pages signed in on the live site.
- **T59e** (owner approved on 2026-12-31): "Open in Google Sheets" button. Details are in the T59e row of `logs/TASKS.md` and in `git show b91c89b:logs/HANDOFF.md`. Needs ADR-026 and a Google Cloud client ID that the owner creates.

## Facts to know
- The React Compiler runs only in the real build. Do not use `data!.x` in functions that run later. Only the browser tests catch this.
- The database answers with 1,000 rows at most. Use `allRows` in `src/lib/api/private-query.ts` for lists that can be longer.
- In `create.tsx` use the screen's own `navigation.setParams`; `router.setParams` changes whichever screen is in front.
- Stacked pull requests: after a squash merge, use `git merge -s ours origin/main` in the next branch, but only when it already contains the merged branch and `main` has exactly that branch's files.
- `Fact` in `office/ui.tsx` must stand in a row (`ui.wrap`), or it leaves an empty gap.
- Known limits: labels of removed questions cannot be read ("Removed question 1"); an export over 1,000 people is logged once per page; the edit warning can be wrong for an own-area event that was reviewed before (`event_feed` has no `decided_at`).
- Next free ADR: 026. Next free migration day: `20270112`.
- Do not create a department without an institute (Tinkering Hub) in the live app before its screens are built (after T60).
- No Docker and little free memory here: use `npx jest --maxWorkers=2`. Database tests, browser tests and pictures run in GitHub CI.
- Never merge `demo/web-redesign`. Never copy `demo.ts`, `demo-office.ts`, `sample-*.ts`, `views.tsx`, `phone.tsx`, `isDark`. Do not change what `badge.ts` draws.
- Ask the owner before any merge to `main`, live database change or deploy.
