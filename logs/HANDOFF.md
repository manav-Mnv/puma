# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
1. `docs/20_FINAL_APP_PLAN.md` (build order, checks for every pull request) and ADR-025 in `logs/DECISIONS.md`.
2. The T59a to T59d rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58 (dark mode and staff left menu), T62 (database) and the plan: PRs 111, 113, 114, 116 to 120.
- The live database has every migration up to `20270110` (backup in run 52983287923, kept 30 days).
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Next: T59, in four pull requests
Every hook these screens need is already in `src/lib/api/`. Copy the look from `git show af66fd0:src/components/office/<file>.tsx`, never its data. The menu frame is `src/components/office-menu.tsx`; page parts are in the demo's `ui.tsx`.
- **T59a** Events list (`events.tsx`) and new event (`create.tsx`): `useCreateEventDraft`, `useSetEventDays`, `useSetEventQuestions`, `useSubmitEvent`. Add "required or optional" to each question. Say on screen when it goes live at once (own area) and when it waits for approval. Stop using `useCreateEvent`.
- **T59b** Event page and registered people (`event.tsx`, `event-people.tsx`): `useEventRegistrations`, `useExportEventRegistrations`, `useEventDayCounts`.
- **T59c** Event team (`event-team.tsx`): name the organiser, helpers, helper limit: `useEventTeam`, `useSetEventRole`, `useSetEventHelperLimit`, `useRemoveEventHelper`.
- **T59d** Door and certificates (`event-certificates.tsx`): `useSetCertificateRule`, `useCertificateList`, `useSetCertificateDecision`. Then a migration: remove the old `create_event` (it lets faculty and admins publish anywhere, ADR-023) and log `questions_changed` for own-area events.

## Also fix in T59
- `src/lib/api/portal.ts:68,73` and `src/app/ad.tsx:121`: an institute admin does not see events of institute-wide clubs.
- Missing texts: `not_event_owner`, `person_not_verified`, `event_published_own_area`. Raw words in the change log: T60.

## Facts to know
- Next free ADR: 026. Next free migration day: `20270111`.
- Do not create a department without an institute (Tinkering Hub) in the live app before its screens are built (after T60). The team screen still says 5 people; the database allows 8.
- No Docker and little free memory on this computer. Database tests, browser tests and page pictures (artifact `looks`) run in GitHub CI through draft PRs.
- Not checked: signed-in pages on the live website, the waiting count and the "Institute admin" title in a real browser.
- Never merge `demo/web-redesign`. Never copy `demo.ts`, `demo-office.ts`, `sample-*.ts`, `views.tsx`, `phone.tsx`, `isDark`. Do not change what `badge.ts` draws.
- Ask the owner before any merge to `main`, live database change or deploy.
