# AGENT_LOG (append-only)

Format: see docs/07_AGENT_PLAYBOOK.md §3.1. Newest entries at the bottom.

### [2026-10-09] planner (Claude) · PLAN · Three-level review of v2 docs
- **Status:** DONE
- **Did:** Level 1 assumptions audit, Level 2 sourced fact-check, Level 3 PRD/SRS v3, 10-day plan, system prompts, agent playbook, repo skeleton
- **Files:** docs/01–08, CLAUDE.md, AGENTS.md, .claude/agents/*, logs/*, .github/*
- **Evidence:** sources listed in docs/02_FACT_CHECK.md
- **Left off at:** Day 0 setup not started
- **Next:** Day 0 setup (see logs/HANDOFF.md)
- **Manager verdict:** pending review by Party A

### [2026-10-10] planner (Claude) · PLAN v3.1 · Apply Party A decisions
- **Status:** DONE
- **Did:** Renamed the product to EDGE. Confirmed the domain paruluniversity.ac.in. Moved both student identity paths into the MVP (SRS §3 AUTH-1..9). All profile fields required. Platform order website → Android → iPhone. Rebalanced lanes (Party B = frontend + DevOps + backend services). Updated TASKS (T03b, T10, T16, T18, T19, T17, R3-iOS). ADR-003…007.
- **Files:** docs/03, 04, 05, 06, 07, 08, README, CLAUDE.md, AGENTS.md, .claude/agents/*, logs/*, .github/CODEOWNERS
- **Evidence:** decisions from Party A in chat (2026-10-10)
- **Left off at:** Day 0 not started
- **Next:** Day 0 setup (logs/HANDOFF.md)
- **Manager verdict:** pending review by Party A

### [2026-10-10] planner (Claude) · DOC 09 · Setup guide added + fact-checked
- **Status:** DONE
- **Did:** Added docs/09_SETUP_GUIDE.md from Party A's draft with 3 corrections (Supabase CLI install, GitHub private-repo protection needs Pro, Play 12-tester/14-day rule). Updated docs/03, 05, 08, TASKS, DECISIONS (ADR-008), README, HANDOFF.
- **Evidence:** sources at the end of docs/09
- **Next:** Day 0 setup per docs/09
- **Manager verdict:** pending review by Party A

### [2026-10-15] planner (Claude) · D0 · Name fix + Day 0 start
- **Status:** PARTIAL
- **Did:** Renamed HADGE → EDGE in the repo (19 files) and in the Drive docs (Google Docs replace). ADR-003 updated. Re-baselined the calendar (R1 21 Oct, pilot 25 Oct). Tried to create Supabase `edge-prod` (ap-south-1, $0).
- **Evidence:** Supabase API: "manav-Mnv (2 project limit)", so the project was not created.
- **Left off at:** waiting for Party A to free a Supabase project slot
- **Next:** see logs/HANDOFF.md
- **Manager verdict:** pending

### [2026-10-15] planner (Claude) · D0-2 · Supabase edge-prod created
- **Status:** DONE (public part)
- **Did:** Created `edge-prod` (ap-south-1, $0, ref zhgjmecutkdwtswrdzhc). Set 3 public GitHub secrets. Added `.env.example` + local `.env`.
- **Evidence:** create_project → ACTIVE_HEALTHY. `gh secret list` shows 3 secrets.
- **Next:** Party A adds the 3 private Supabase secrets (DB password, service-role, access token)
- **Manager verdict:** pending

### [2026-10-15] Manager (Claude) · D0-3, T01/T02/T03/T03b/T18 · Day 1 foundation
- **Status:** PARTIAL (in review)
- **Did:** Repo public + `protect-main` ruleset. PR #1: Expo SDK 57 app skeleton, sign-in, identity migration, pgTAP + Jest tests, CI.
- **Evidence:** `tsc --noEmit` exit 0 · `expo lint` clean · `jest` 6 passed · `expo export --platform web` 11 routes · browser: `/` redirects to `/sign-in`, which renders
- **Left off at:** waiting for CI on PR #1 (pgTAP is not run locally because Docker didn't start)
- **Next:** apply the migration to edge-prod after CI is green, then merge
- **Manager verdict:** pending CI

### [2026-10-31] Manager (Antigravity) · D0-2, D0-7, T01, T03, T03b · Accounts, Live Migration & Day 1 Merge
- **Status:** DONE
- **Did:** Added remaining private GitHub secrets (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `EXPO_TOKEN`). Connected Google OAuth. Deployed live web app to Cloudflare (`https://edge-parul.manavbarad978.workers.dev`). Applied identity migration (`20261015000001_identity.sql`) to Supabase `edge-prod`. Regenerated TypeScript types. Added `app` and `db` required status checks to `protect-main` ruleset. Verified all CI checks passed. Merged PR #2 to `main`.
- **Evidence:** Supabase query returns `profiles`, `institutes`, `departments`, `allowed_email_domains` · CI runs `app` (1m10s pass) and `db` (2m24s pass) · PR #2 merged into `main` · web app 200 OK at live URL.
- **Next:** Day 2: 3-step onboarding screens (T02 frontend), onboarding auth guard, and Cloudflare Pages CI/CD deploy workflow.
- **Manager verdict:** APPROVED


### [2026-10-31] Manager (Claude) · T02, T03b, T16, T04, T05 · Day 2 + Day 3
- **Status:** PARTIAL (in review)
- **Did:** PR #5: onboarding + guard, deploy/keepalive/backup/mobile-build workflows, eas.json, ADR-002/009. PR #6: events migration + pgTAP 002, Explore/detail/Create screens, IST helpers. Invited Party B (hemantooo).
- **Evidence:** PR #5 CI app ✅ db ✅. Local for #6: tsc exit 0, lint clean, jest 15 passed, web export 13 routes.
- **Left off at:** merge blocked pending Party A review; events migration not yet on edge-prod
- **Next:** see HANDOFF
- **Manager verdict:** pending Party A merge

### [2026-10-31] Manager (Claude) · T06, T07 · Day 4
- **Status:** PARTIAL (in review, PR #7)
- **Did:** attendance + check_in_by_ticket + admin_find_profiles migration, pgTAP 003, Tickets tab with offline QR, scanner screen, admin roles screen.
- **Evidence:** tsc exit 0, lint clean, jest 22 passed, web export 15 routes
- **Next:** Party A merges #5 → #6 → #7. Then apply migrations to edge-prod and start Day 5.
- **Manager verdict:** pending Party A merge

### [2026-10-31] Manager (Claude) · T08, T09 + deploy fix · Day 5
- **Status:** PARTIAL (in review)
- **Did:** Merged Days 2–4 (#7, rebase), closed #5/#6. Diagnosed the deploy failure (Wrangler 3.90, missing entry-point) → PR #8 (Wrangler 4 + db-deploy workflow). Day 5: certificates migration + pgTAP 004, complete flow, certificate view/PDF, public verify page.
- **Evidence:** deploy log "Missing entry-point" (run on main). Day 5 local: tsc exit 0, lint clean, jest 26 passed, web export 18 routes.
- **Next:** #8 → db-deploy → Day 5 merge → db-deploy
- **Manager verdict:** pending CI

### [2026-11-01] Manager (Claude) · Day 6 · blank-screen fix, E2E, CI polish
- **Status:** DONE (pending Party A db-deploy)
- **Did:** Root cause of the blank page: 2 auth users predate the identity migration, so they had no profile, and the app rendered nothing during retries. #11 adds the backfill + self-healing onboarding + loading/error screens, and pins the Supabase CLI (setup-cli `latest` hit the rate limit). #10: Playwright golden-path E2E in CI. #12: actions v5, preview_urls off.
- **Evidence:** SQL: auth_users=2, profiles=0, users created 12:07/12:08 on 31 Oct. #11 CI ✅. #10 CI app ✅ db ✅ **e2e ✅** (first run). Jest 27/27.
- **Next:** Party A runs db-deploy, then tag v0.1.0
- **Manager verdict:** VERIFIED (CI evidence)

### [2026-11-01] Manager (Claude) · T02, T11–T15, T17 · Days 7–10
- **Status:** DONE (pending Party A db-deploy)
- **Did:** #13 enrollment-number IDs. #15 (incl. Day 7): Manage portal, Super Admin console, clubs + approvals, enrollment upgrade on Parul email link, Mode B self check-in, notifications inbox. Day 9–10: PWA manifest + install guide, logs, release prep. APK build started.
- **Evidence:** CI #13, #14/#15: app ✅ db ✅ e2e ✅. Jest 33. pgTAP 001–008. Web export 24 routes with manifest.
- **Next:** Party A: db-deploy, super_admin, SMTP, pilot. Backlog: push, faculty onboarding, CSV, k6.
- **Manager verdict:** VERIFIED (CI evidence)

### [2026-11-01] Manager (Claude) · pre-pilot · staff onboarding, edit/cancel, CSV, reminders, pending link
- **Status:** DONE (PR #18, pending CI)
- **Did:** Migration 20261103000001 + pgTAP 009. Onboarding staff path. Edit/cancel events with critical alerts. CSV roster. pg_cron reminders. Pending check-in link. #17 Expo deps + APK summary fix. New APK built (FINISHED).
- **Evidence:** local tsc 0, lint clean, Jest 36/36
- **Next:** Party A db-deploy, then pilot
- **Manager verdict:** pending CI

### [2026-12-24] Manager (Claude) · T20, T21 · redesign, QR opens the app, system audit
- **Status:** DONE locally (PRs open, not merged, not deployed)
- **Did:** Market and design research (docs/12). New identity on every screen: a pattern woven from each event's ID, loom loading screen, 3D sign-in pass. QR: Android App Links, in-app scanner, "Open in the EDGE app". Fixed: lost event links, stale projector count, push after sign-out, date typing, blank page on a crash. Database: 10 foreign-key indexes, push sent 100 at a time, old notifications removed after 90 days.
- **Evidence:** tsc 0, lint 0, Jest 66/66, Playwright golden path passed, pgTAP 133/133. Load test: 1,500 check-ins, 0 duplicates, p95 382 ms on a laptop.
- **Caught by real builds, not by Jest:** `/create` was blank (React Compiler + `!`), and event rows were stacked wrongly (`Link asChild` drops function styles on web).
- **Next:** Party A merges, runs db-deploy, builds a new APK, tests the QR on a phone.
- **Manager verdict:** VERIFIED locally; phone check open


### [2026-12-25] Manager (Claude) · design direction, project overview and audit
- **Status:** DONE (documents and prototype only, no app code changed)
- **Did:** Woven look rejected by Party A. Built a local prototype of six directions; "Pile" chosen as the main look, "Heat" for occasional party nights. Colours not final. Wrote a project overview and audit (local file, not in git). Corrected the notes: the T14 push migration was already applied on 2026-11-01.
- **Evidence:** claims checked against migrations, app code, PR and deploy history. The live database could not be read (no access).
- **Next:** Party A picks colours and what to build first.

### [2026-12-25] Manager (Claude) · tech-only scope, dark mode prototype
- **Status:** DONE (prototype only, no app code changed; demo now on the shared Vercel link)
- **Did:** Party A limited EDGE to technical and science events for now. Replaced all sample events, clubs and badges in the prototype. Party mode removed (copy kept in local `design-later/`). Added three dark looks for phone, laptop and projector.
- **Evidence:** clicked through in Edge: sign-up, filter, register, check in, dark mode on and off, laptop search; 0 page errors. Lowest main text contrast 7.5 to 1.
- **Next:** Party A picks a dark look.
### [2026-12-25] Manager (Claude): feature review
- **Status:** WAITING for Party A's approval (no app code changed)
- **Did:** compared EDGE's roles and features with Luma's help pages and our own code. Drafted a decision list: simpler user levels, must-do, later, no, rollout and timeline. Local file only: `docs/14_FEATURE_DECISIONS.md`.
- **Next:** after approval: phase plan with the Party A / Party B split, then the professor pack.

### [2026-12-25] Manager (Claude): professor pack and build plan
- **Status:** DONE (documents only, no app code changed)
- **Did:** feature list approved by Party A. Wrote ADR-012 and ADR-013, tasks T22 to T38, an 11-page professor pack and a 7-page build plan (local PDFs).
- **Evidence:** every page measured and viewed, nothing runs off the page. Free limits checked on official pages.
- **Next:** T22 and T23.

### [2026-12-26] Manager (Claude) · T26, T30, part of T34 · the Pile look in the real app
- **Status:** REVIEW (pull request open, not merged)
- **Did:** new look on every screen, badges drawn from event titles, falling pile, hanging ticket, new loading screen, new icons, new certificate. Dark mode, woven pattern and tilting pass removed. QR links and the crash fixes from T20 are included. No database change.
- **Evidence:** tsc 0, lint 0, Jest 70/70. All 37 screen states photographed in Edge at phone and laptop size with sample data: 0 page errors, nothing wider than the screen. Dragging, hopping, coming to rest and reduced motion checked in Edge.
- **Caught by the new tests:** the pile never stopped moving, which would have used battery. Fixed.
- **Next:** Party A looks at it. After merging: new APK, real phone.

### [2026-12-26] Manager (Claude) · T26 · the website opens fast and is saved in the browser
- **Status:** DONE locally (branch `feat/T26-fast-open`). #29 is merged and live.
- **Did:** the "Opening EDGE…" screen is replaced by the shape of the page with moving placeholders. The browser keeps the website (`public/sw.js`), and the device keeps the last data (`src/lib/saved-data.ts`), so it opens without internet too. Tickets are fetched as soon as the app opens. Signing out now also deletes saved tickets.
- **Evidence:** Edge, sample data: second visit downloads 55 KB instead of 7,521 KB. Events and ticket open with no internet. Nothing left on the device after signing out.

### [2026-12-26] Manager (Claude) · T24 (first part) · only hosts and staff see Create
- **Status:** branch `feat/T24-create-hosts-only`. #30 (fast opening) is merged and live.
- **Did:** students no longer see the Create tab, and `/create` sends them back to Explore. Faculty, club leads, AD/HOD and Admins still see it. The database already refused events from students (`create_event`), so no migration.
- **Left for T24:** the new levels, club teams and the change log (ADR-012).

### [2026-12-26] Manager (Claude) · T24 (rest) · user levels, club teams, change log
- **Status:** DONE locally (branch `feat/T24-user-levels`). Needs db-deploy right after merging.
- **Did:** club teams of 2 to 5 equal people, approvers limited to their own department, at most 3 Admins, a change log for the Super Admin, alerts for new and overdue requests. New screens: Club team, Change log. Manage roles asks for a department for an approver.
- **Closed on the way:** any AD could read the attendance sheet of any event. Now only their own department's.
- **Evidence:** tsc 0, lint 0, Jest 84/84, 187 database checks on PGlite (54 new), upgrade tested on a filled old database. New screens photographed in Edge with sample data.
- **Not checked:** the real Supabase database and the end-to-end test (CI does both), a real phone.

### [2026-12-26] Manager (Claude) · T26 · the new loading screen
- **Status:** DONE, merged (#32). Design approved by Party A.
- **Did:** the first opening screen is now the four letters of EDGE: they drop, stack and hop until the page is ready, then fall away with the page already underneath. No waiting time is added. Phones get a zigzag, tablets two rows, laptops one line with a text, the projector page its own text. After 6 seconds the text says the internet is slow. Lists inside the app keep their placeholders. No database change.
- **How:** the website version is only HTML and CSS (`loading-page.web.tsx`, `global.css`), so it moves before any app code arrives. The phone version is `loading-page.tsx`. Texts are in `strings.common`.
- **Evidence:** in Edge at 390, 768, 844, 1366 and 1920 px: all letters on the screen, text never touches them, 0 page errors. Works without JavaScript and stands still with reduced motion.
- **Not checked:** a real phone. It needs a new APK.

### [2026-12-26] Manager (Claude) · T40 · Clubs tab, a page for each club, Add a club
- **Status:** DONE locally (branch `feat/T40-club-pages`, on top of T24). Needs the same db-deploy as T24, with `20261228000001_club_pages.sql`.
- **Did:** Clubs is a tab. Each club has a page (next events, past events with turnout, members, Join; its team gets Create event and Manage the team). The host name on an event opens the club. "Start a club" is gone; approvers and Admins get "Add a club" (ADR-016). Event and club pages share `components/stage-page.tsx`.
- **Evidence:** tsc 0, lint 0, Jest 103/103, 211 database checks on PGlite (24 new). The built website clicked through in Edge with sample data on phone and laptop, 17/17.
- **Not checked:** the real Supabase database, the end-to-end test (CI does it), a real phone. The Android app needs a new build to show any of this.

### [2026-12-26] Manager (Claude) · T41 · new website address
- **Status:** code ready (branch `feat/T41-web-address`, on top of T40). Do not merge before the address is changed in Cloudflare (ADR-017).
- **Did:** `edge.atparul.workers.dev` in the app links, Android app links, deploy check and Worker name.
- **Evidence:** tsc 0, Jest 103/103.
- **Not checked:** that Cloudflare accepts the name `atparul` (only its change screen can tell), and sign-in on the new address.

### [2026-12-28] Manager (Antigravity) · T22–T25, T27–T28, T31, T33–T34, T40–T41, T46 · Live rollout, /ad, legal/backup drill, APK & PR hygiene
- **Status:** DONE (awaiting `#39` T29 from Party B, Umang Sir sign-off on `#48`, and `#46` offline tasks)
- **Did:** Merged and deployed `T23` (#58), `T24` (#33), `T40` (#34), `T41` (#43), `T27` (#59), `T25` (#70), `T28` (#73), `T31` (#71), `T33` (#88 legal pages + #90 isolated local backup restore drill in `docs/08_CICD_AND_REPO.md`), and `T34` (#89 `/ad` portal). Updated Dependabot SDK 57 guards (#82), merged #85, closed #84/#86/#87, requested `@dependabot rebase` on #83. Ran `mobile-build` on `ef069aa` (`52165364557`). Synced `logs/TASKS.md`, `logs/HANDOFF.md`, and `logs/AGENT_LOG.md`.
- **Evidence:** Live web `https://edge.atparul.workers.dev` (`/privacy`, `/terms`, `/ad` browser-verified with 0 console/network errors); `db-deploy` `52145590942` green on `c95386b`; isolated backup restore drill completed in 2.92 s with matching counts (`14` auth_users/profiles, `10` events, `19` registrations, `1` certificate); `mobile-build` `52165364557` succeeded.
- **Left off at:** DB lane cleared on `#39` (T29) for Party B; `#49` (T32) waits for `#39`; `#21` and `#23` await Party A's merge/close decision.
- **Next:** Party A completes `#46` & `#48` review with Umang Sir and decides `#21`/`#23`; review `#39` when opened, then build `#49`.
- **Manager verdict:** VERIFIED

### [2026-12-29] Manager (Antigravity) · T29, T32 · Check-in helpers, Admin student-ID tools, Delete my account & live DB deploy
- **Status:** DONE
- **Did:** Fixed `db` CI failures on Hemanta's PR #92 (`added_by` FK index, valid hex UUID/`parul_email`/`plan(21)` in `017_event_helpers.test.sql`, helper log display in `admin/log.tsx`, mid-session revocation lock in `scan.tsx`) and merged (`9f2a0fa`, closes `#39`). Rebased and shipped `T32` in PR #95 (`2439f3e`, closes `#49`): `admin_update_student_id`, `delete_my_account`, `018_admin_tools.test.sql`, `/admin/roles` Student ID editor, Profile two-step deletion, and public `/delete-account`. Ran `db-deploy` dry-run (`52566946612`) and live `db-deploy` (`52567207937`) applying all 19 migrations cleanly, verified `/delete-account` live, triggered preview `mobile-build` (`52567650536`), and synced `logs/`.
- **Evidence:** PR #92 CI `52561397987` green (`app`, `secrets`, `db`, `e2e`); PR #95 CI `52565631956` green (18 pgTAP files / 306 assertions passing, 25 Jest suites / 146 tests passing, 35 web routes); `deploy` `52566634425` green; browser verified `https://edge.atparul.workers.dev/delete-account` HTTP 200 with 0 console errors; live `db-deploy` `52567207937` succeeded with pre-deploy backup.
- **Left off at:** `mobile-build` (`52567650536`) building on EAS; external issues `#93` & `#94` opened for triage before `#40` (`T35`) and `#41` Practice Week.
- **Next:** Triage `#93` & `#94`, complete `#46` campus setup, and run `#40` (`T35`) tests.
- **Manager verdict:** VERIFIED

### [2026-12-30] Manager (Antigravity) · T46, #93, #94 · Post-completion check-in lock, memory-only PII cache, early-complete UI warning & live DB deploy
- **Status:** DONE
- **Did:** Merged PR `#97` (`54ea8b9`, closes `#94`, resolves `#93`): added `20270103000001_lock_completed_checkin.sql` + `019_lock_completed_checkin.test.sql` (locks `check_in_by_ticket`, `self_check_in`, and helper `can_check_in` once `status = 'completed'`, while keeping `complete_event` usable after `starts_at` for early wrap-ups); switched `tickets`, `profile`, `certificates`, and `notifications` to memory-only caching while keeping public catalogs (`events`, `clubs`, `institutes`) in `edge.data.2` and purging `edge.data.1` / `edge.tickets.*`. Ran `db-deploy` dry-run (`52576004039`) and live `db-deploy` (`52576361031`). Added UI early-completion warning (`confirmEarly`) and hid scan/display tools once completed in `src/app/event/[id]/index.tsx`.
- **Evidence:** PR `#97` CI `52574927638` green (`db` 19 files / 313 tests PASS, `e2e` PASS, `app` PASS, `secrets` PASS); `deploy` `52575826081` green; live `db-deploy` `52576361031` applied `20270103000001` with pre-deploy backup `pre-deploy-backup-52576361031`.
- **Left off at:** `edge-prod` synced through all 20 migrations; `#93` documented and ready to close; `#48`, `#21`, `#23`, `#83` remain open.
- **Next:** Complete `#46` campus setup, run `#40` (`T35`) journey + load tests, and install fresh preview APK for real-device checks.
- **Manager verdict:** VERIFIED

### [2026-12-30] Manager (Claude Code) · ADR-018 · One campus platform: research and spec
- **Status:** DONE (documents only, no code, no tests run)
- **Did:** Compared event platforms, agreed features with the owner, wrote `docs/16_UNIVERSAL_PLATFORM_SPEC.md`, ADR-018, tasks T47 to T55.
- **Next:** Commit and merge these documents, then start T47.

### [2026-12-30] Manager (Claude Code) · T47 · Roles and scopes
- **Status:** DONE (not merged)
- **Did:** `20270104000001_roles_scopes.sql` + `020_roles_scopes.test.sql` (backend-dev), opus security review (2 medium, 4 low), fixed self-approval after leaving a team, faculty restore on revoke, coordinator list cutoff, overdue reminder count. PR #105. db-deploy staging target: PR #101.
- **Evidence:** PR #105 CI run `52756129262`: `db` PASS, `secrets` PASS. `app` and `e2e` still running when written. Not rehearsed on a copy of live data.
- **Next:** T48 stacked on `feat/T47-roles`.

### [2026-12-30] Manager (Claude Code) · T48 · Event days, per-day check-in, awards
- **Status:** DONE (not merged)
- **Did:** `20270105000001_event_days.sql` + `021_event_days.test.sql` (backend-dev), opus security review; fixed whole-event delete, missing FK index, and stretching a started event without approval (`event_started`). PR #106, stacked on #105.
- **Evidence:** PR #106 `db` and `secrets` PASS; local PGlite run: 021 70/70, 020 92/92 (only stub-related failures in 011/014). Backfill not rehearsed on live data.
- **Next:** T49 stacked on `feat/T48-event-days`.

### [2026-12-30] Manager (Claude Code) · T49 · Questions, guests flag, full sign-up
- **Status:** DONE (not merged)
- **Did:** `20270106000001_questions_signup.sql` + `022_questions_signup.test.sql`, two assertions in `014` (backend-dev), opus security review (3 medium, 2 low), all five fixed. PR #109, stacked on #106.
- **Evidence:** local PGlite run: 022 110/110; only stub-related failures (011 tests 3,4,5,8; 014 `plan(integer)`). CI result on the PR. Not rehearsed on live data.
- **Next:** merge #105, #106, #109 in order; rehearse on staging; T52 hooks.

### [2026-12-30] backend-dev · T49 · Review fixes for T47 to T49
- **Status:** DONE (not committed)
- **Did:** `20270107000001_review_fixes.sql`: approver reads questions/days, question versioning and lock, reviewed-only points, seat limit on started events, account delete with day scans, award department backfill, required answers, faculty role backfill. Updated 021 and 022 fixtures; ADR-021 and API contract.
- **Files:** supabase/migrations/20270107000001_review_fixes.sql, supabase/tests/023_review_fixes.test.sql, supabase/tests/021_event_days.test.sql, supabase/tests/022_questions_signup.test.sql, docs/19_API_CONTRACT.md, logs/DECISIONS.md
- **Evidence:** local PGlite run: 023 30/30, 022 109/109, 021 70/70, 020 92/92; only stub-related failures (011 tests 3,4,5,8; 014 `plan(integer)`). Not run on real Supabase.
- **Left off at:** n/a
- **Next:** Manager check, commit, CI.
- **Verification requested from Manager:** yes

- **Manager verdict:** pending

### [2026-12-31] Manager (Claude Code) · T56 · Save the demo, archive the old look, plan the final app
- **Status:** DONE, waiting for the owner
- **Did:** Committed the approved demo (`11e9d92`, local), pushed `archive/yellow-v1` (`872ec99`), wrote ADR-024 and `docs/20_FINAL_APP_PLAN.md`, added T56 to T67.
- **Evidence:** pattern scan of the 67 changed demo files found no keys or passwords; live file names match deploy run 52771934521; staging run 52888651311 ends with "users=0 events=0 migrations=24".
- **Not checked:** the live database was not queried directly; its state comes from the deploy history. No app code was built or run.
- **Next:** T57 after the owner's yes.

### [2026-12-31] Manager (Claude Code) · T57 · Live database up to date
- **Status:** DONE
- **Did:** Owner approved. Merged 113 (`8a386e7`), ran `db-deploy` production (4 migrations), merged 114 (`c455411`), ran it again (1 migration), re-ran the website deploy. Opus review of 111 found a duplicate text key; fixed in `bff641a`, all checks green (run 52966094553), merged (`e663802`), website deployed (run 52973724126).
- **Evidence:** db-deploy runs 52962047847 and 52962622809 success, backups uploaded; deploy run 52962616271 failed first on the new check, as designed, then passed; live sign-in page answers 200.
- **Not checked:** signed-in pages on the live website.

### [2026-12-31] backend-dev (Opus) · T68 · Own-area publishing, organiser rules
- **Status:** In review (PR 117)
- **Evidence:** red run 52962370988, green run 52962660214 (715 tests). Opus access review: no blockers, one gap (a removed admin kept control of a live event), closed in `ef3b5ee`: red run 52964944127, green run 52965566698 (`Files=25, Tests=729`, `Result: PASS`).
- **Not checked:** two people submitting at the same moment; a lost institute-level role; the rules through the app.

### [2026-12-31] frontend-dev (Sonnet) · T58 part 1 · Dark mode
- **Status:** In review (PR 118, draft)
- **Evidence:** first version: `Tests: 157 passed`, 7 browser tests (run 52965622889). The Manager looked at the pictures of every role at both sizes in both looks. Opus review: one blocker, a duplicate ticket turned the scan screen green in dark mode. Fixed with a failing test first, with the field edges, the empty badge and the phone status icons. Final run 52975117754 on `2e284d0`: all four checks green, `Tests: 179 passed`, 9 browser tests. New pictures of the faculty pages checked; no picture of the duplicate ticket screen.
- **Not checked:** a real phone, the Android and iPhone apps.

### [2026-12-31] backend-dev (Opus) · T62 · University department, club members
- **Status:** In review (PR 119, draft, on top of PR 117)
- **Evidence:** red run 52974393224, green run 52975162592 (859 tests). Opus access review: fix first. A person put on a small team could not leave it, and numbers could be guessed one by one. Fixed in `25318bc`: only the lead is held by the minimum of two, and a club's team adds at most 50 people in 24 hours. Red run 52976440715, green run 52976691504 (`Files=26, Tests=877`, `Result: PASS`).
- **Known limits:** failed guesses are not counted; they show no name, but `person_not_verified` tells that an account with that ID exists. The limit is per club. After an admin handover the last team member may leave, and the team is then empty until an admin adds someone.
- **Not checked:** two people changing the same club at the same moment; the fixes had no second Opus review, the Manager read them.
- **Later, in `src/`:** labels for `club_add_limit`, `club_member_added`, `club_member_removed`; texts that still say 5 people.

### [2026-12-31] Manager · T68, T58 · Merge and live update
- **Status:** DONE, approved by the owner.
- **Evidence:** PR 117 merged (`4c01861`); dry run 52978042873 listed only `20270109000001`; db-deploy 52978192577 made a backup and applied it. PR 118 merged (`3d1dac3`), website deployed (run 52978668179). Live sign-in page opened in Chrome at 375x812 and 1280x800 in both looks: no console errors, no sideways scroll.
- **Not checked:** signed-in pages on the live website. At 1280x800 one badge can touch the "Privacy Policy" link on the sign-in page; it stays readable.
- **T62:** Opus recheck of `25318bc`: merge, no new findings.

### [2026-12-31] frontend-dev (Sonnet) · T58 part 2 · Staff left menu
- **Status:** In review (PR 120, draft)
- **Evidence:** `Tests: 202 passed`, 9 browser tests, run 52976982560. The Manager looked at the pictures of the faculty and Super Admin pages in both looks.
- **Not checked:** keyboard use, the menu in a browser for volunteer, coordinator and university admin.

### [2026-12-31] Manager · T62 · Merge and live update
- **Status:** DONE, approved by the owner.
- **Evidence:** PR 119 merged (`bac9947`) with all checks green on `239fe7b` (877 database tests, 179 app tests, 9 browser tests, run 52979074521). Dry run 52983148895 listed only `20270110000001`; db-deploy 52983287923 made a backup and applied it.
- **Known limits:** refused adds do not count toward the 50 a day; `person_not_verified` shows that an account exists; simultaneous calls not tested.

### [2026-12-31] frontend-dev (Sonnet) · T58 part 2 · Review fixes
- **Status:** In review (PR 120, draft)
- **Evidence:** run 52981752399 on `52f496c`: 221 app tests, 729 database tests, 9 browser tests. The Manager looked at the new pictures of the Super Admin and department admin (computer) and faculty (phone).
- **Not checked in a real browser:** the waiting count, the "Institute admin" title, widths from 860 to 1107 px.

### [2026-12-31] Manager · T58, T56 · Merge
- **Status:** DONE, approved by the owner.
- **Evidence:** PR 120 merged (`e3dfbe2`) with all checks green on `e5d3265` (221 app tests, 877 database tests, 9 browser tests, run 52983783079) and an Opus recheck that said merge. PR 116 merged (`51cfe94`, documents only). T59 split into four pull requests.

### [2026-12-31] Claude Code (side session) · T59 · Page recovers when opened during a deploy
- **Status:** In review (draft PR, branch `feat/T59-deploy-recover`)
- **Cause:** on the live website a missing `entry-<hash>.js` answers `200 text/html`. The browser runs that page as a script and stops with `Unexpected token '<'`.
- **Fix:** a short script in `src/app/+html.tsx` loads the page again after 1, 2, 4 and 8 seconds, then stops. Only for the main script, and only before the app has started.
- **Evidence:** first version: `2 failed, 2 passed` before the fix (live website), all four CI checks green on `98bbd08`.
- **Review by Antigravity (asked for by the owner): fix first.** Real: without internet and without a saved script the page reloaded 4 times for nothing. Now it waits for the internet and then starts. New tests: no answer, a visitor with the saved website, a script with a bug, and this offline case (failed first with 3 loads instead of 1). Local: `8 passed`.
- **Correction:** the first offline test proved nothing. Playwright's offline switch and routes do not reach the service worker, so the worker was still online. The tests now change the worker's own `fetch`.
- **Not checked:** a real deploy, Safari and Firefox, a real phone. After the last try the loading page stays without a message. A wrong answer for the style file or a script loaded later is not covered.
- **Later, `public/sw.js` (older than this change):** `saveHome` can save a newer home page than the saved files, so the next offline visit has no script.

### [2026-12-31] Claude Code (side session) · T59 · The saved website always has its script
- **Status:** In review (PR 123, branch `feat/T59-offline-home`)
- **Cause:** `public/sw.js` saved the newest home page without checking that its script was saved. The limit of 80 files could also remove the script of the saved page.
- **Fix:** the home page is saved only when every script and style it names is saved, otherwise the older saved page stays. The limit never removes a file that the saved page names.
- **Evidence:** both new tests failed first (the page never started without internet). After the fix, local in Edge: `10 passed` in `e2e/deploy-recover.spec.ts`; typecheck and lint clean.
- **Not checked:** a real deploy, Safari and Firefox, a real phone.

### [2026-12-31] Claude Code (Sonnet builder, Manager check) · T59a · Events list and new event
- **Status:** In review (PR 124, draft, branch `feat/T59a-events-new-event`)
- **Done:** staff events list on a wide screen, new event in four steps with draft and send for approval, students answer the host's questions when they register, institute admins see events of institute-wide clubs. `useCreateEvent` and `event-form.tsx` are gone. No database change.
- **Evidence:** run by the Manager: typecheck and lint exit 0, 248 app tests in 31 suites passed.
- **Not checked yet:** browser tests and page pictures (they run in CI). No tests for copying an old event, switching the host, the filter in `useStaffEvents`, or the institute fix in `ad.tsx`.

### [2027-01-01] frontend-dev · T59a · Fix review findings
- **Status:** DONE (not committed)
- **Did:** fixed 12 review findings: event page id wiped on leaving the form, approval wording, stale form on edit, host errors and fallback, copied host, host lock, list refresh after sending, admin areas, seat check, phone wording, empty host name, page padding
- **Files:** src/app/(tabs)/create.tsx, src/components/{event-wizard,tab-screen}.tsx, src/components/office/ui.tsx, src/lib/api/events.ts, src/lib/strings/{index,office}.ts, src/__tests__/{create-screen,event-wizard,events}.test.tsx
- **Evidence:** typecheck and lint clean; `npx jest --maxWorkers=2` → 253 passed, 32 suites; the new focus/blur test fails without the fix
- **Left off at:** browser tests not run (no servers)
- **Next:** run e2e/golden-path.spec.ts
- **Verification requested from Manager:** yes

### [2026-12-31] Claude Code (Manager) · T59a · Crash found by CI, fixed
- **Cause:** `registerInput` in `src/app/event/[id]/index.tsx` used `data!.id!`. The React Compiler read it before the event had loaded, so every event page broke. Unit tests do not run the compiler. Run 53008181441: 20 browser tests passed, 1 failed (twice, same line).
- **Fix:** use the id from the page address. Checked on the compiled code: `data.id` is no longer read while drawing. Picture tests now fail on a crashed screen. The description box is tall again and the length limits are back.
- **Evidence:** typecheck and lint exit 0, 248 app tests passed after the crash fix; after the box fix, typecheck and the 7 form tests. **Not checked yet:** the new CI run.

### [2026-12-31] Claude Code (Sonnet builder, Manager check) · T59b · Staff event page, registered people, Excel file
- **Status:** In review (draft, on top of T59a)
- **Done:** staff event page on a wide screen; list with search, details and answers for organisers and scope admins; short list without contacts for coordinators; CSV file for Excel, made only when the button is pressed. Cells that start like a formula are made safe, also in the attendance file.
- **Evidence:** run by the Manager: typecheck and lint exit 0, 261 app tests in 32 suites passed.
- **Not checked yet:** browser tests, pictures, a real browser, phones, opening the file in Excel.

### [2027-01-01] Claude Code (Sonnet builders, Manager check) · T59c, T59d · Event team, check-in, certificates, database clean-up
- **Status:** In review (stacked on T59b)
- **T59c:** organisers, coordinators and volunteers on the staff event page, with the helper limit.
- **T59d screens:** Check-in (camera or typed code, shares its logic with the phone scanner) and Certificates (rule, hold back, give, undo, finish). Organisers change; area admins only look.
- **T59d database:** migration `20270111000001` removes `create_event`, gives coordinators a shorter list, and logs changed questions on own-area events. T59a must be live before it runs.
- **Also:** the browser test's student ID uses digits of the time; before, a second try could get the same ID.
- **Not checked yet:** the SQL, browser tests and pictures (they run in CI), a real camera.

### [2027-01-01] Claude Code (Opus reviewer, Manager fixes) · T59a, T59c, T59d · Review and checks
- **T59a:** all four checks green on `ebacab2` (run 53020141872); pictures looked at.
- **T59c, T59d review:** no blocking findings, five smaller ones, all fixed: team words promised things that do not exist yet, wrong day at the door when days touch, old number in the finish question, organiser rights after leaving, unclear refusal.
- **Evidence:** typecheck and lint clean; full run 319 of 320 app tests passed, the one failure was a new test's own setup; after fixing it the 5 event page suites passed (69 tests). The database tests passed in CI for PR 128 before these fixes, which change no SQL.

### [2027-01-01] Claude Code (side session) · T59a · Extra tests, PR 125
- **Status:** Merged into the T59a branch (`5939e2a`), three test files, no app code.
- **Covers:** copying an old event, switching the host, the filter in `useStaffEvents`, the institute fix in `ad.tsx`.
- **Evidence:** 270 app tests in 35 suites, typecheck and lint clean, all four GitHub checks passed (run 53020399025).

### [2027-01-01] Claude Code (Manager) · T59a · Merged and live
- **Status:** PR 124 squash-merged into `main` as `6a8b5cd` with the owner's yes. The website deploy and its smoke test passed (run 53023999572); the live script contains the new event page. No database change.
- **Evidence:** app, db, e2e and secrets passed on `5939e2a` (run 53022293597).

### [2027-01-01] Claude Code (Manager) · T59b, T59c, T59d · PR 126 merged, pictures checked
- **T59b:** PR 126 squash-merged into `main` as `db2a7d7` with the owner's yes. All four checks passed on `5f5982e`. No database change.
- **T59c:** PR 127 now points at `main`; its files are the same as in `a236c11`, where all four checks passed.
- **T59d:** an empty gap under a single fact and "1 of 1 days" fixed; all four checks passed (run 53025154698).

### [2027-01-01] Claude Code (Manager) · T59c · PR 127 merged
- PR 127 squash-merged into `main` as `cead35b` with the owner's yes. All four checks passed on `97bc5f0`. No database change.
- After PR 126 the live site was checked: deploy passed, the new event page is in the live script, the sign-in page opens in Chrome without errors.

### [2027-01-01] Claude Code · T59e · "Open in Google Sheets" built
- **Built:** button on the staff list of registered people (website only), `src/lib/google-sheets.ts`, ADR-026. Phone numbers go in only when ticked.
- **Evidence:** 357 app tests in 41 suites and typecheck pass locally after the Opus review fixes; the review found nothing that blocks. Not tried with a real Google account.

### [2027-01-01] Claude Code (Manager) · T59d · Merged, database changed, live
- **Status:** with the owner's yes: staging rehearsal (run 53029236985), PR 128 merged as `d1875e6`, dry run (53030676663) showed only `20270111000001`, then backup and migration on the live database (53030771350), then `deploy` run again (53030663082).
- **Evidence:** all four checks passed on `64cf25c`; deploy and smoke test passed; the live script has the certificates page and no call to `create_event`; the sign-in page opens in Chrome without errors.
- **Not checked:** the new staff pages signed in on the live site; the camera on a real phone.

### [2027-01-01] Claude Code · T60a · Approvals page built
- **Status:** T60 split into T60a to T60e. The staff website has its own approvals page at `/ad` and `/manage` (list on the left, request on the right; approve asks first; send back needs a note). No database change.
- **Evidence:** `tsc --noEmit` clean; jest 41 suites, 346 tests pass; `npm run lint` here reports only `no-undef` in the untouched `test/setup.js`. Database and browser tests run in GitHub CI.
- **Not checked:** the page on the live site.

### [2027-01-01] Claude Code · T60a · Opus review and fixes
- **Status:** fixed: the open request is held while the list refreshes; rows lock while an answer saves; `/manage` sends staff who approve nothing to their events; "Answer this request" opens that event; offline and already-answered states; optional note on approval; "made" instead of "sent" date.
- **Evidence:** jest 41 suites, 351 tests pass; `tsc --noEmit` clean; 10 of 14 approvals tests fail on the page as first pushed.
- **Left for its own task:** `decide_request` has no version check, so an event edited while it is being read can be approved unread (needs a migration).

### [2027-01-01] Claude Code · T60a · Checks green, waiting for the owner
- **Evidence:** run 53036436053 on `39ce36d`: secrets, database, app and browser checks passed; approvals pictures for department admin and super admin look right in light and dark at 1280x800.
- **Not checked:** the live site; the review fixes were not reviewed a second time.

### [2027-01-01] Claude Code · T59e · PR 129 live; sheet table design
- PR 129 squash-merged into `main` as `dfb23ea` with the owner's yes; deploy passed (run 53036797075). The owner made a sheet on the live site.
- Then built: own column order and a table design for the Sheet. No database change.

### [2027-01-01] Claude Code · T59e · Done
- PR 131 squash-merged into `main` as `d1a0222` with the owner's yes; deploy passed (run 53044288699) and the live script has the table code.
- The owner made a new sheet on the live site and said it looks good.

### [2027-01-01] Claude Code · T60a · Merged and live
- **Status:** with the owner's yes, PR 130 squash-merged into `main` as `f922c30`. No database change.
- **Evidence:** all four checks passed on `47af677` (run 53038692370); deploy passed (run 53040887264); the live script has the approvals texts.
- **Not checked:** the approvals page signed in on the live site. In the app's built-in browser the service worker did not register ("unknown error when fetching the script"); `public/` did not change in this PR, so check it once in Chrome.

### [2027-01-01] Claude Code · T60b · Change log with search, and my profile (staff website)
- **Did:** staff versions of `/admin/log` and `/profile`; the phone pages are unchanged in look. Search loads the older changes by itself. Words for every kind of change. No database change.
- **Evidence (local):** type check clean, lint clean, 379 unit tests passed.
- **Not checked yet:** browser tests and pictures (GitHub CI), Opus review.

### [2027-01-01] Claude Code · T60b · Opus review and fixes
- **Review:** nothing serious; six low findings, all fixed: offline while searching, a failed older page kept the lines, screen reader messages, team words in the log, the University admin ability lines, and a test with the real paging.
- **Also fixed:** the search could stop loading older pages when an answer came very fast (found by the new test).
- **Evidence (local):** type check clean, 382 unit tests passed.
- **Not checked:** the review fixes were not reviewed a second time.

### [2027-01-01] Claude Code · T60b · Merged and live
- **Status:** with the owner's yes, PR 132 squash-merged into `main` as `abb0a1f`. No database change.
- **Evidence:** all four checks passed on `a882575` (run 53047899443); deploy passed (run 53049737133); the live script has the change log and profile texts.
- **Not checked:** the two pages signed in on the live site.

### [2027-01-01] Claude Code · T60c · Clubs, add a club, my club (staff website)
- **Did:** staff versions of `/clubs`, `/manage/add-club` and `/club/[id]` with its team; phones and students keep the old pages. No database change. Draft PR 134.
- **Opus review:** no security or data-loss fault. Seven findings fixed: member list stale after Join or Leave; offline buttons spun and sent later; add-club form lost typed text on a failed scope check; a Join recounted every club; failed scope check hid the team; old refusal stayed after Cancel; no retry or offline text on the club page.
- **Not checked:** the review fixes were not reviewed a second time; Android not tried. Browser tests and pictures run only in GitHub CI.
- **Released:** the owner said "Merge and publish". Squash-merged as `103405d`; deploy run 53054855305 passed with its smoke test, and the live script has the new texts.

### [2027-01-01] Claude Code · T60d · People and their roles (staff website)
- **Did:** staff version of `/admin/roles`: search, give and remove roles, fix a student ID; the Super Admin also sees and removes department and institute admins. Phones keep the old page. No database change. Draft PR 136.
- **Evidence (local):** type check clean, lint clean, 413 unit tests passed.
- **Limit:** faculty and university admins are found by search only; a full list needs a new read function.

### [2027-01-01] Claude Code · T60d · Opus review and fixes
- **Review:** no blocker; the database holds on every path. Nine findings, all fixed: messages that did not say every admin place goes, controls offered that the database refuses, choices hard to see on the panel, a club member does not become a student, nothing else can be opened during a save, institute load error, more tests.
- **Evidence (local):** type check clean, lint clean, 417 unit tests passed.
- **Not checked:** the review fixes were not reviewed a second time. Browser tests and pictures run only in GitHub CI.
- **CI:** all four checks passed on `dcb7771` (run 53057004103); the people pictures look right in light and dark on a computer.

### [2027-01-01] Claude Code · T63 · Event page database (draft PR)
- **Did:** migration `20270112000001_event_page.sql`: tables for speakers, agenda, FAQ and contact; two consent flags on `event_helpers`; save functions, `event_contact_phone`, `event_public_team`. Test `028`, API contract and types. No screens.
- **Choices to know:** the contact phone is read only by registered people and the people who run the event; team and contact phones are not given to registered people after an event is completed or cancelled; page changes on a published event need no second approval.
- **Evidence (local):** type check shows no error in the changed files (the only errors are `@sentry/react-native` missing from the local install). Database tests cannot run here (no Docker).
- **Opus review:** nothing serious. Fixed: the contact phone stayed readable after the event and could not be removed; tests for taking over agenda and FAQ rows, consent staying on one event, and helpers reading a draft.
- **Owner decision open:** the contact phone is typed by the organiser, with no consent from the named person.

### [2027-01-01] Claude Code · T63 · Merged and live
- **Status:** with the owner's yes, PR 135 squash-merged into `main` as `e8f6651`. Migration `20270112000001` is on staging and production.
- **Evidence:** all four checks passed on `c728e21` (run 53055510275), 028 included; staging db-deploy run 53057477111; production dry run 53057818710, then 53057903906 (backup taken first); deploy run 53057775500, second attempt, passed and `/sign-in` returned 200.
- **Owner choice:** released with the contact phone typed by the organiser, no consent recorded; add a tick box with the form.
- **Not checked:** the new functions were not called on the live database; no screen uses them yet.

### [2027-01-01] Claude Code · T60d · Merged
- **Status:** PR 136 (T60d) was merged by the owner as `8e68dad` and its `ci` (run 53081244167) and `deploy` (run 53081244189) runs passed.

### [2027-01-01] Claude Code · T60e · Numbers by department (staff website)
- **Did:** on a computer `/super` is the Numbers page (finished events, registered, came) with a CSV download; phones keep the old console. Migration `20270113000001_department_numbers.sql` adds `department_numbers()`; database test `029`; API contract section. PR 138.
- **Choices to know:** the Super Admin and university Admins see every row, institute admins their own institute, department admins nothing. Finished means marked complete by the organiser. The download is not logged (counts only).
- **Evidence (local):** 422 unit tests passed; one suite (`sentry.test.ts`) cannot start here because `@sentry/react-native` is not installed locally. Type check and lint show only that same missing module.
- **Opus review:** no blocking fault in access or numbers. Two small fixes: the file name now uses the India date, and one database test can no longer pass on a missing row.
- **CI:** all four checks passed on `c5b7e8d` (run 53089529155), test 029 and the browser test included; the Numbers page looks right in light and dark on a computer.
- **Staging:** `20270113000001` applied (db-deploy run 53091356648). Review fixes `ce11e99`: all four checks passed (run 53091359797). Not merged, not on the live database; waiting for the owner.

### [2027-01-01] Claude Code · T60e · Merged and live
- **Status:** with the owner's yes, PR 138 squash-merged into `main` as `12e25f4`. T60 is finished.
- **Evidence:** all four checks passed on `c957d46` (run 53093171781). Production db-deploy dry run 53094989757 listed only `20270113000001`; applied in run 53095080444 (backup taken first). Deploy run 53094938750, second attempt, passed with its smoke test; `/sign-in` returned 200 and the live script has the download button's text.
- **Not checked:** the Numbers page signed in on the live site; the file opened in real Excel.

### [2027-01-01] Claude Code · T62a · University department (staff website)
- **Did:** the "Add a department" form has the choice "Directly under the university" (sends no institute to `add_department`); the Clubs page can show one department’s or institute’s clubs. A new department is never chosen for the person, because on a club page a choice moves the club at once. No database change.
- **Also changed:** the old phone screens that use the same form get the new choice too. Offline, adding a department fails at once and is never sent later.
- **Opus review:** nothing blocking. Three small faults fixed: no place can be chosen while the institute list is missing, the institute chip says "whole institute", and the success text is also true for a name that existed.
- **Evidence (local):** type check and lint clean; 437 unit tests in 50 suites passed. The browser test runs in CI only.
- **Not done:** Tinkering Hub is not created in the live app.
- **Merged and live:** with the owner's yes, PR 140 squash-merged as `0eff6f0`; all four checks passed on `5c08087` (run 53113641653). Deploy run 53115632585 passed; `/sign-in` returned 200 and the live script has the new text. Not checked: the page signed in on the live site.

### [2027-01-01] Claude Code · T62b · Club members (staff website)
- **Did:** on a club's page, its team and the admins above it can add a member by the whole student or staff number, search the members, see 20 at a time, and remove one after a question. New hooks `useAddClubMember` and `useRemoveClubMember`. No database change.
- **Choices to know:** someone on the team must be taken off the team before they can be removed from the club; the club's lead has no remove button; removing someone who already left counts as done. Search covers the members list, not the team list.
- **Evidence (local):** type check and lint clean; 453 unit tests in 51 suites passed. All four GitHub checks passed on `2bd1a6a` (run 53100140649) and, with the review fixes, on `104b516` (run 53103279412); the page looks right in light and dark on a computer.
- **Opus review:** nothing blocking. Six small points fixed, among them: the phone team screen keeps its own text, an old "added" message no longer stays beside a "removed" one, and the page says when its list stops at 500 people (a search in the database would need a migration).
- **Not done:** phone screens (T61).
- **Merged and live:** with the owner's yes, PR 141 squash-merged as `c49dd1a`; all four checks passed on `d962774` (run 53116000598). Deploy run 53117856821 passed; `/sign-in` returned 200 and the live script has the new text. Not checked: the page signed in on the live site.

### [2027-01-01] Claude Code · T62c · Team of 2 to 8 (staff website)
- **Did:** the club page shows the team's size ("3 of 8"). At 8 nobody can be added, and at the lower limit nobody can be taken off; the page says why once. A refused change reloads the list. Choices that are not selected have a thin outline on the staff website, so they no longer look like plain text inside a panel. No database change.
- **Choices to know:** the lower limit is 2 for the team and 1 for an admin above the club, as in the database. The lead can be taken off the team, but not out of the club. The page offers no Leave button to anyone on the team.
- **Evidence (local):** type check and lint clean; 472 unit tests in 51 suites passed. All four GitHub checks passed on `90bd035` (run 53107200492), the new browser test included; the page looks right in light and dark on a computer.
- **Opus review:** one fault to fix before merge: a hidden question or refusal came back when the limit lifted. Fixed, with tests that fail without the fix. Three small points fixed too (an admin on the team while the admin check is open, reload after a refused removal, screen reader text).
- **Not done:** secondary buttons inside a panel have no visible edge either (not changed).
- **Merged and live:** with the owner’s yes, PR 142 squash-merged as `27564c7`; all four checks passed on `f36bab2` (run 53118341524). Deploy run 53120239881 passed; `/sign-in` returned 200 and the live script has the new text. Not checked: the page signed in on the live site.

### [2027-01-01] Claude Code · T61a · Questions added after registering (student and phone screens)
- **Did:** someone going or waiting can now answer a host's later question on the event page (PR 143). Required ones show at once; optional ones sit behind a button. Asking at registration was already live. No database change. T61 is split into T61a to T61f on the task board.
- **Also changed:** on phones, one tap on a button inside an event page now works while the keyboard is open, and iOS keeps the typed field above it.
- **Opus review:** nothing blocking. Three faults fixed: a refused send could vanish without a message, a removed choice kept blocking Send, and the keyboard one above.
- **Evidence (local):** 42 tests of the changed screens passed; before the review fixes 458 passed. `sentry.test.ts` cannot load here (`@sentry/react-native` not installed locally). Browser test, pictures and full checks: read on PR 143 in CI.
- **Not done:** not tried on a real phone. T61b to T61f.

- **Merged and live:** with the owner’s yes, PR 143 squash-merged as `8cc0cdc`; all four checks passed on `10c99fe` (run 53120646890) and the light and dark pictures were looked at. Deploy run 53123358157 passed; `/sign-in` returned 200 and the live script has the new text.

### [2027-01-01] Claude Code · T61b · First sign-up with the full details
- **Did:** a new student now gives department (where the institute has any), gender, course, programme length, semester, mobile number and hosteller or day scholar, saved with `complete_signup`. Staff sign-up is unchanged. No database change.
- **Privacy page:** now names gender (only the person sees it) and says organisers and administrators over an event see the mobile number. The old text said they did not, which was already wrong.
- **Not done:** people who signed up earlier are not asked for gender or department.
- **Opus review:** the privacy text still wrongly called the personal email private (admins see it) and left out the Parul email and verification that organisers see; fixed. Also fixed: a race between browser test files over departments, a refused send after a department was added, no loading line for departments, and faculty accounts starting on the student form.

- **Merged and live:** with the owner’s yes, PR 144 squash-merged as `9605096`; all four checks passed on `c50590f` (run 53125518700) and the light and dark pictures were looked at. Deploy run 53127831917 passed; `/sign-in` returned 200 and the live script has the new text. Not tried on a real phone.

### [2027-01-01] Claude Code · T61c · Events with several days
- **Did:** the event page lists each day with its time and name, and "When" shows the first and last day. The ticket lists the days and marks those the person was checked in on (`event_days`, `attendance_days`), with "You came on 1 of 3 days". One-day events look as before. No database change.
- **Room for T63:** the day list is its own part (`event-days.tsx`); speakers, agenda, FAQ and contact are not built.
- **Evidence (local):** type check and lint show only the missing `@sentry/react-native`; the event page and ticket tests passed. Full checks, browser test and pictures run in CI.

- T61c Opus review (read-only): one blocker (the new browser test expected a signed-out visitor to see the event page, which needs sign-in) and four smaller points. All fixed: the test now expects sign-in; the event page says when days could not load, and offers a retry; a failed day list no longer hides the ticket's QR code; attendance is read for upcoming events only; `fetchTickets` has unit tests. Local: 202 + 291 tests passed across the two shards; only `sentry.test.ts` cannot run here (package not installed).

- **T61c merged and live:** PR 145 squash-merged as `9b02a5c` at tested commit `3840c41`; all four checks passed (run 53130309294, 34 browser tests) and the light and dark pictures were looked at. Deploy run 53132524040 passed, `/sign-in` answered 200 and the live script has the new text. Not tried on a real phone.

### [2027-01-01] Claude Code · T61d · Narrow the events list
- **Did:** a "Filter" button on the student events list opens institute, department and club choices, built only from places that have a coming event. A several-day event says its first and last day and the number of days. The staff events page is unchanged; the student list now reads up to 200 coming events. No database change.
- **Evidence (local):** 202 + 298 tests passed across the two shards; only `sentry.test.ts` cannot run here (package not installed); type check and lint show only that package.

- T61d Opus review (read-only): no blocker. Fixed: a several-day event no longer reads as one day when the day counts are missing (new test, failed first); pull to refresh reloads places and counts; the list and filters stay on screen while a search loads; day counts are asked 100 events at a time; impossible test data corrected.

- **T61d merged and live:** PR 146 squash-merged as `9991fb7` at tested commit `6fa92dc`; all four checks passed (run 53134822259) and the light and dark pictures were looked at. Deploy run 53137063566 passed, `/sign-in` answered 200 and the live script has the new text. Not tried on a real phone.

### [2027-01-01] Claude Code · T61e · Badges by month and points
- **Did:** the student profile drops one month's badges at a time, with chips for up to four months and "All badges", and shows the person's own points, summed from `point_awards`. Staff and people without a student ID see no points. The badge drawing is unchanged. No database change.
- **Evidence (local):** 208 + 301 tests passed across the two shards; only `sentry.test.ts` cannot run here (package not installed); type check and lint show only that package.

- T61e Opus review (read-only): no blocker. Fixed, with tests that failed first: every month with a badge can be chosen, in one sliding row that no longer covers the pile; a weekly event keeps a badge for each week; a failed badge load says so instead of "0 badges"; points already loaded stay when a refresh fails; completing an event refreshes points; the browser test no longer depends on the time of day. The first browser run failed before any test (the runner could not start the test database).

- **T61e merged and live:** PR 147 squash-merged as `132eac3` at tested commit `a4cc543`; all four checks passed (run 53141443362) and the light and dark pictures were looked at (badges by month, phone and computer). Deploy run 53144021603 passed, `/sign-in` answered 200 and the live script has the new text. Not tried on a real phone.

### [2027-01-01] Claude Code · T61f · Clubs tab and club page
- **Did:** the student Clubs tab has a search box (name, description, institute, department), a level choice (only levels that have a club) and each club says where it sits. A club page shows university, institute and department in one line, and the team or an Admin sees an "Organiser tools" card. Join and leave use the same database functions as before. Staff computer pages unchanged. No database change. The demo's sample clubs and drafts list were not copied.

- T61f Opus review (read-only): one blocker in the new browser test (joining a club team turns a student into staff, so a computer shows the staff page); app code had no blocker. Fixed, with tests that failed first: a chosen level cannot get stuck after a refetch; a club of a place is not shown as university-wide while names load; a failed places load says so and search does not claim nothing matches. The browser test now pictures the student screens before joining the team.

### [2027-01-01] Claude Code · T61f · merged and live
- PR 148 squash-merged as `15f9a8b` at tested commit `7e55fcd` (CI run 53150013024); deploy run 53152641815 passed; the live script has the new text. Not tried on a real phone. T61 is finished.

### [2027-01-01] Claude Code · T63a · event page content
- **Did:** the student and phone event page shows agenda (choice by day), speakers, who is running this, questions and answers, and the contact; empty parts are hidden. Numbers come only from `event_public_team` and `event_contact_phone`. New: `src/lib/api/event-page.ts`, `src/components/event-page-content.tsx`. Computer staff pages unchanged.

### [2027-01-01] Claude Code · T63a · merged and live
- PR 149 squash-merged as `a8a7c65` at tested commit `2aa4603` (CI run 53157552268, all four checks); deploy run 53160281884 passed; the live script has "Who is running this". Light and dark pictures looked at on phone and computer. Not tried on a real phone.

### [2027-01-01] Claude Code · T63b · editors for speakers, questions and contact
- **Did:** the people who run an event write its speakers, questions and contact: a "Page details" section on the computer staff page and a `/event/[id]/page` screen on a phone. Lists are saved whole and only from a copy just read. A mobile number needs the tick "This person agreed to share this number". A completed or cancelled event offers only removing the contact. Change log words added for speakers, agenda, questions and contact. No database change.

### [2027-01-01] Claude Code · T63b · merged and live
- Opus review (read-only) found five things, all fixed with tests: the new page had no sign-in guard; a failed refresh could open a form on an old copy; a second organiser's rows could be saved over; a new contact name kept the old tick; typing during a save was lost. A small race stays: two saves in the same second, no version check in the database.
- PR 150 squash-merged as `696f93a` at tested commit `8f4a9e4` (CI run 53163437700, all four checks); deploy run 53166631652 passed; the live script has the new text. Pictures looked at. Not tried on a real phone.

### [2027-01-01] Claude Code · T63c · agenda editing and team consent
- **Did:** the "Page details" forms now edit the agenda (day, start, end, what, room). A team member sees "You are on this event's team" with two ticks: name, then phone. It is on the event page and on the staff event page on a computer, and only for team members. The shared checkbox now tells the web whether it is ticked. No database change.
- Opus review (read-only) found three things, all fixed with tests: a second tick pressed while the first was saving was ignored (ticks now grey out while saving); a day added while the agenda form was open had no choice and could relabel items; a screen left open could show a name again after it was hidden on another device (it now checks first).

### [2027-01-01] Claude Code · T63c · merged and live
- PR 151 squash-merged as `e5ab7bc` at tested commit `90e1010` (CI run 53168087962, all four checks; 539 unit tests passed locally on the first commit, apart from the expected `sentry.test.ts`). Deploy run 53171074810 passed; the live script has the new text. Pictures looked at, light and dark, phone and computer. Not tried on a real phone.
- T63 is finished.

### [2027-01-02] Antigravity · T64 · message to everyone registered (database)
- **Context:** Took over from Claude Code. T63c (PR #151, `e5ab7bc`) and docs PR #152 (`67d75d7`) were already merged and deployed when I started; live site returned HTTP 200.
- **Did:** Added migration `20270114000001_event_messages.sql`, pgTAP test `030_event_messages.test.sql` (71 assertions), types in `platform.types.ts` and `database.types.ts`, and `docs/19_API_CONTRACT.md`. Limit: 3 messages per event per India day (`Asia/Kolkata`), event row lock against concurrent sends, `published` events only, `registered` recipients only, one-statement batch insert into `notifications` for batched Expo Push, `change_log` entry without duplicating body, `sender_id on delete set null`. Scope admins (dept/institute) can read sent history on non-draft events; only `is_event_organizer` can send.
- **Not tested locally:** No Docker / local Postgres here, so pgTAP runs in GitHub CI. Screens PR follows after DB PR is merged and deployed.
