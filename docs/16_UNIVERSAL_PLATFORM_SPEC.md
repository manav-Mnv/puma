# One campus event platform: build spec

Agreed with the project owner on 30 December 2026. Recorded as ADR-018. Where this file differs from the PRD, SRS or execution plan, this file wins.

## 1. Goal

One platform, web and app, for every event at Parul University. It takes the place of the current ticketing site, KonfHub, Luma and Google Forms for campus events.

**Target:** students can register for any event by **24 January 2027**.

The screens and structure are redesigned. The free tools stay (Expo, Supabase, Cloudflare). Parts that already work are reused.

## 2. Levels

```
University
 └─ Institute (faculty)
     └─ Department
         └─ Club
             └─ Event
```

A club or event may also sit directly under an institute or the university. Each department has its own clubs.

## 3. Roles

| Role | Scope | Can do |
|---|---|---|
| Super admin | Everything | All of it, including adding admins |
| Admin | One institute or one department | Approve clubs and events, add clubs, see all reports and leaderboards in their scope |
| Club admin | One club | Manage members, create events |
| Event admin | One event | Edit the page, questions, team, certificate and feedback; see the list and report |
| Coordinator | One event | See the registration list, send announcements, scan |
| Volunteer | One event | Scan only; sees name and photo, not phone or answers |
| Student | Own account | Register, attend, give feedback, see own record |

- "Admin" replaces the earlier institute admin, department coordinator, department administrator and faculty advisor. They are one role with a scope.
- "Team lead" is a title shown on the event page. It has the coordinator's permissions.
- A person can hold several roles.
- Helpers (coordinators and volunteers together) are limited to 10 per event by default. An admin can raise the limit for one event.

## 4. Approval

One step. A club event is approved by the admin of its department. A department event is approved by that department's admin, an institute event by the institute admin, a university event by the super admin. Nobody approves their own request, except the super admin in an emergency, and that is logged (as in ADR-012).

## 5. Sign-in and students

- Google sign-in, then one first screen that collects everything: name, UG or enrolment number, institute, department, gender (with "prefer not to say"), programme and its length, semester, phone, hosteller or day scholar, and consent. Batch is read from the number. This replaces the short sign-up of ADR-013.
- Later, registration asks only the questions of that event.
- Guests sign in with Google and give name, college and phone. They can register only for events where the organiser allows guests.
- All users are 18 or older.
- A student or staff member who has no university Google account needs another way in. See section 12.

## 5a. Web and app

| Web | App (and web) |
|---|---|
| Event set-up, questions, team, certificate rules, approval, roles, registration lists, reports, admin screens | Browse, register, QR pass, scanning, certificates, leaderboards, profile |

## 5b. What organisers see

Event admins, club admins and admins (within their scope) see each registered student's profile details, answers and attendance per day, with search, filters and CSV download. Coordinators see the list. Volunteers see only name and photo. Downloads are logged, and the privacy page says this before launch.

## 6. One event

1. **Create:** pick the club or department. Short form: name, dates, venue, capacity, cover. Saved as a draft. An old event can be copied.
2. **Set up:** days, agenda, speakers, questions, team, certificate rule, feedback on or off, guests allowed or not.
3. **Approve:** send; the approver accepts or returns it with a comment.
4. **Register:** students answer the questions and get one QR pass. A waiting list starts when the event is full.
5. **Attend:** two ways, both recorded per day. A helper scans the student's pass (one QR for all days), or a large changing QR on the projector is scanned by the students, which suits a room of 200 to 300.
6. **Certificate:** one per person for the whole event.
7. **Feedback and report.**

### Questions

Types: short text, long text, single choice, multiple choice, checkbox, link. Each is required or optional. A question added after people have registered is sent to them to answer.

### Certificate

The event admin sets the minimum number of days, for example 2 of 3. Any number of days is allowed. The platform lists who qualifies. The event admin can also give a certificate to someone who attended less, or withhold one, and each such change is logged.

### Feedback

On or off per event. Only people who attended can answer.

## 7. Event page

In this order: cover and name; dates, venue and map link; register button; about; agenda; speakers; "Who is running this"; questions people often ask; contact.

"Who is running this" shows the team lead, coordinators and volunteers with photo, name, role and phone number. The event admin or club admin adds them.

Rules for personal details (default, the owner may change it):

- A person accepts before their photo or number appears.
- Phone numbers are shown only to signed-in users registered for that event. Photos, names and roles are public.
- A person can remove their own number.

## 8. Student record

Built automatically for each student: events registered and attended, certificates, and roles held (volunteer, coordinator, team lead, club admin). The student sees it and can download it. Their department and institute admins can see it.

## 9. Reports and leaderboards

**Event report:** registered, attended on each day, certificates, feedback summary. Download as CSV.

**Leaderboards:** students (by batch, department, institute and university), clubs inside a department, departments inside an institute, clubs across the university, and institutes.

Batches, student points and fairness rules are in `docs/17_RESTRUCTURE_PLAN.md`. Proposed club points, per academic year:

- 10 points for each approved and completed event.
- 1 point for each person scanned in, counted once per event.
- A department or institute gets the total of its own events and its clubs' events.
- Only scans count. Registrations alone give nothing.

## 10. What exists and what is new

| Area | Today | Work |
|---|---|---|
| Sign-in, profile, institutes | Built | Add guests per event |
| Departments, clubs, club teams, approval queue, change log | Built | Merge admin roles, add institute scope |
| Events, registration, waiting list | Built | Draft, copy, multi-day |
| QR pass, scanning, helpers (10 limit) | Built, one check-in per event | One check-in per day, coordinator and volunteer levels, raisable limit |
| Certificates and public check page | Built | Day rule and manual give or withhold |
| Custom questions, agenda, speakers, team page | Not built | New |
| Feedback, report screen | Not built (CSV export exists or is planned: check T10) | New |
| Student record, leaderboards | Not built | New |

Read the migrations before trusting this table.

## 11. Build order and who does what

| Stage | By | Content |
|---|---|---|
| 1 | 6 Jan | Database: roles and scopes, event days, per-day check-in, questions, guests flag |
| 2 | 13 Jan | Screens: create and set up event, approval, new event page, registration with questions |
| 3 | 17 Jan | Per-day scanning, certificate rule. **Registration ready for practice week** |
| 4 | 18 to 24 Jan | Practice week: test with real students and fix |
| 5 | After 24 Jan | Feedback, report, student record, leaderboards |

Work goes strictly in this order, as soon as each stage is ready; the dates are the latest dates, not estimates. If time runs short, stages 1 to 3 come first. Anything in stage 5 that is ready earlier can ship earlier.

Proposed lanes, so that no two tools edit the same files:

| Tool | Owns |
|---|---|
| Claude Code | `supabase/` (migrations, rules, database tests) and `docs/`, `logs/` |
| Antigravity | `src/app/`, `src/components/` |
| Codex | `src/lib/api/`, `src/__tests__/`, `e2e/`, review of the other two |

- One migration writer at a time.
- The database lane writes down each function's name, inputs and outputs before the other lanes use it.
- `src/lib/strings` is shared: add lines only for your own screens and merge often.
- Each task has its own branch and pull request. No direct push to `main`.

## 12. Still open

- How first-years without a university Google account sign in. Codes sent by WhatsApp or SMS usually cost money.
- The list of departments under each institute. Institutes are in `docs/15_INSTITUTES.json`.

## 13. Future list

Not now, kept so nothing is lost:

- Payments, and payment structure for paid events
- Lunch, tea, goodies and swag scanning
- Scanning for each session or room
- Team registration for hackathons
- Questions that appear only after a certain answer, and different questions per ticket type
- File upload in questions
- Sponsors, booths and exhibitors
- Photo gallery
- Scanning without internet (design the check-in data so it can be added)
- Walk-in registration at the gate
- Other universities

## 14. Name and pilot

The platform is called **EDGE**. The owner confirms permission to use the university logo and approval from the university. The pilot starts with the clubs at the Thinking Hub, then moves to departments. Until the department list is loaded, admins add departments as they are needed.
