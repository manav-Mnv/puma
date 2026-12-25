# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-25 · **By:** Claude (Manager) · **Phase:** build plan to the first club event

## Start here
- Board and dates: `logs/TASKS.md`. Decisions: `logs/DECISIONS.md`, ADR-012 (user levels) and ADR-013 (sign-up). Neither is built yet.
- Next: Party A does T22, Party B does T23.
- Scope for now: technical and science events only.
- Institute list: `docs/15_INSTITUTES.json`, 39 institutes, from the official 2023 list and the university website. Not in the app yet (T25). PIAR is the short name of two institutes, so never use it as a key. Ask the university for the current list.
- The woven look in `feat/T20-edge-design` was rejected. Do not merge that branch. Its QR fix (links open the app) is still wanted. The new look is "Pile"; colours are not final.
- Open pull requests: #21 (short ticket code), #23 (Expo Observe), #25 (database hardening). #21 and #25 need **db-deploy** after merging.

## State (main)
- **Students:** sign up (Parul email → Verified; enrollment no. or temp ID → Unverified), 3-step profile, Explore/register, Tickets (offline QR + code), self check-in from the projector QR (survives sign-in), certificates (PDF + public verify), Clubs, Inbox (+ 2h reminders), Get verified (Parul email link → temp ID becomes enrollment no.).
- **Staff:** "Faculty / Staff" onboarding (MIS ID + designation). Manage portal: create/edit/cancel events, scanner, projector QR, mark complete, CSV attendance, approval queue (AD/Admin), roles. Super Admin console.
- **Web** (PWA) auto-deploys from main: https://edge-parul.manavbarad978.workers.dev. **APK**: Actions → mobile-build (latest: expo.dev build 00728134…).
- **CI on every PR:** app (tsc, lint, Jest 36), db (pgTAP 001–009), e2e (Playwright golden path).

## Party A must do
1. Decide on #21, #23 and #25. Run **db-deploy** after #21 or #25.
2. Pick the final colours and dark look by 28 December.
3. Choose the first club and its approver by 10 January.

## Not checked yet
Real phones, push delivery on a real phone, iPhone, backup restore.
