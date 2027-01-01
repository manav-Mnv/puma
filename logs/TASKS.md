# TASKS: board (v3.1)

Columns: **Backlog → Ready → In progress → Review → Verified → Done**. Lane: A = Party A (core backend), B = Party B (frontend + DevOps + backend services). A takes over B in solo mode.

| ID | Lane | Task | Release | Status | Acceptance criteria (short) |
|---|---|---|---|---|---|
| D0-1 | A | Confirm faculty domain + pricing re-check | Setup | Ready | Student domain ✅ paruluniversity.ac.in. Faculty domain recorded. |
| D0-2 | B | Accounts + secrets (Supabase, CF Pages, Expo, Sentry) | Setup | Done | `.env.example` committed, 9 secrets in GitHub, Cloudflare + Expo + Supabase set up |
| D0-3 | A | Add Party B + apply for the Student Developer Pack (GitHub Pro) or make the repo public + branch protection | Setup | Done (repo public, `protect-main` active, Party B active: PR #58) | B opens a test PR. Protection on once Pro is active. |
| D0-4 | B | Figma check + ADR-002 UI library | Setup | Ready | ADR-002 Accepted |
| D0-5 | A+B | Load system prompts | Setup | Ready | Kick-off prompt answers correctly |
| D0-6 | A | Google Play: sponsor pays, account created + ID verified, 15–20 tester emails | Setup | Ready | Account verified by Day 5 |
| D0-7 | A+B | Follow docs/09_SETUP_GUIDE.md Parts 1–10 | Setup | In progress (Parts 1–5 done) | Part 10 final check all ticked |
| T01 | A | Sign-in, both paths (Parul email → Verified, personal email + ID → Unverified) | R1 | Done (PR #2 merged) | Both paths work with Google and email/password. Status correct. |
| T02 | A | Full required profile (3 screens) + consent + student-ID validation/uniqueness | R1 | Done (merged via #7) | Can't register until complete. `25UG030303` accepted, bad format rejected, duplicate blocked. |
| T03 | A | RLS baseline + RLS tests | R1 | Done (PR #2 merged) | Role tests pass |
| T03b | B | CI pipeline + RLS-enabled check + web preview deploys | R1 | Done (PR #2 merged, checks required in ruleset) | CI < 10 min. Fails if any table lacks RLS. PR preview URL posted. |
| T04 | A+B | Create event (Faculty/AD → verified) | R1 | Done (merged via #7) | Badge shown. Student cannot create. |
| T05 | A+B | Browse/search + register | R1 | Done (merged via #7) | 1-tap register, idempotent, needs complete profile |
| T06 | B | Ticket QR, offline cache | R1 | Done (merged #7) | QR shows in airplane mode after first load |
| T07 | A+B | Mode A scan (RPC A, UI B) | R1 | Done (merged #7) | ✅ name + Unverified tag. Second scan says "already". Wrong event rejected. |
| T08 | A | Complete → certificates | R1 | Done (#9) | One cert per attendee. Second complete makes no duplicates. |
| T09 | B | Certificate view/PDF + /verify page | R1 | Done (#9) | PDF on web + Android. Verify page shows minimal data. |
| T10 | B | CSV export Edge Function + button | R1 | Backlog | Organizer/AD only. Verified/Unverified column. |
| T16 | B | Keep-alive + weekly backup Actions | R1 | Done (merged via #7) | Both workflows green. Restore drill done (Day 9). |
| T18 | B | Seed institutes / courses / departments | R1 | Done (#70 / T25: 39 official institutes) | Dropdowns populated, plus "Other" |
| T19 | B | Release R1: website prod + Android APK + Sentry | R1 | Done (web live at edge.atparul.workers.dev, preview APK 52165364557) | Prod URL + APK link live |
| T11 | A+B | Clubs + Club Lead event requests | R2 | Done (#15) | Request → pending with status chip |
| T12 | A+B | AD approval queue | R2 | Done (#15) | Approve/reject with remarks. Event becomes verified. |
| T13 | A+B | Mode B self check-in (RPC A, UI B) + k6 (B) | R2 | Done except k6 (#15) | p95 < 1.5 s @ 1,000/60 s, 0 duplicates |
| T14 | B | Push Edge Function + reminder cron + in-app inbox | R2 | Inbox done (#15); push pending | Android + web receive. Critical can't be muted. |
| T15 | B | Play closed testing (Day 6) → production application (≈ Day 20) + PWA install guide | R2 | Backlog | 15–20 testers opted in, pilot installs from Play. Production applied for after 14 days. |
| T17 | A | Link Parul email → Verified | R2 | Done (#15) | Same account, history kept. Duplicate Parul email refused. |
| T20 | A | Own visual identity on every screen + QR opens the app + in-app scanner | R2 | Replaced by T26 (look dropped, QR fix kept) | Every screen checked light/dark, phone/desktop. Golden path green. App link opens on a real phone. |
| T21 | A | Database hardening: FK indexes, batched push, notification clean-up | R2 | Merged (#25), waiting for db-deploy | pgTAP green. 1,000-person cancel sends 10 requests, not 1,000. |
| T22 | A | Shared rule file for both AI tools, merge waiting database work, db-deploy | Pilot | Done (#28, db-deploy 52011905540) | Claude Code and Antigravity read the same rules |
| T23 | B | Laptop setup + practice PR | Pilot | Done (#58) | PR merged, app runs locally |
| T24 | A | User levels, club teams, change log (ADR-012) | Pilot | Done (#31, #33, db-deploy 52011905540) | Approver sees own department only. Every change logged. |
| T25 | B (proposed) | Shorter sign-up, official institute list (ADR-013) | Pilot | Done (#70, db-deploy) | Old accounts still work |
| T26 | A | Design base: tokens, Rubik, buttons, inputs, cards, badges | Pilot | Done (#29) | Sample screen on web + Android |
| T27 | B | Sentry + GitHub secret, dependency and code scanning | Pilot | Done (#59, EAS Sentry DSN + CI checks) | Test crash arrives, no student details in it |
| T28 | A | Changing projector code, cancel and re-approval rules | Pilot | Done (#73, db-deploy) | Old code refused |
| T29 | B (proposed) | Helpers who scan one event | Pilot | Done (#92, db-deploy 52567207937) | Helper cannot open another event |
| T30 | A | Student screens in the new design | Pilot | Done (#29) | Golden path green |
| T31 | B | Seat limit + waiting list | Pilot | Done (#71, db-deploy 52145590942) | 100 requests for 50 seats gives 50 |
| T32 | A | Admin tools + delete my account | Pilot | Done (#95, db-deploy 52567207937) | Works in the app and on the web |
| T33 | A | Terms, Privacy, restore drill | Pilot | Partly done (#88 live, #90 restore drill 2.92 s; awaiting Umang Sir review on #48) | Restore works in an empty project |
| T34 | A | One staff area in the new design | Pilot | Done (#29, #89 `/ad` portal) | Each level sees only its own tools |
| T35 | B | Journey tests per level + 500-student load test | Pilot | Backlog | All green on a local copy |
| T36 | A+B | Hackathon teams | Feb | Backlog | Join by code |
| T37 | A | Activity record + iPhone build | Feb | Backlog | Record can be checked by link |
| T38 | B | Google Play closed test, event types, feedback | Feb | Backlog | 12 testers for 14 days |
| T39 | A | Event photo or poster: how a host adds their own on the event page | Later | Backlog (to discuss with Party A first, do not build yet) | Way of adding it agreed. Local sample only: `design-lab/posters` |
| T40 | A | Clubs tab, a page for each club, and Add a club for staff (ADR-016) | Pilot | Done (#34, db-deploy 52011905540) | Host name on an event opens the club. No "Start a club" form: a student meets the AD in person, then staff add the club. Team names (with their consent) and photo come later. |
| T41 | A | New website address: edge.atparul.workers.dev (ADR-017) | Pilot | Done (#43, live at edge.atparul.workers.dev) | Website opens and sign-in works on the new address. New APK opens the QR links. |
| R3-iOS | B (A in solo) | iPhone: Apple enrollment → EAS iOS → TestFlight → App Store | R3 | Backlog | App approved |

## Dates (first event: last week of January 2027)

| Phase | Dates | Party A (Manav) | Party B (Hemanta) |
|---|---|---|---|
| 0 Get ready | 25 to 27 Dec | T22 | T23 |
| 1 Foundations | 28 Dec to 3 Jan | T26, T30, T24 | Review T26, T27, T25 (proposed) |
| 2 Trust and student journey | 4 to 10 Jan | T28 | T31, T29 (proposed) |
| 3 Complete it | 11 to 17 Jan | T32, T33, rest of T34 | T35 |
| 4 Test each other's work | 18 to 24 Jan | Security, staff journey | Real phones, slow internet |
| 5 First event | Last week of Jan | With the host | At the door |
| 6 Grow | February | T36, T37 | T36, T38 |

Only one open pull request may change the database at a time. In phase 2 the order is T28, T31, T29. No new features after 17 January.

## One platform (ADR-018, spec `docs/16_UNIVERSAL_PLATFORM_SPEC.md`)

| ID | Owner (proposed) | Task | Due | Status | Acceptance criteria (short) |
|---|---|---|---|---|---|
| T47 | Claude Code | Roles and scopes: Admin for institute or department | 6 Jan | Merged (#105), live since 31 Dec | Admin sees and approves only inside own scope. pgTAP green. |
| T48 | Claude Code | Multi-day events and one check-in per day | 6 Jan | Merged (#106), live since 31 Dec | Same pass scans once on each day. Second scan that day says "already". |
| T49 | Claude Code | Custom questions, answers, guests-allowed flag | 6 Jan | Merged (#109), live since 31 Dec | Required answers enforced in the database. Late question reaches earlier registrants. Full first sign-up fields (ADR-019). |
| T50 | Antigravity | Create, set up and approve an event (draft, copy) | 13 Jan | Backlog | Draft is invisible to students until approved. |
| T51 | Antigravity | New event page with agenda, speakers, team | 13 Jan | Backlog | Phone numbers only for registered users, after the person accepts. |
| T52 | Codex | Data hooks and journey tests for T47 to T51 | 13 Jan | Backlog | Screens read only through `src/lib/api`. |
| T53 | All | Per-day scanning, coordinator and volunteer levels, certificate rule | 17 Jan | Backlog | Organiser sets days needed; manual give or withhold is logged. |
| T54 | All | Feedback and event report | After 24 Jan | Backlog | Only attendees answer. CSV download. |
| T55 | All | Student record and leaderboards (students, batches, clubs, departments, institutes; `docs/17_RESTRUCTURE_PLAN.md`). Awards table is built in T48 | After 24 Jan | Backlog | Points come from scans only. |

Tool prompts: `docs/18_KICKOFF_PROMPTS.md`.

## Final app with the new design (ADR-024, ADR-025, plan `docs/20_FINAL_APP_PLAN.md`)

Replaces the screen work of T50 and T51.

| ID | Task | Status | Acceptance criteria (short) |
|---|---|---|---|
| T56 | Plan, ADR-024 and ADR-025 | Approved 31 Dec | Owner says yes |
| T57 | Base: PRs 113, 114, 111 + live database up to date | Done: 113, 114 and 111 merged and live 31 Dec | Every migration live, web deploy green |
| T68 | Own-area publishing, assigned organiser (database) | Done, live 31 Dec (#117) | Live at once and logged; edits stay live; refusals tested |
| T58 | Design parts, dark mode switch, staff left menu | Done 31 Dec (#118, #120) | Each role sees only its items |
| T59a | Staff: events list, new event with draft and send for approval | Done (PR 124, live 2027-01-01) | Saves and survives a reload; own-area event is live at once |
| T59b | Staff: event page, registered people, Excel file | Done (PR 126, merged 2027-01-01) | Same; refused without the right role |
| T59c | Staff: name the organiser, helpers, helper limit | Done (PR 127, merged 2027-01-01) | An organiser cannot name another organiser |
| T59d | Staff: door, certificates; remove the old `create_event` | Done (PR 128, live 2027-01-01) | Same; database tests for the removal |
| T59e | Staff: "Open in Google Sheets" button on the registered people list (ADR-026) | Done (PR 129 and 131, live 2027-01-01) | One press opens a new Sheet in the person's own Google Drive; refused without the right role; every export is logged |
| T60 | Staff: approvals, clubs, people, numbers, change log, profile (split into T60a to T60e) | Done (live 2027-01-01) | Same |
| T60a | Staff: approvals (list on the left, the request on the right; approve or send back with a note) | Done (PR 130, live 2027-01-01) | Saves and survives a reload; refused without the right role |
| T60b | Staff: change log with search, and my profile | Done | Only the Super Admin reads the log; light and dark look right |
| T60c | Staff: clubs list, add a club, my club and its team | Done (PR 134, live) | Same as T60a. Club members and the university department stay with the T62 screens |
| T60d | Staff: people (who has which role, give and remove) | Done (PR 136) | Same; a role can never be raised above the giver |
| T60e | Staff: numbers by department, with a download | Done (PR 138, live 2027-01-01) | Each number matches the database; needs a migration from `20270113` and database test `029` or later |
| T61 | Student and phone screens in the new design (split into T61a to T61f, one pull request each) | Done (PR 143 to 148, live 2027-01-01) | No sample data or demo switch in `src/` (already true on `main` on 2027-01-01; keep it so) |
| T61a | Questions after registering: someone registered or waiting can answer a question the organiser added later (asking at registration is already live, PR 124) | Done (PR 143, live 2027-01-01) | Saves and survives a reload; only the person's own answers; light and dark, phone and computer |
| T61b | First sign-up with the full details (`complete_signup`: department, programme, gender, consent) | Done (PR 144, live 2027-01-01) | A new student has a department; saves and survives a reload |
| T61c | Events with several days: the days on the event page, day-by-day attendance on the ticket | Done (PR 145, live 2027-01-01) | Matches the database; leaves room for T63's content |
| T61d | Events list: choose institute, department or club; say how many days | Done (PR 146, live 2027-01-01) | Only real events and real names |
| T61e | Profile: badges one month at a time with “All badges”, and the person's own points | Done (PR 147, live 2027-01-01) | Badge drawing unchanged; points match the database |
| T61f | Clubs tab and club page as in the demo, on real data | Done (PR 148, live 2027-01-01) | Join and leave still follow the database's rules |
| T62 | University department, club members, team 2 to 8 (database) | Done, live 31 Dec (#119); screens after T60 | Tinkering Hub + 5 clubs can be made; refusals tested |
| T62a | Staff: a department directly under the university (Tinkering Hub), and one department’s clubs together on the Clubs page | Done (PR 140, live 2027-01-01) | Admins only; saves and survives a reload; light and dark look right |
| T62b | Staff: club members (add by student or staff number, search, remove) | Done (PR 141, live 2027-01-01) | Only the club’s team and the admins above it; saves and survives a reload |
| T62c | Staff: a club team of 2 to 8 (count, both limits explained) | Done (PR 142, live 2027-01-01) | The screen never offers what the database refuses |
| T63 | Speakers, agenda, FAQ, contact, team on the page (database) | Done | All editable; team phone only with consent. PR 135, live 2027-01-01. Screens split below |
| T63a | Event page shows speakers, agenda, FAQ, contact, who is running this | Done (PR 149, live 2027-01-01) | Empty parts hidden; phone only for registered people |
| T63b | People who run the event edit speakers, FAQ and contact; change log words | Done (PR 150, live 2027-01-01) | Saves, survives a reload, refused without the role |
| T63c | Agenda editing; each team member's yes or no for name and phone | Done (PR 151, live 2027-01-01) | Same |
| T64 | Message to everyone registered (database) | In review (PR pending on `feat/T64-event-messages-db`; screens follow in PR 2) | Only organisers, limited, logged |
| T65 | Images (database + storage) | Backlog | Wrong type, size or person refused |
| T66 | Check share, waiting list, QR check-in | Backlog | Two browsers + one real phone |
| T67 | Full trial, then the 10-student steps | Backlog | All steps pass on staging |
