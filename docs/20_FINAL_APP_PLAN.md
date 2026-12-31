# Final app plan: the approved design on real data

Written 31 Dec 2026. Decisions: ADR-024 and ADR-025. Design source: branch `demo/web-redesign`, commit `af66fd0` (local only, never merged).
Status: **approved by the owner on 31 Dec 2026, with the changes in ADR-025.**

## 1. Where we stand

| Thing | State |
|---|---|
| Live website | `872ec99`, the newest `main`. Checked: the live file names match deploy run 52771934521. |
| Live database | Behind the website. Migrations `20270104` to `20270107` (T47 to T49) are not on it. The last production deploy was 29 Dec (run 52576361031). |
| Staging database | Set up, empty, all 24 migrations of `main` (run 52888651311). |
| Staging deploy from `main` | Broken until PR 113: the workflow on `main` uses secret names that do not exist. |
| Ready pull requests | 111 (data hooks), 113 (deploy guard), 114 (unverified = guest). All checks green on 31 Dec. |
| Older design pull requests | 102, 103, 104, 107, 108, 115. Sample screens. The live parts of 115 (questions at registration) are reused; the rest is replaced by the new design. |

## 2. What the demo shows, what exists, what is missing

| Part | In the demo | Database | Missing |
|---|---|---|---|
| Left menu by role | Yes | Yes (`my_roles`) | The screen |
| Events list, search, filters | Yes | Yes | The screen |
| New event in 4 steps, draft, send for approval, copy | Yes | Yes (drafts, days, questions) | The screen |
| Approve or send back with a note | Yes | Yes | The screen |
| Registered people, search, mark here, Excel file | Yes | Yes | The screen |
| Helpers, event admins, raise helper limit | Yes | Yes | The screen |
| Scan at the door | Yes | Yes | The screen |
| Certificates: days needed, give or hold back | Yes | Yes | The screen |
| Give or remove a role | Yes | Yes | The screen |
| Numbers, change log | Yes | Partly: totals and log exist | Compare each number with the database |
| Message to everyone registered | Yes | **No** | Function, limits, screen |
| Clubs: add | Yes | Yes | The screen |
| Club members: add by number, search, remove | Yes | **No**: a student can only join or leave alone | Functions, screen |
| Admin publishes at once in their own area | No | **No**: every submitted event waits for approval | Database change |
| Admin names the event's organiser | Yes | Partly: an organiser can also name organisers | Narrow the rule, the screen |
| Dark mode, switch in the profile | Yes, demo builds only | Not needed | Theme that changes while the app is open |
| 2 to 8 people run a club | Not limited | **Limit is 5** | Change the limit to 8 |
| Department under the university | Sample only | **No**: `departments.institute_id` is NOT NULL | Database change |
| Speakers, agenda, FAQ, contact | **Student page shows samples. No form exists.** | **No** | Tables, functions, form, page |
| "Who is running this" with photo and phone | Same | Helpers exist, no consent or public view | Consent, functions, form, page |
| Question required or optional | No choice in the form | Yes | Add the choice to the form |
| Images | No | Only an unused `events.cover_url` | Storage, rules, upload |
| Share, seat limit, waiting list, QR check-in | Yes | Yes | Check with real accounts |

The demo has no form for speakers, agenda, FAQ, contact or images. These are designed new, in the same style, and shown as screenshots in the pull request.

## 3. Build order

Each line is one pull request and is complete alone, so the live site never shows half a screen.

| ID | Pull request | Done when |
|---|---|---|
| T56 | This plan, ADR-024 | Owner says yes |
| T57 | Base: PRs 113, 114, 111 and the live database brought up to date | Live database has every migration, website deploy is green |
| T68 | Own-area publishing and the assigned organiser (database) | Admin's event is live at once and logged; edits stay live; refusals tested |
| T58 | Design parts, light and dark colours with the profile switch, staff left menu | Each role sees only its own items, tested per role; old screens still open from it |
| T59 | Staff screens 1: events list, new event, event page with people, **name the organiser**, helpers, door, certificates | Everything saves and is still there after a reload |
| T60 | Staff screens 2: approvals, clubs, people, numbers, change log, profile | Same |
| T61 | Student and phone screens, questions at registration (from PR 115) | No sample data or demo switch in `src/` |
| T62 | University department, club members, team of 2 to 8 | Tinkering Hub and its 5 clubs can be made; tests for who is refused |
| T63 | Speakers, agenda, FAQ, contact, "who is running this" | All can be added, changed, removed; phone only after consent and only for registered people |
| T64 | Message to everyone registered | Only the people who run the event can send; limited per day; logged |
| T65 | Images for events, speakers and people | Wrong type, too large and wrong person are refused by the server |
| T66 | Check share, waiting list, QR check-in | Two browsers and one real phone camera |
| T67 | Full trial with test accounts, then the 10-student steps | Every step passes on staging |

The database work of T68 and then T62 can run beside T58, because the files do not overlap. T59 needs T68. The screens of T62 come after T60. Database pull requests are merged one at a time, in this order: T68, T62, T63, T64, T65.

## 4. Database changes

**T68: own-area publishing and the assigned organiser (ADR-025)**
- `submit_event`: published at once when the caller created the event, it is not a club event, and the caller is admin of its department or institute. `decided_at` stays empty. Logged.
- Everyone else, and every club event, still goes to `pending`.
- `set_event_role` and `remove_event_helper`: only the creator, the club's team or a university-wide Admin may name, change or remove an organiser. The person must be staff or verified.
- Tests for who is refused: admin of another area, faculty, club team, organiser naming an organiser, admin whose role was removed, unverified student.

**T62: department under the university**
- `departments.institute_id` may be empty. Empty means "directly under the university".
- Names stay unique there too: the unique rule becomes `unique nulls not distinct (institute_id, name)`.
- Only a Super Admin or a university-wide Admin can add one. An institute Admin gets no power over it.
- It is not offered as a student's own department at sign-up, because a student belongs to an institute.
- Functions to recheck: `my_admin_departments`, `add_department`, `alert_reviewers`, `profiles_derive`, `complete_signup`, `signup_missing_fields`, `profiles_fill_awards`.

**T62: club people**
- New: add a member by exact student number, remove a member. Allowed for the club's team and the Admin above it. The search box only searches people already in the club, so nobody can browse all students.
- Team limit 5 becomes 8. The minimum of 2 stays.

**T63: event page**
- New tables: speakers, agenda items (linked to an event day), FAQ. New event fields: contact name, email, phone.
- Consent on the helper row: show my name and photo, show my phone. The person sets it, not the organiser.
- Drafts are readable only by the people who run or approve the event.

**T65: images**
- Supabase Storage. JPEG, PNG and WebP only, 2 MB at most, made smaller before upload. Set on the bucket, so the server refuses the rest.
- Event and speaker images: written by the people who run that event. Own photo: written by that person only.
- Deleting an event or an account deletes its images.

## 5. Agents
- Haiku finds code, reads library docs and runs checks. Sonnet plans, designs, builds, tests and reviews. Opus reviews security on database and access changes, and does one final review before each merge.
- At most 3 at once, each editing agent in its own worktree.
- Claude Code builds `src/` too for T57 to T67, so Antigravity should not edit `src/` or `e2e/` meanwhile.

## 6. Checks for every pull request
- A failing test first for each new rule. Database changes: GRANTs, RLS, policies, and tests for who is refused.
- Typecheck, lint, all tests, with the output in the pull request.
- Each changed screen clicked through as each role at 1280x800 and phone size, with screenshots.
- A list of what was not tested. Three failed fixes: stop and tell the owner.

## 7. Risks
- **Newer website on an older database.** Any merge now publishes the website. T57 closes this gap first.
- **Real phones.** Push alerts, camera scanning on a phone and campus Wi-Fi cannot be proven on this computer.
- **Privacy page.** Before the trial it must name gender, phone numbers seen by organisers, and photos.
- **Local database.** Per-role checks need Docker Desktop running (it was off on 31 Dec), or staging.
- **No new features after 17 January** (existing rule). If time runs short, T64 is left out first, then photos of people in T65.

## 8. Names on screen
- "Organiser" is the one name for `club_admin` and `event_admin`. "Coordinator" and "Volunteer" stay.
- All users are Parul students or staff. Another email shows "Unverified". No guest screens.
