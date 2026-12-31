# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-31 · **By:** Claude Code (Manager) · **Phase:** Final app with the new design (ADR-024, ADR-025)

## Read first
1. `docs/20_FINAL_APP_PLAN.md` (build order, checks for every pull request) and ADR-025 in `logs/DECISIONS.md`.
2. The T59a to T59d rows in `logs/TASKS.md`.

## Live now
- `main` has T68, T58 (dark mode and staff left menu), T62 (database) and the plan: PRs 111, 113, 114, 116 to 120.
- The live database has every migration up to `20270110` (backup in run 52983287923, kept 30 days).
- A merge to `main` publishes the website. It stops when the live database is behind: run `db-deploy` (production, dry run first), then re-run `deploy`.

## Now: T59, in four pull requests
Every hook these screens need is already in `src/lib/api/`. Copy the look from `git show af66fd0:src/components/office/<file>.tsx`, never its data. Shared page parts are now in `src/components/office/ui.tsx`.
- **T59a: in review, draft PR 124**, branch `feat/T59a-events-new-event`. Left: read the CI result, look at the new pictures (`looks/steps-*`), one Opus review, then ask the owner before the merge.
- **T59b: next**, branch `feat/T59b-event-people` on top of T59a. Event page and registered people (`event.tsx`, `event-people.tsx`): `useEventRegistrations`, `useExportEventRegistrations`, `useEventDayCounts`. Use `src/lib/csv.ts`, not the demo's download code.
- **T59c** Event team (`event-team.tsx`): `useEventTeam`, `useSetEventRole`, `useSetEventHelperLimit`, `useRemoveEventHelper`.
- **T59d** Door and certificates (`event-door.tsx`, `event-certificates.tsx`): `useSetCertificateRule`, `useCertificateList`, `useSetCertificateDecision`. Then a migration: remove the old `create_event` (it lets faculty and admins publish anywhere, ADR-023) and log `questions_changed` for own-area events. No screen calls `create_event` after T59a.

## Facts from T59a
- Save order in `src/components/event-wizard.tsx`: create, days, texts, questions, submit. Days go before the texts, because changing an event's times bends its days.
- Students answer questions in `src/components/register-questions.tsx` (moved here from T61). Staff can make short-text questions only.
- No tests yet for: copying an old event, switching the host, the filter in `useStaffEvents`, the institute fix in `ad.tsx`.

## Facts to know
- Next free ADR: 026. Next free migration day: `20270111`.
- Do not create a department without an institute (Tinkering Hub) in the live app before its screens are built (after T60). The team screen still says 5 people; the database allows 8.
- No Docker and little free memory on this computer. Database tests, browser tests and page pictures (artifact `looks`) run in GitHub CI through draft PRs.
- Not checked: signed-in pages on the live website, the waiting count and the "Institute admin" title in a real browser.
- Never merge `demo/web-redesign`. Never copy `demo.ts`, `demo-office.ts`, `sample-*.ts`, `views.tsx`, `phone.tsx`, `isDark`. Do not change what `badge.ts` draws.
- Ask the owner before any merge to `main`, live database change or deploy.
