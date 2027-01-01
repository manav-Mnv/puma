# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2027-01-01 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
`docs/20_FINAL_APP_PLAN.md`, ADR-025 in `logs/DECISIONS.md`, the T59 rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58, T62 (database), the plan, **T59a to T59e** (PR 124, 126, 127, 128, 129), **T60a** (PR 130), **T60b** (PR 132), **T60c** (PR 134), **T60d** (PR 136) and **T60e** (PR 138, `12e25f4`), all merged on 2027-01-01. The live and the staging database have every migration up to `20270113`. T63 (PR 135, `e8f6651`) is merged, on staging and live, and the website is published.
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Next
- **T60** (T60a to T60e, PR 130, 132, 134, 136, 138) is finished and live. Faculty and university admins are found by search only (a full list needs a new read function).
- **T62 screens** are finished and live: **T62a** (PR 140), **T62b** (PR 141) and **T62c** (PR 142, `27564c7`). No database change was needed. Tinkering Hub and its 5 clubs are not in the live app yet; only the owner creates them, or Claude with the owner’s yes.
- **T61** (student and phone screens) is split into T61a to T61f in `logs/TASKS.md`. **T61a** is merged and live (PR 143, `8cc0cdc`). **T61b** (first sign-up) is merged and live (PR 144, `9605096`). **T61c** (several days) is merged and live (PR 145, `9b02a5c`). **T61d** (filters and day count on the events list) is merged and live (PR 146, `9991fb7`). **T61e** (badges by month, points) is merged and live (PR 147, `132eac3`). **T61f** (Clubs tab and club page) is on `feat/T61f-clubs`. Next: the T63 screens in a new session.
- **T63** (database for speakers, agenda, FAQ, contact, "who is running this") is merged and live. No screens yet: `docs/19_API_CONTRACT.md` section T63 has the functions. When they are built, the change log needs words for `speakers`, `agenda`, `faqs`, `contact`, and the contact form needs a tick box "This person agreed to share this number" (the database records no consent for the typed contact).
- Follow-up with no task yet: `decide_request` has no version check, so an event edited while it is being read can be approved unread (needs a migration).
- Not tried yet: the door camera on a real phone, and the new staff pages signed in on the live site.
- **T59e** ("Open in Google Sheets", PR 129) is merged and live; the owner made a sheet with it. PR 131 (column order and table design, `d1a0222`) is merged and live too; the owner checked a new sheet and it looks good. Nothing left for T59e.

## Facts to know
- Sign-up requires a department once an institute has any. Add an institute’s full department list at once: with only one added, every student of that institute has to pick it.
- The React Compiler runs only in the real build. Do not use `data!.x` in functions that run later. Only the browser tests catch this.
- The database answers with 1,000 rows at most. Use `allRows` in `src/lib/api/private-query.ts` for lists that can be longer.
- In `create.tsx` use the screen's own `navigation.setParams`; `router.setParams` changes whichever screen is in front.
- Stacked pull requests: after a squash merge, use `git merge -s ours origin/main` in the next branch, but only when it already contains the merged branch and `main` has exactly that branch's files.
- `Fact` in `office/ui.tsx` must stand in a row (`ui.wrap`), or it leaves an empty gap.
- The change log search loads the whole log in the browser (100 a call). If the log grows large, move the search into `read_change_log` (needs a migration).
- Known limits: labels of removed questions cannot be read ("Removed question 1"); an export over 1,000 people is logged once per page; the edit warning can be wrong for an own-area event that was reviewed before (`event_feed` has no `decided_at`).
- Next free ADR: 027. Next free migration day: `20270114`, database test `030` (T60e takes `20270113` and `029`).
- Tinkering Hub is a department without an institute. Its staff screens are live (T62); it is still created only by the owner or with the owner’s yes.
- No Docker and little free memory here: use `npx jest --maxWorkers=2`. Database tests, browser tests and pictures run in GitHub CI.
- Never merge `demo/web-redesign`. Never copy `demo.ts`, `demo-office.ts`, `sample-*.ts`, `views.tsx`, `phone.tsx`, `isDark`. Do not change what `badge.ts` draws.
- The owner said yes to merging and publishing the T61 steps without asking, once all four checks are green, the Opus review is fixed and the pictures are looked at. Live database changes still need a yes.
