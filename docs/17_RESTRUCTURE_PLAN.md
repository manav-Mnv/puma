# Restructure plan: screens, data, leaderboards and batches

Date: 30 December 2026. Goes with `docs/16_UNIVERSAL_PLATFORM_SPEC.md`. Based on a reading of the code, not on running it. 

## 1. Where we stand

| Platform | Today |
|---|---|
| Web | Live |
| Android | Preview APK. Not yet checked on a real phone after the latest changes |
| iPhone | **No build exists.** A build for students needs an Apple developer account (about 99 USD a year). Until then, iPhone users use the web app |

Parul's website says the university has more than 70,000 students, 21 faculties and over 40 institutes. It does not say whether that is one campus or all of them.

## 2. Database: stay on Supabase

A second database or a cache would add cost and a second copy of the truth, and would not make this app faster at this size. Speed comes from indexes, precomputed leaderboard tables, small images and loading lists page by page.

| What can break, in likely order | What we do |
|---|---|
| Many sign-ins from one campus Wi-Fi address get blocked (150 per 5 minutes, bursts of 30) | Test on campus, spread first sign-ups over several days, fall back to mobile data |
| Built-in email sends only 2 an hour, to team addresses | Use Google sign-in, or set up our own mail service |
| 5 GB of data traffic a month | Posters under 100 KB, paged lists |
| 500 MB database (estimate: about 410 MB in year one with 28,000 accounts) | Watch it; decide on the paid plan (from 25 USD a month) at 70% |
| 1 GB file storage | Make certificates on demand, never store them |

A free second Supabase project should be used to rehearse each database change before it touches the live one.

## 3. Screens

Bottom tabs on phones (a side bar on wide web): **Events, My passes, Leaderboards, Clubs, Profile**. People with a role also get **Manage**. Creating an event moves inside Manage.

| Screen | Change |
|---|---|
| Events (home) | Redesign: filter by institute, department, club, date |
| Event page | New: agenda, speakers, team, questions, contact |
| Register | New: custom questions, clash warning if another event is at the same time |
| My passes | Redesign: one QR, a tick for each day attended |
| Scanner | Show which day; volunteers see name and photo only |
| Leaderboards | New |
| Clubs, club page | Redesign: rank, past events, club admin tools |
| Profile | Becomes the student record: events, certificates, roles, points, rank |
| Manage | New single home for admin, club admin and event admin; replaces `/manage`, `/ad`, `/create`, `/admin/roles` |
| Event set-up | New: days, agenda, speakers, questions, team, certificate rule, feedback, guests |
| Certificates, verify page | Keep. Printed QR codes depend on them |

**Web and app share one codebase.** Screens are written once. Only these differ: camera scanner, certificate download (print window on web, PDF share in the app), push alerts (Android app only; web has none today), and link opening.

**Design order:** agree colours and components first (they exist in `src/constants/theme.ts`), then draw five screens (Events, Event page, My passes, Leaderboards, Manage), approve them, then build the rest to match.

## 4. Batches

A batch is the year a student joined. Both Parul ID formats start with it (`25UG...` and `2503...` are both 2025), so nobody has to be asked.

| Case | Rule |
|---|---|
| Temporary ID becomes a permanent one | Batch stays the same |
| Lateral entry, year back, or a wrong ID | An admin can correct the batch; the change is logged |
| Course length differs (3, 4, 5 years) | Ask the programme length once; "current year" is worked out from it |
| Passed out | Moves to alumni, leaves current boards, keeps the record and certificates |
| Staff and guests | No batch |
| Existing accounts with no department | Asked at next open; nothing is blocked before that |

## 5. Leaderboards

### Boards

| Board | Who is ranked | Filters |
|---|---|---|
| Students | Individual students | Batch, department, institute, university |
| Clubs | Clubs | Department, institute, university |
| Departments | Departments | Institute, university |
| Institutes | Institutes | University |

Each can show this academic year or all time.

### Student points (proposed)

| Action | Points |
|---|---|
| Attended an event | 10 |
| Each further day of the same event | 3 |
| Volunteered | 15 |
| Coordinator or team lead | 20 |

A person gets only the highest role for one event, not attendance and volunteering together. Club points stay as in the spec: 10 per completed event plus 1 per person scanned.

### Fairness and safety

- Points come only from scans at approved, completed events. Registering gives nothing.
- A helper gets points only if they are on the team list and were scanned in themselves.
- An event with fewer than 10 scanned people gives no club points, to stop empty events being made for points.
- An admin can remove an event from the boards; this is logged.
- Boards show name, department, batch and points. No ID, phone or email.
- A student can hide from the public board and still see their own rank.
- Show the top 50 and "your rank".
- Big departments will lead on totals, so each department board also shows points per active student.
- The privacy page must say this before the boards open.

### How it works

One table holds each award (who, which event, why, how many points, and the student's batch, department and institute on that day). A student who changes department keeps old points where they earned them. The board is rebuilt on a timer into a summary table, so opening it is fast. A repeated "complete event" cannot award twice.

The awards table is built in stage 1 even though the boards open after 24 January, so no early event is lost.

## 6. Changing a live app safely

1. **Old Android apps cannot update themselves.** Keep the old database functions working while the old APK is in use. When the new APK is ready, withdraw the old one and remove old functions. Add over-the-air updates to the new APK.
2. **Change data in four steps:** add the new columns and tables, copy old data across (existing check-ins become day 1), switch the app over, remove the old parts later.
3. **Never delete and re-create attendance or certificate rows.** Printed certificates must keep working.
4. **Keep the web address** `edge.atparul.workers.dev`. It is inside printed QR codes and the app.
5. **Old roles** are mapped, not dropped: `ad` becomes department admin, `club_lead` becomes club admin, `faculty` becomes event admin for their events and needs a decision for new ones.
6. Back up before every database change (the weekly backup and the pre-deploy backup already exist).

## 7. Small things that are easy to forget

- The QR pass does not show after the app restarts without internet. Proposed: keep only your own pass code in the phone's secure storage.
- Self check-in from the projector QR must also record the day.
- Registration closes when the event ends today; for multi-day events it should close before day 1 unless the organiser allows late joiners.
- Cancelled events give no points and notify everyone registered.
- Deleting an account removes the person from boards and team lists.
- Phone numbers on event pages change the current promise in the privacy text.
- The list of departments is still missing. Admins can add them; asking the university is better.
- Two bottom-bar files exist (web and app) and both must change.

## 8. Order of work

| When | What |
|---|---|
| By 6 Jan | Database: roles, days, per-day check-in, questions, batch and department, awards table |
| By 13 Jan | New event page, set-up, approval, registration, navigation |
| By 17 Jan | Scanning per day, certificates, Android APK with updates switched on |
| 18 to 24 Jan | Practice week, sign-in test on campus Wi-Fi, load test |
| After 24 Jan | Leaderboards, student record, feedback, reports |

Claude Code owns the database and documents, Antigravity the screens, Codex the data layer and tests. These dates are targets, and the first three rows are a lot of work for the time. If they slip, cut in this order: speakers and agenda, then guests, then the copy-event button.

## 9. How we start

1. Merge this document pull request, so every tool reads the same files.
2. Claude Code builds T47 (roles), then T48 (days, per-day check-in, awards table), then T49 (questions, profile fields). Each is its own pull request with database tests.
3. Antigravity draws the five main screens at the same time, using sample data, and connects them when the functions are named.
4. Codex writes journey tests and reviews each pull request.

**Needed from the owner** (never paste passwords or keys into a chat):

| What | By |
|---|---|
| Departments under each institute | 6 Jan |
| A second free Supabase project for rehearsals, its keys added to GitHub secrets by the owner | 6 Jan |
| Platform name and logo permission | 13 Jan |
| One real Android phone for testing; five phones and campus Wi-Fi for the room test | 18 Jan |
| The university's agreement to replace the current registration system | Before launch |

Redis or another database is not needed.
