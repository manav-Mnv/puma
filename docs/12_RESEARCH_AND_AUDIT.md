# 12: Market research, design direction and system audit

**Date:** 24 December 2026. EDGE is the product name. "Puma" is only the code name of the repo.
Everything under "Measured" was run on a local copy of the real database schema. Nothing here was run against production.

## 1. What was looked at, and what for

| Looked at | Looking for |
|---|---|
| Luma, Partiful, Eventbrite, TickPick comparisons | What people praise and complain about |
| KonfHub, Townscript, Unstop | What Indian colleges already pay for |
| A US student survey and a failed campus events app | Why campus event apps are not used |
| Material 3 Expressive, loading-screen studies | What makes an app easy for ages 18 to 24 |
| Patola weaving from Patan, Gujarat | A look that belongs to this place |
| Splinter, pgTAP, Hi.Events, pretix | Open-source ways to test a database and run a door |
| Our own 10 migrations, every screen, CI and scheduled jobs | Bugs, slow spots, gaps |

## 2. Market

- **Design wins attention, discovery wins use.** Luma is praised for its look, Partiful for being free and playful, Eventbrite for discovery ([Luma vs Partiful](https://help.luma.com/p/luma-vs-partiful), [Luma vs Eventbrite](https://help.luma.com/p/luma-vs-eventbrite), [Ticket Fairy](https://www.ticketfairy.com/compare/ticketing/luma-vs-partiful)). These pages are written by companies in the market, so read them as claims.
- **Students miss events because they don't hear about them.** In one US survey, 60% wanted an events calendar and 42% wanted credit or rewards for going ([Inside Higher Ed](https://www.insidehighered.com/news/student-success/college-experience/2024/11/27/using-tech-tools-college-student-campus)). These are US students, not ours.
- **The real risk is an empty app.** Harvard's Ventfull closed after too few people used it ([The Crimson](https://www.thecrimson.com/flyby/article/2016/2/7/ventfull-obituary/)).
- **Indian tools charge per ticket**, 3.75% + GST at KonfHub and 6% + GST at Townscript, by [KonfHub's own comparison](https://blog.konfhub.com/konfhub-vs-townscript).

**EDGE's own edge:** none of the pages read describe *verified attendance that turns into a certificate anyone can check*. For a student that is the reward for showing up. It is also free, and it knows who is a verified Parul student.

## 3. Design direction: every event gets its own cloth

Patola is a double-ikat silk from Patan, Gujarat. The threads are dyed before weaving, so the pattern only appears on the loom ([Incredible India](https://incredibleindia.gov.in/en/gujarat/patan-patola), [Wikipedia](https://en.wikipedia.org/wiki/Patola_sari)). Its stepped, grid-like shapes are close to pixels, and to a QR code.

- **One bold idea.** Each event's ID weaves a unique pattern. It is the cover, the ticket and the check-in moment. Each certificate weaves its own border from its serial number, and the verify page shows the same border to compare. No organizer has to find a photo, and there is no image to store.
- **Loading screen.** A loom weaves the E, thread by thread. The well-used part is a moving logo. The less-used part is that it makes something instead of spinning, and that thing is ours. It does not measure progress. With "reduce motion" on, it stands still.
- **Sign-in.** An EDGE pass floats in 3D. Drag it, or move the mouse, and it turns.
- **Everything else is quiet.** One typeface (Anek Latin, by the Indian foundry Ek Type), plain lists, labels on every icon.
- **Phone conventions kept.** The tab bar is the system's own on iPhone and Android.

Evidence used: Google's study of expressive design found people spotted key buttons faster, and that removing text labels made things worse ([Google Design](https://design.google/library/expressive-material-design-google-research)). It is Google's research on Google's design system. On loading, [Nielsen Norman Group](https://nngroup.com/articles/skeleton-screens/) advises skeletons for page loads, while [a Viget test](https://viget.com/articles/a-bone-to-pick-with-skeleton-screens) found spinners felt shorter. So the evidence is mixed: lists use skeletons, and only full-screen waits use the loom.

No meaning is claimed for any patola colour or motif, because no reliable source for one was found.

## 4. The QR that opened the website

**Cause.** The projector QR is a normal web link, and nothing told Android that the app owns it. The website had no ownership file (it answered with the home page), and the app declared no links. The app also had no scanner for students.

**Fix, three layers:**
1. **App links.** The site publishes `/.well-known/assetlinks.json` with the app's signing fingerprint, and the app claims `/checkin`, `/event` and `/verify`. The phone's camera then opens EDGE directly ([Expo guide](https://docs.expo.dev/linking/android-app-links/)).
2. **Scan to check in**, a scanner inside the app. It accepts only EDGE codes.
3. **Open in the EDGE app**, a button on the website for Android phones that still land there.

It starts working only after the website is deployed **and** a new APK is installed. iPhone needs the same thing from Apple, which needs the paid Apple account.

## 5. Bugs found and fixed

| Bug | Effect |
|---|---|
| Shared event links were lost at sign-in | A friend's link ended on Explore, not the event |
| The checked-in count never refreshed | The projector showed a stale number all event |
| Signing out left the phone registered for push | The next person on that phone got the last student's alerts |
| Typed dates and times | Easy to get wrong; a garba night ending at 1 am was refused. Now pickers |
| A crash left a blank page | Now there is a message and a way back |
| Cancelling an event sent one push request per student | See below |

**Not tested yet:** the redesign has not run on a real phone or an emulator. The Android code bundles, but the QR opening the app can only be proven with a new APK and the live website.

## 6. Database and system design

**Measured** on a laptop with 5,000 students, 200 events and 50,750 registrations, through the real API, 50 requests at once:

| Check | Result |
|---|---|
| App tests (Jest) | 66 of 66 |
| Full journey in a real browser (Playwright): sign up, create, register, check in, certificate, verify | Passed |
| Database tests (pgTAP) | 120 of 120 before changes, 133 of 133 after |
| 1,000 students check in, 500 scan twice | 1,000 rows, **0 duplicates**, 95% within 382 ms (target 1,500) |
| Open Explore, 1,000 times | 95% within 1,001 ms |
| Search, 500 times | 95% within 832 ms |
| Cancel a 1,000-person event | **1,000 push requests before, 10 after** |
| Row-level security | On for all 11 tables |
| Functions open to signed-out visitors | 2, both intended (event count, certificate check) |
| Supabase advisor ([Splinter](https://github.com/supabase/splinter) rules) | No errors. 10 foreign keys had no index: fixed |

A laptop is not Supabase's free server, and campus Wi-Fi is slower than localhost. Treat the times as proof that the design has no bottleneck, not as a promise.

**Sound, keep it:** rules live in the database, one unique constraint makes double check-in impossible, tickets use random codes, certificates are snapshots, sensitive columns are not readable.

**Left alone on purpose:** the advisor also lists `pg_net` in the public schema (Supabase manages it), two overlapping read policies on events (correct, slightly slower), and a table with no policy (`allowed_email_domains`, which is meant to be private).

## 7. What is still missing

**Before a real pilot**
1. Terms and Privacy pages. The app collects phone numbers and gender and asks for consent, but there is nothing to read.
2. Crash reporting. Sentry is planned but not connected.
3. A restore drill. Backups run, but nobody has proved one can be restored.
4. The real institute and course list.
5. Push delivery confirmed on a real phone.

**Soon after**
6. Seat limits and a waiting list. Any number can register today.
7. A record of who changed roles, events and approvals.
8. ADs see every request, not only their own department's.
9. Scanning tickets without internet. [pretix](https://pretix.eu/about/en/features/checkin) syncs scans later; ours needs a connection.
10. Feedback after an event.
11. Text search will need an index once there are thousands of events. It does not yet.

**Needs money:** iPhone app and iPhone links (Apple developer account).
