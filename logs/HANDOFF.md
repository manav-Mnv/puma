# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-02 · **By:** Antigravity (taking over from Claude Code) · **Phase:** T64 database PR (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-024 to ADR-026 in `logs/DECISIONS.md`, `docs/19_API_CONTRACT.md` (T64 section).

## Live now
- `main` (`67d75d7`): T58–T62 (incl. T62a–c), T63 (DB PR #135, T63a PR #149, T63b PR #150, T63c PR #151 `e5ab7bc`, docs PR #152 `67d75d7`), T60a–e, T61a–f.
- Live and staging databases have every migration up to `20270113` (`20270113000001_department_numbers.sql`).
- Live website: `https://edge.atparul.workers.dev` (deploy run `53174609792`, HTTP 200).
- A merge to `main` publishes the website. It stops if the live database is behind: run `db-deploy` (staging dry run -> staging -> production dry run -> production; set `dry_run` explicitly since it defaults to `false`), then re-run `deploy`.

## Open right now
- Branch `feat/T64-event-messages-db` in worktree `M:\ry\puma\.worktrees\T64-db`: T64 PR 1 (database only). Migration `20270114000001_event_messages.sql`, test `030_event_messages.test.sql` (71 assertions), API types, and `docs/19_API_CONTRACT.md`.
- Next free ADR: `027`. Next free migration day after T64: `20270115`, database test `031`.

## Exact next step
1. Check all 4 CI checks on the T64 DB PR (especially `db` pgTAP running `030_event_messages.test.sql`).
2. Do a fresh-chat strongest-model security review of the diff before asking the owner to merge.
3. Ask the owner before merging, and before running `db-deploy` on staging and production (dry run first!).
4. After T64 DB is merged and deployed to staging and production, start T64 PR 2 (screens: `OfficeEventPage` Messages section, phone `/event/[id]/messages`, `organizer_message` icon in `inbox.tsx`, `event_message_sent` label in `strings.log.actions`, privacy text update if desired, unit tests, browser test + light/dark pictures).
5. Then T65 (images / Storage — remember to update Privacy Policy for photos), T66 (real checks: share, waiting list, QR check-in with two browsers + real phone), T67 (full trial on staging + 10-student steps). No new features after 2027-01-17.

## Facts to know / open gaps carried from Claude
- Main checkout `M:\ry\puma` is on old branch `feat/T42-edge-promo` with uncommitted files — do not touch it or other worktrees, never use `git stash`.
- Tinkering Hub and its 5 clubs are NOT created in the live app yet (owner approval required).
- Sign-up requires a department once an institute has any — add an institute's full department list at once.
- React Compiler runs only in the real build: never use `data!.x` in functions that run later.
- DB returns at most 1,000 rows: use `allRows` in `src/lib/api/private-query.ts`.
- Known gaps: T63 list saves have no version check (same-second overwrite); `decide_request` has no version check; `change_log` search loads whole log in browser (100/call); removed question labels show "Removed question 1"; export >1,000 rows logs once per page; edit warning can be wrong on own-area events (`event_feed` has no `decided_at`); `src/app/privacy.tsx` does not yet mention photos (add in T65) or team consent / contact / organiser messages.
- Local machine has no Docker and low memory: use `npx jest --maxWorkers=2`. DB, browser tests, and `looks` pictures run in GitHub CI.
- Never merge `demo/web-redesign` or copy its sample data files. Never change what `badge.ts` draws.

## Not tested
- `030_event_messages.test.sql` has not been executed locally (no Docker/Postgres here; CI runs it).
- Real phone checks (door camera, push delivery, campus Wi-Fi) and signed-in checks on the live staff pages have not been done yet.
