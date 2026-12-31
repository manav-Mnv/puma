# DECISIONS (ADRs)

| ID | Date | Decision | Status |
|---|---|---|---|
| ADR-001 | 2026-10-09 | Use one Expo codebase for iOS/Android/Web, Supabase backend, an atomic RPC for check-in (no QStash), Cloudflare Pages hosting, Supabase Storage → R2 (no AWS S3), certificates rendered on demand, domain check fails closed | Accepted (pending Party A sign-off) |
| ADR-002 | 2026-10-31 | No Figma file exists, so no UI library: plain React Native `StyleSheet` with theme tokens in `src/constants/theme.ts` and a small in-repo kit (`src/components`). Zero extra dependencies. Revisit if a design system arrives. | Accepted |
| ADR-003 | 2026-10-15 | Product name **EDGE** (corrected from "HADGE", a voice-typing error). Slugs: `edge-prod` (Supabase), `edge-parul` (Pages/Expo), app scheme `edgepu://` (`edge://` is reserved by the Microsoft Edge browser). Repo codename stays Puma. | Accepted |
| ADR-004 | 2026-10-10 | Student domain **paruluniversity.ac.in**. **Two identity paths in the MVP:** Parul email → Verified; personal email/Google + student ID (`^[0-9]{2}[A-Z]{2,5}[0-9]{3,8}$`, UG/PG/other, unique) → Unverified until a Parul email is linked. Replaces the "fail closed / domain-only" rule from ADR-001. | Accepted |
| ADR-005 | 2026-10-10 | All profile fields required before registering (ID, institute, course, year/sem, phone, gender incl. "prefer not to say", residence, personal email, consent) | Accepted |
| ADR-006 | 2026-10-10 | Platform order: website → Android/Play Store → iPhone App Store (R3, sponsor pays Apple). Framework locked: Expo, one codebase. | Accepted |
| ADR-008 | 2026-10-10 | Setup facts: Supabase CLI per project (`npx supabase`), not a global npm install. Private repo → get GitHub Pro via the Student Pack (or go public) for branch protection. The prod DB deploy is a manual `workflow_dispatch` that only Party A can run (no Environment reviewers on our plan). Play personal account → closed test 12+ testers × 14 days → public ≈ Day 20. | Accepted |
| ADR-007 | 2026-10-10 | Lane split: Party B = frontend owner + DevOps + backend services (Edge Functions, seeds, storage). Party A = core schema/RLS/auth/RPCs + agent manager. | Accepted |

---

## ADR-001: Free universal stack
**Context:** 10 days, 2 developers, ₹0/month, all three platforms. The v2 plan built web first and mobile later, relied on QStash (~1k msgs/day free) and Vercel Hobby (non-commercial), and considered AWS S3 (now a 6-month credit plan for new accounts).
**Decision:** see the table above. Details in docs/02 §2 and docs/04 §1.
**Consequences:** one UI codebase, fewer vendors, no message caps. iPhone native distribution needs the Apple $99/yr; until then iPhone users get the PWA. Revisit the check-in design only if the k6 test fails.

<!-- Template
## ADR-00X: Title
**Context:** … **Decision:** … **Consequences:** … **Status:** Proposed | Accepted | Superseded
-->

## ADR-009 (2026-10-31): Party A answers + rollout focus
- Faculty, AD and admins use the same domain, `paruluniversity.ac.in` (D8 resolved).
- Student ID program codes: unknown beyond UG/PG, so keep the flexible pattern `^[0-9]{2}[A-Z]{2,5}[0-9]{3,8}$` (D2c).
- Institute/course list: Party A is collecting it. The placeholder list stays until then (D3).
- Party B = GitHub `hemantooo` (invited, write access).
- Store accounts (Play Console, Apple) are **deferred**. Testing now goes through: website (Cloudflare Workers), Android **APK** built by EAS (`mobile-build` workflow), iPhone through **Expo Go** on a real device. An iOS *simulator* needs macOS, which the team doesn't have.
- Website hosting is a Cloudflare **Worker with static assets** (`wrangler.jsonc`), not Pages. Same free tier, URL `edge-parul.manavbarad978.workers.dev`.

## ADR-010 (2026-12-24): EDGE's own visual identity
- **Context:** the first screens were plain and could have been any app. The brief: simple like Luma, but not a copy, with "our own edge".
- **Decision:** every event, person and certificate gets a woven pattern generated from its ID, in the spirit of Patan patola. One typeface (Anek Latin). Everything around the cloth stays quiet. Replaces the look from ADR-002, keeps its rule: plain `StyleSheet`, tokens in `src/constants/theme.ts`, no UI library.
- **Consequences:** no cover images to upload, store or moderate. The pattern must never change for an existing ID, because printed certificates carry it: `src/lib/design/weave.ts` is frozen by tests.
- **Status:** Accepted

## ADR-011 (2026-12-24): QR links open the app
- **Context:** the projector QR is a web link, so phones opened the website.
- **Decision:** keep one `https` link for everyone, and let Android hand it to the app (App Links: `public/.well-known/assetlinks.json` + `intentFilters`). Add an in-app scanner and an "Open in the EDGE app" button as fallbacks. A custom `edgepu://` QR was rejected: it does nothing on a phone without the app.
- **Consequences:** if the Android signing key or the website address changes, `assetlinks.json` and `app.json` must change with it. Google Play re-signs apps, so its fingerprint must be added before the Play release. iPhone needs a paid Apple account.

> ADR-010 was replaced by ADR-015. ADR-011 is part of the T26 pull request.

## ADR-012 (2026-12-25): simpler user levels
- **Context:** six roles and three staff screens confused people. Clubs had one lead and no way to hand over.
- **Decision:** Student, Host (faculty, or a club team of 2 to 5), Approver (AD or HOD, own department only), Admin (2 to 3 people). Super Admin is one account, held by Party A, for emergencies and for reading every log. Helper is a scan permission for one event, not a level. Every approval, role change and event edit is logged, the Super Admin's included.
- **Consequences:** needs a migration, new policies and tests (T24, T29).
- **Built in T24 (2026-12-26):** `20261227000001_user_levels.sql`. The database role `club_lead` stays, but it follows the club team and nobody assigns it. A club needs 2 people on its team before it can host. Club events always wait for approval, even when a faculty member sends them. Nobody approves their own request, except the Super Admin in an emergency, and that is logged. Admins see every request. At most 3 Admins. Helpers are T29.
- **Status:** Accepted

## ADR-013 (2026-12-25): shorter sign-up
- **Context:** students filled in every field before they could look around. Replaces the "all fields required at sign-up" part of the v3.1 decision (SRS AUTH-8).
- **Decision:** at sign-up ask name, student ID, institute and consent. At the first event registration ask course, year and semester, phone, and hosteller or day scholar. Gender is no longer collected.
- **Consequences:** needs a migration and changes to onboarding and registration (T25). Stored gender values are deleted in that migration. Not built yet.
- **Status:** Accepted

## ADR-014 (2026-12-24): Push alerts are sent in batches by the database
- **Context:** cancelling a 1,000-person event sent 1,000 separate requests to Expo, one per student.
- **Decision:** notifications are written in one statement, and the trigger sends one request per 100 phones, the most Expo accepts in one request. Notifications older than 90 days are deleted every night.
- **Consequences:** the same event now needs 10 requests. Still no queue and no paid service. Students lose inbox messages older than 90 days; tickets and certificates are not affected.
- **Status:** Accepted

## ADR-015 (2026-12-26): the Pile look, and only one theme
**Status:** Accepted by Party A. Replaces ADR-010. ADR-011 (QR links open the app) stays.
**Decision:** every event has a badge. You win it by checking in. Your badges fall into a pile on your own page.
- The badge is drawn by code from the event title (`src/lib/design/badge.ts`). No image upload, no storage, no cost. The same badge is on the certificate and on its verify page, so old titles must keep their badge. A test checks this.
- Yellow page, black buttons, white fields, Rubik font. All colours are in `src/constants/theme.ts`.
- One light theme. Dark mode is removed: every screen had to be designed and tested twice.
- Also left out: badge maker, party mode, event categories, tilting pass, woven pattern.
- The pile stops when it is still, so it does not use battery. It does not move when the phone asks for less motion.

## ADR-016 (2026-12-26): staff add clubs, students do not request them
- **Status:** Accepted by Party A. Replaces the club request form (SRS section 6.1, PRD S10 and section 8).
- **Decision:** a student who wants a club meets the approver (AD/HOD) in person. The approver or an Admin then adds the club in EDGE and names the first person on its team. The club is live at once.
- An approver adds clubs to their own department only. An Admin chooses the department.
- The database refuses requests from students too: `request_club` is gone, `add_club` replaces it. The change log says who added a club.
- Requests sent before this change can still be decided in the approval queue. Club events still wait for approval.
- Every club has its own page: next events, past events with the number of people who came, and Join. Names of the team are not shown until they can agree to it.

## ADR-017 (2026-12-26): the website address is edge.atparul.workers.dev
- **Status:** Accepted by Party A. Changes the address in the Cloudflare hosting decision; the hosting itself stays the same and free.
- **Decision:** the account part `manavbarad978` becomes `atparul` and the Worker `edge-parul` becomes `edge`. No domain is bought.
- **Consequences:** the old address stops working when the account part changes, because a Cloudflare account has only one. QR codes and links made before that stop working on the web, everyone signs in once more, and the Android app needs a new build.
- **Order:** add the new address to Supabase Auth, change the account part in Cloudflare, merge at once, check sign-in, then run mobile-build.

## ADR-018 (2026-12-30): one campus event platform
- **Status:** Accepted by the project owner. Spec: `docs/16_UNIVERSAL_PLATFORM_SPEC.md`.
- **Context:** the director and the mentor asked for a full registration platform, with registration open for any event by 24 January 2027.
- **Decision:** redesign web and app as one platform for every Parul event. Roles become Super admin, Admin (institute or department), Club admin, Event admin, Coordinator, Volunteer, Student. Events can run over several days with one scan per day and one certificate. Adds custom questions, team page, feedback, reports, student record and leaderboards. Guests may register where the organiser allows. No payments.
- **Replaces:** the "technical and science events only" scope, the role names in ADR-012 (its approval and logging rules stay), and one check-in per event.
- **Consequences:** new migrations, policies, tests and screens. Free tools stay.

## ADR-019 (2026-12-30): full sign-up, web and app split, old APK
- **Status:** Accepted by the project owner.
- **Decision:** all student details are collected at first sign-up (replaces ADR-013); event registration asks only event questions. Organiser and admin work is on the web; student actions and scanning are in the app and web. The old APK stays in use until the new one is ready, then is withdrawn. The projector QR stays and records the day.

## ADR-020 (2026-12-30): name, gender, pilot
- **Status:** Accepted by the project owner.
- **Decision:** the platform is called EDGE. Gender is collected again at first sign-up, with "prefer not to say" (reverses that part of ADR-013). The pilot starts with the Thinking Hub clubs.
- **Consequences:** new column (T49); the privacy page must list gender.

## ADR-021 (2026-12-30): old and new roles side by side
- **Status:** Accepted by the project owner on 2026-12-31. The old app part is replaced by ADR-023.
- **Decision:** `attendance` keeps one row per registration and days live in `attendance_days`. Admin scope lives in `admin_scopes`; `profiles.role` and `department_id` stay a mirror for the old APK. Old functions are removed when the old APK is withdrawn.
- **Defaults taken until the owner answers:** existing university-wide Admins keep their powers but cannot approve university-level events; old `create_event` still publishes directly for staff; the old app is refused on events with required questions; an institute admin may approve departments inside it; an issued certificate is never withdrawn; a certificate needs at least one check-in; organisers do not see gender; volunteers see no student ID.

Added after the T47 security review: a coordinator sees the registration list until 7 days after the event ends. Anyone who was an event admin of an event, or left its club team after it was created, cannot approve it. Known limits: an organiser can name a reviewer as event admin, which removes that reviewer (the next level is alerted and the Super Admin can always approve); the old `set_role` cannot narrow an institute admin to a department (use `revoke_admin`).

Added after the T49 security review: people who cancelled are left out of the organiser's registration list. `set_role` and `admin_update_student_id` return no gender.

Added after the second review (migration 20270107000001):

- Approvers can read the questions and days of events they may approve.
- A question change after approval keeps the event published, is logged, and the approver is notified.
- Only events approved through review earn points; events live before the migration still count.
- A started event can be edited when its start time does not change.
- Someone who scanned an event day cannot delete their account.
- An old point award only takes a department of its own institute.
- A required answer can be changed but not cleared.
- Changing an answered question archives the old version with its answers and asks again; completed and cancelled events are closed to question changes.
- Faculty who were already admins go back to faculty when admin rights are removed.

After the second reviews: an old Admin cannot change the role of an institute Admin; nobody reviews a draft; an approver may edit the days of a started approved event; days cannot be moved into the past; `complete_signup` refuses staff (`already_staff`).

## ADR-022 (2026-12-31): an unverified account counts as a guest
- **Decision (owner):** until a Parul email is linked, a non-staff account can register only for events that allow guests and earns no points (`20270108000001`). Amends ADR-004 Path B.
- **Why:** typing any unused student ID opened student-only events.
- **Effect:** existing ID-only students are included.

## ADR-023 (2026-12-31): the old app is dropped
- **Status:** Accepted by the project owner.
- **Decision:** the old Android app does not need to keep working. The app may be rebuilt. New work carries no compatibility for it.
- **Consequences:** the old functions, `profiles.role` and `department_id` mirrors, and direct publishing through `create_event` can be removed in a later migration, after no screen calls them. The other ADR-021 defaults stand.

## ADR-024 (2026-12-31): the new design replaces the old one
- **Status:** Accepted by the project owner. Numbers 022 and 023 came with PR 114.
- **Decision:** the design on the local branch `demo/web-redesign`, commit `11e9d92`, is the design of the real app.
  - Staff on the web get a left menu. The items depend on the person's role.
  - Students, and everyone on a phone, keep the yellow pile design of ADR-015. The badges and the one light theme of ADR-015 stay.
- **Replaces:** the staff screens on `main` at `872ec99`, and the sample screens of PRs 102, 103, 104, 107 and 108.
- **How it is built:** the design is copied across in small pull requests and connected to real data. The demo branch is never merged. Demo switches, sample data and fake "saved" messages do not come across.
- **Old version:** kept on the branch `archive/yellow-v1` (`872ec99`, the commit that was live on 2026-12-31). That branch is never changed.
- **Tinkering Hub:** its own department directly under the university, not under an institute. A department may therefore have no institute. Clubs under it: Swift Coding Club, AWS Club, Reddit Club, AR/VR Lab Club, Microsoft Club, each run by 2 to 8 people.
- **Users:** Parul students only for now. Someone without a Parul email stays Unverified. No separate guest screens are built.
- **Images:** events, speakers and people may have a photo, in free Supabase Storage. This changes "no image upload, no storage" in ADR-015. The drawn badge stays on certificates.

## ADR-025 (2026-12-31): final changes to the plan
- **Status:** Accepted by the project owner, together with `docs/20_FINAL_APP_PLAN.md`.
- **One organiser role on screen:** `club_admin` and `event_admin` are both shown as "Organiser". The database keeps both roles.
- **Club events:** the club team organises them without being assigned. Approval stays as it was.
- **Events in an admin's own area:** when a department or institute admin submits an event they created for a department or institute they are admin of, it is published at once and logged as `event_published_own_area`. No approval.
  - `decided_by` and `decided_at` stay empty, so later edits by the admin or the organiser stay live.
  - This holds only for the person who created the event, only while they are admin of that area, and never for a club event. An event with no department or institute still goes to the Super Admin.
  - University-wide Admins are not included: the owner named department and institute admins only.
- **Points:** these events earn points like approved ones, because the publisher is the approver of that area. Default taken by the Manager; the owner can change it.
- **Assigned organiser:** the admin who created the event names a faculty member or a student as organiser (`event_admin`). For that event only, the organiser can edit it, add questions, set the certificate rule, cancel it, and add or remove coordinators and volunteers.
  - An organiser cannot name, change or remove another organiser. That is for the creator, the club's team, and university-wide Admins. This narrows `set_event_role` and `remove_event_helper`.
  - The person must be staff or have a linked Parul email, because anyone can type an unused student ID (ADR-022).
- **Users:** all users are Parul students or staff. Someone with another email stays Unverified. No more guest work.
- **Dark mode:** the old green colours from the demo (commit `af66fd0`). Light is the default, with a switch in the profile. This replaces "one light theme" in ADR-015 and ADR-024.
- **Design source:** the newest commit of `demo/web-redesign`, now `af66fd0`. The demo turns dark mode on only in demo builds; the real app may not copy that condition.

## ADR-026 (2027-01-01): "Open in Google Sheets" from the browser
- **Status:** Accepted by the project owner on 2026-12-31 (task T59e).
- **What:** on the staff event page, one press makes a new Sheet with the registered people in the person's own Google Drive. Website only. The browser may block the new tab after Google's window; the page then says so and shows an "Open the sheet" button.
- **How:** Google Identity Services token flow in the browser, then the Sheets API (`spreadsheets.create`). The only permission asked is `drive.file` (files this app creates). No client secret and no server code. The client ID is public and sits in `src/lib/google-sheets.ts`. No paid service.
- **Data:** nothing about the Google account is stored on our side. The access token is used for one export and is not saved.
- **Access and log:** the rows come from `export_event_registrations`, the same call as the Excel file, so the database checks the role and logs every export. The log does not say whether it became a file or a Sheet.
- **Cells:** text is sent as `stringValue`, so it is never run as a formula.
- **Table (asked for by the owner after the first try):** like a form's response sheet. Own column order starting with "Registered on", earliest registration first, bold coloured frozen header, striped rows, filter buttons, fitted widths. The Excel file is unchanged.
- **Phone numbers:** left out of the Sheet unless the person ticks "Include phone numbers". The Excel file is unchanged.
- **Trade-off:** the list's page loads Google's sign-in script, so Google sees that the browser opened it. Once made, the Sheet is in the person's Drive, outside our access rules, like a downloaded file.
