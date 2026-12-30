# Opus review of the app pull requests (30 Dec)

Rule: merging to `main` auto-deploys the live website, and the live database does not have migrations 0104 to 0107 yet. No app pull request is merged until the owner decides.

Suggested order: 111, then 102, 103, 104, 107, 108 (retarget 108 to main after 111).

## #111 HOLD
- `private-query.ts:32`: one failed refetch clears data (QR goes blank). Clear only on auth errors.
- `e2e/platform.spec.ts:45`: journey skipped in the last CI run. Update from main, rerun, confirm it ran.
- `portal.ts:38` + `manage/add-club.tsx`: institute admin sends no department, `add_club` fails.
- Minor: missing error strings (`answers_required`, `event_started`, `day_has_checkins`, others); `portal.ts:30` shows one department only; scope RPC failure reads as "no department"; `platform.types.ts` `review_event` and `my_pending_questions` types wrong.

## #102 HOLD (merge after 111)
- `sample-t51-data.ts:520`: typecheck fails with 111; add `institute_id, helper_limit, cert_min_days, guests_allowed, late_registration`.
- Minor: realistic sample phone numbers become `tel:` links; filters only cover first 50 events; institute filter only in sample mode.

## #103 HOLD
- `manage-event-setup.tsx:318-342, 1207`: "Draft saved", "Submitted", "Published" but nothing is saved.
- `manage/index.tsx:173-288`: staff see fake events and a fake approve queue; fake "Create draft" is primary.
- Minor: agenda not renumbered on day removal; team lead counts toward helper cap; helper limit uses `isAdmin`; default scope "CSE"; overnight days rejected.

## #104 OK as preview
- Minor: reset clears prefilled name; Parul accounts can pick Guest (`guest_has_parul_email`). Before wiring: load institute and department IDs, add error strings, keep staff on old onboarding.

## #107 HOLD
- `student-record-section.tsx:257`: certificates hard-coded empty in Live mode.
- `:218-260`: attendance invented (1 of 1), exported.
- `:228-243`: roles from `profile.role` only; use `my_roles()`.
- Minor: empty export while loading; real IDs show "sample form" page; Back from sample form breaks without 102.

## #108 HOLD (after 111)
- `manage/review/[id].tsx:215`: approvers do not see days or questions that `review_event` returns.
- `event/[id]/registrations.tsx:252`: only 200 rows, `total` ignored.
- `:106`: answers shown by question UUID.
- `manage/add-club.tsx:64` and `admin/roles.tsx`: success messages but nothing saved.
- Minor: helper-limit label shows certificate days; sample links in `super.tsx`; day filter fixed at 1 and 2; wrong "Guest" labels and hardcoded strings; own-request check differs from server.

## All
- Sample toggles have no dev flag, so real users would see them.
- Already on main: `useRegister` calls `register_for_event`; events with required questions fail with a generic error.
