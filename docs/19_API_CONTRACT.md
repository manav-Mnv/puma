# Database API contract (T47 to T49)

Owner: the database lane. Screens and hooks use only what is named here or already in `src/lib/api`.
A task's functions exist only after its pull request is merged and deployed.

All are RPCs for signed-in users. Errors are raised with the code as the message. Lists return rows; `void` returns nothing.

## T47: roles and scopes

Columns added: `events.institute_id`, `events.helper_limit` (both also in `event_feed`), `clubs.institute_id`, `event_helpers.role` (`event_admin` | `coordinator` | `volunteer`), `event_helpers.is_team_lead`.
Event level: `club_id`, else `department_id`, else `institute_id`, else university.

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `my_roles()` | `role text, scope_type text, scope_id text, scope_name text, is_team_lead boolean` | Own roles. Completed and cancelled events are left out |
| `my_admin_departments()` | set of `smallint` | Departments the caller administers |
| `my_admin_institutes()` | set of `smallint` | Institutes the caller administers |
| `is_scope_admin(p_institute_id smallint, p_department_id smallint)` | `boolean` | Is the caller an admin here |
| `can_review_event(p_event_id uuid)` | `boolean` | May the caller approve this event |
| `can_see_registrations(p_event_id uuid)` | `boolean` | Organiser, coordinator or scope admin |
| `grant_admin(p_user_id uuid, p_institute_id smallint = null, p_department_id smallint = null)` | `bigint` scope id | Super admin. Exactly one scope (`scope_required`, `staff_requires_parul_email`) |
| `revoke_admin(p_scope_id bigint)` | `void` | Super admin |
| `list_admins()` | `scope_id bigint, user_id uuid, full_name text, parul_email text, institute_id smallint, department_id smallint, scope_name text, created_at timestamptz` | Super admin |
| `create_club(p jsonb)` with `name, description, lead, institute_id, department_id` | `clubs` row | Scope admin |
| `create_event_draft(p jsonb)`, with `title, venue, starts_at, ends_at, description?, department_id?, institute_id?, club_id?, seat_limit?`; send your own `id` so a retry is safe | `events` row, status `draft` | Club team, or staff and scope admins |
| `submit_event(p_event_id uuid)` | `events` row, status `pending` | Organiser (`club_needs_team`, `event_in_past`) |
| `review_event(p_event_id uuid)` | `jsonb` full event | The approver. Includes `questions` and `days`; the approver can also read `event_questions` and `event_days`. Decide with the existing `decide_request` |
| `event_team(p_event_id uuid)` | `user_id uuid, full_name text, avatar_url text, id_ending text, role, is_team_lead boolean, added_at timestamptz` | Organiser or scope admin |
| `set_event_role(p_event_id uuid, p_person text, p_role, p_is_team_lead boolean = false)`; `p_person` is a student ID, staff ID or Parul email | `jsonb` | Organiser. Remove with `remove_event_helper` |
| `set_event_helper_limit(p_event_id uuid, p_limit smallint)` | `void` | Scope admin (`invalid_helper_limit`, `helper_limit_below_count`) |

Changed: `check_in_by_ticket` returns `student_id` and `verification_status` as null to a volunteer.

## T48: event days, certificates, points

New tables readable by clients: `event_days` (`id, event_id, day_no, label, starts_at, ends_at`), own rows of `attendance_days` and `point_awards`. `events.cert_min_days` is added.

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `set_event_days(p_event_id uuid, p_days jsonb)`, ordered `[{starts_at, ends_at, label?}]` | set of `event_days` | Organiser (`invalid_days`, `day_has_checkins`, `event_in_past`, `event_started`: once an approved event has started, only its approver may add days, end later or move a begun day) |
| `event_day_counts(p_event_id uuid)` | `day_id bigint, day_no smallint, label text, starts_at timestamptz, ends_at timestamptz, checked_in integer` | Scanners and those who see registrations |
| `set_certificate_rule(p_event_id uuid, p_min_days smallint)` | `void` | Organiser (`min_days_too_high`) |
| `certificate_list(p_event_id uuid)` | `user_id uuid, full_name text, student_id text, days_attended integer, days_total integer, qualifies boolean, decision text, reason text, serial text` | Organiser or scope admin |
| `set_certificate_decision(p_event_id uuid, p_user_id uuid, p_decision text, p_reason text = null)`; `give`, `withhold` or `clear` | `void` | Organiser (`not_attended`, `reason_required`, `certificate_already_issued`) |

Changed: `check_in_by_ticket` and `self_check_in` record the day and add `day_no`, `days_total` to their answer (`already` means already checked in today). `complete_event` follows the day rule and can raise `event_not_started`.

## T49: questions, guests, sign-up

Until the Parul email is verified, a student account is treated as a guest (`20270108000001`): registering for an event without `guests_allowed` returns `guests_not_allowed`, and no points are awarded.

Columns added: `events.guests_allowed`, `events.late_registration`; profile `gender`, `programme_years`, `home_department_id`, `batch`, `is_guest`, `guest_college`. Question kinds: `short_text`, `long_text`, `single_choice`, `multiple_choice`, `checkbox`, `link`.

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `complete_signup(p jsonb)` with `full_name, student_id, institute_id, institute_other?, department_id, gender, programme, programme_years, semester, phone, residence, personal_email?, consent` | `profiles` row | Student (`invalid_department`, `already_staff`) |
| `complete_guest_signup(p jsonb)` with `full_name, college, phone, consent` | `profiles` row | Guest (`guest_has_parul_email`, `already_onboarded`) |
| `signup_missing_fields()` | `text[]` | Empty means complete |
| `admin_set_batch(p_user_id uuid, p_batch smallint, p_reason text)` | `void` | Admin in scope |
| `set_event_questions(p_event_id uuid, p_questions jsonb)`, full ordered list `[{id, kind, label, help?, options?, required}]`, at most 30 | set of `event_questions` | Organiser (`invalid_questions`, `event_not_editable` on completed or cancelled events). If an answered question's kind, label or choices change (choice order aside), the old version and its answers are archived under a new id, the same client id holds the new version with no answers, and people are asked again. On an approved published event a change is logged and the approver notified |
| `set_event_options(p_event_id uuid, p_guests_allowed boolean = null, p_late_registration boolean = null)` | `void` | Organiser |
| `register_with_answers(p_event_id uuid, p_answers jsonb = {})`, `{question_id: value}` | `registrations` row | Signed-in (`answers_required`, `invalid_answer`, `guests_not_allowed`, `registration_closed`) |
| `answer_event_questions(p_event_id uuid, p_answers jsonb)` | `integer` required answers still missing | Registered or waiting |
| `my_pending_questions(p_event_id uuid = null)` | `event_id, event_title, question_id, position, kind, label, help, options, required` | Own |
| `event_registrations(p_event_id uuid, p_search text = null, p_limit integer = 50, p_offset integer = 0)` | `user_id, full_name, student_id, is_guest, college, institute, department, programme, batch, semester, phone, residence, status, registered_at, days_attended smallint[], answers jsonb, total bigint` | Organiser or scope admin, not coordinators |
| `export_event_registrations(p_event_id uuid)` | same columns | Same, and the download is logged |

Changed: `register_for_event` raises `answers_required` for an event with required questions.

## Review fixes (20270107000001)

- `register_with_answers` and `answer_event_questions` raise `answers_required` when a given required answer would be cleared (null, blank, empty list or unticked box).
- Points are awarded only for events approved through review. Events published or completed before the migration count.
- `update_event` raises `event_in_past` only when `starts_at` changes.
- `delete_my_account` raises `cannot_delete_account_with_records` for someone who scanned an event day.

## T62: university department, club people (20270110000001)

`departments.institute_id` may be null: the department sits directly under the university. Names are unique there too. An institute admin has no access to it; its own admins work like any department admin. It is not a valid `department_id` in `complete_signup`, so sign-up lists only departments of the chosen institute.

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `add_department(p_institute_id smallint, p_name text)` (changed) | `departments` row; the existing one when the name is taken | Null `p_institute_id` makes a university department: Admin or Super Admin only. Otherwise as before (`not_admin`, `invalid_department`) |
| `add_club_member(p_club_id uuid, p_number text)`; the whole student ID or staff ID, no email or name | `jsonb` `user_id, full_name, id_ending, already` | The club's team, or an admin of its department, institute or the university (`not_club_team`, `club_not_open`, `club_add_limit`, `person_not_found`, `person_not_verified`). A club's team adds at most 50 people in 24 hours; the limit is checked before the number is looked up, and admins above the club are not limited. They join as a member; `set_club_team` puts them on the team |
| `remove_club_member(p_club_id uuid, p_user_id uuid)` | `void` | Same people (`not_club_team`, `club_not_open`, `not_club_member`, `club_lead_stays`, `club_team_too_small`) |
| `leave_club(p_club_id uuid)` (changed) | `void` | Own membership. Only the club's lead is refused when the team has 2 people or fewer (`club_team_too_small`); anyone else on the team can always leave |
| `set_club_team(p_club_id uuid, p_user_id uuid, p_on_team boolean)` (changed) | `void` | A team has at most 8 people (was 5). The team keeps at least 2; an admin may go down to 1, never to 0 |

New change log actions: `club_member_added`, `club_member_removed`. New notification kind: `club_member`.

## T59d: door and certificates (20270111000001)

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `create_event(p jsonb)` (removed) | | Use `create_event_draft`, then `submit_event` |
| `event_roster(p_event_id uuid)` (changed) | `full_name, student_id, parul_email, verification_status, course, year, registered_at, checked_in_at, check_in_mode`, ordered by name then person | Organiser, coordinator or scope admin (`not_event_organizer`). `parul_email, course, year, verification_status` are null unless the caller is an organiser or scope admin, so a coordinator gets none of them. Safe to read in pages |
| `set_event_questions` (changed) | set of `event_questions` | A real change on an event published in the creator's own area is logged as `questions_changed` too. Nobody is notified as approver, because nobody approved it |

## T63: event page (20270112000001)

Speakers, agenda, FAQ and contact are read from the tables `event_speakers`, `event_agenda`, `event_faqs` and `event_contacts`. They are visible to whoever can see the event (for a draft: its creator or club team and its helpers), and to its approver once it is submitted. No client can write to these tables; use the functions.

| Read | Columns and order |
|---|---|
| `event_speakers` | `id, event_id, position, name, designation, topic`; order by `position` |
| `event_agenda` | `id, event_id, event_day_id, position, start_time, end_time, title, room`; order by day, `start_time`, `position`. Times are India clock time |
| `event_faqs` | `id, event_id, position, question, answer`; order by `position` |
| `event_contacts` | `event_id, name, email` only; one row or none. Name these columns: `select('*')` is refused |

The four save functions below are for the people who run the event (`not_authenticated`, `not_event_organizer`) until it is completed or cancelled (`event_not_editable`); removing the contact is allowed after that too. Each list is saved whole: an item with a known `id` is changed, one without an `id` is added, one left out is removed, and `[]` removes all. List order is `position`. A real change is logged as `event_edited` with `details` `speakers`, `agenda`, `faqs` or `contact`; a published event is not sent for approval again.

| Function and inputs | Returns | Notes |
|---|---|---|
| `set_event_speakers(p_event_id uuid, p_speakers jsonb)`; items `{id?, name, designation?, topic?}` | set of `event_speakers` | At most 20. Name 2 to 120, designation 120, topic 200 characters (`invalid_speakers`) |
| `set_event_agenda(p_event_id uuid, p_items jsonb)`; items `{id?, day_no, start_time, end_time?, title, room?}` | set of `event_agenda` | At most 100. Times `HH:MM`; the end is after the start; `day_no` is one of the event's days. Title 2 to 200, room 120 (`invalid_agenda`). Removing a day with `set_event_days` removes its items |
| `set_event_faqs(p_event_id uuid, p_faqs jsonb)`; items `{id?, question, answer}` | set of `event_faqs` | At most 30. Question 2 to 300, answer 2000 (`invalid_faqs`) |
| `set_event_contact(p_event_id uuid, p_contact jsonb)`; `{name, email?, phone?}` | `void` | Name and at least one of email or phone. Indian mobile number; `+91` and spaces are removed (`invalid_contact`). `null` or `{}` removes the contact, at any time. The organiser types the number; the system does not record the named person's consent |
| `event_contact_phone(p_event_id uuid)` | `text` or `null` | The number, for people registered for the event (not waiting) until it is completed or cancelled, and for the people who run it. Signed-in only |
| `set_my_event_visibility(p_event_id uuid, p_show_me boolean, p_show_phone boolean)` | `void` | The caller's own place on the event team only (`not_event_team`). Both start false; a phone needs the name too (`invalid_visibility`). Allowed at any time. Removing a person from the team drops their yes. Read the current answer from the caller's own `event_helpers` row |
| `event_public_team(p_event_id uuid)` | `full_name, role, is_team_lead, phone, is_me` | "Who is running this". Only people who said yes, organisers first. Visible to whoever can see the event, signed out too. `phone` (from the profile) is set only for a caller registered for the event, only if that person shares it, and never after the event is completed or cancelled. No photo yet (T65) |

A person who created the event is not on the team by default. To appear, they add themselves with `set_event_role`.

## T60e: numbers by department (20270113000001)

`department_numbers()` — no input. Signed-in only (`anon` has no right to run it).

Returns one row per place that has a finished event: `institute_id`, `institute_name`, `department_id`, `department_name`, `events`, `registered`, `came`.

- A department: `department_id` and `department_name` are set. A university department has no institute (both institute fields are null).
- Events of a whole institute: institute set, department null.
- Events of the whole university: all four null.
- Finished means `events.status = 'completed'`. Open and cancelled events do not count.
- `registered` counts registrations with status `registered`. `came` counts those that have an attendance row, so it is never above `registered`.
- Only counts leave the database.

Who sees what: Super Admin and university Admin get every row; an institute admin gets only the rows of their own institute. Everyone else (department admin, faculty, student) gets error `not_allowed_to_see_numbers` (code `42501`).

Screen: `/super` on a computer (hook `useDepartmentNumbers`). The download is a CSV made from the same rows. Phones keep the old Super Admin console at `/super`.

## T64: message to everyone registered (20270114000001)

`event_messages` stores every sent announcement (`id, event_id, sender_id, title, body, recipient_count, sent_at`). Deleting an event deletes its messages; deleting a sender's account sets `sender_id` to null and keeps the history. No client can write to `event_messages`.

| Function and inputs | Returns | Who and notes |
|---|---|---|
| `can_read_event_messages(p_event_id uuid)` | `boolean` | Organisers of the event, and department/institute admins for non-draft events in their scope |
| `event_messages_list(p_event_id uuid)` | `id, title, body, recipient_count, sent_at, sender_name, is_me` | Newest first, up to 200 rows. Same access as above (`not_authenticated`, `not_event_organizer`). Returns `sender_name` without opening `profiles` |
| `send_event_message(p_event_id uuid, p_title text, p_body text)` | `event_messages` row | Organisers only (`is_event_organizer`). `published` events only (`event_not_open`). Title 2–120 single-line chars, body 1–1000 chars (`invalid_message`, control chars refused). Limit: **3 messages per event per calendar day in India (`Asia/Kolkata`)**, guarded by an event row lock (`message_daily_limit`). Recipients: `registrations.status = 'registered'` only (`no_recipients` if 0). Writes inbox rows (`kind = 'organizer_message'`, `critical = false`, `link = '/event/<id>'`) in one statement so `notifications_push` batches Expo Push by 100. Logs `event_message_sent` in `change_log` with `message_id`, `recipients`, and `title` (not body) |
