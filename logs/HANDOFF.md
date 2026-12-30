# HANDOFF (30 Dec, Claude Code: rehearsal planning)

## State
- Merged: #100, #101, #105, #106, #109, #110. Nothing from T47 to T49 is in staging or production databases.
- Open: #111, #102, #103, #104, #107, #108 (Antigravity fixing). Review in PR #112 (`logs/REVIEW_APP_PRS.md`); only #104 was OK.
- Live website is safe today: since `54ea8b9` app code changed only on the event page and strings, with no new RPCs.

## Found
- GitHub secrets are `SUPABASE_STAGING_PROJECT_REF` / `SUPABASE_STAGING_DB_PASSWORD`, but `db-deploy.yml` reads `STAGING_SUPABASE_*`. Staging run would stop at the secrets check.

## Proposed, waiting for the owner's OK (nothing changed or run)
1. One PR: fix the two secret names in `db-deploy.yml`; in `deploy.yml` stop the web deploy when `supabase db push --dry-run` shows pending production migrations.
2. Staging rehearsal: (a) db-deploy dry run; (b) apply migrations up to `20270103000001` from a temporary branch; (c) load data (owner decrypts an existing pre-deploy backup; no production connection); (d) db-deploy the 4 new migrations from main; (e) check backfills and test every role on staging only; (f) wipe copied data.

## Next
- Antigravity reports: re-review with Opus, merge 111, 102, 103, 104, 107, 108 in order only if green and fixed; stop on any failure.
- ADR-021 still "Proposed". Privacy page must list gender and organiser phone access.

## Update (later 30 Dec)
- PR #113 open, not merged (web deploy gate, staging secret names).
- Staging dry run 52810792001 failed at link: Supabase token lacks access to the staging ref. Nothing applied.
- Opus re-review: OK 111, 102, 103 (104 OK earlier). HOLD 107 (failed load shows empty record and can be exported; wrong role labels), 108 (filters, counts, CSV cover only 50 rows or ignore filters).
- Do not merge 111/102/107/108 until production has 20270104 to 20270107. After squashing 102, update 107 from main (`src/lib/api/days.ts` conflicts).
- Dry run 52818029108 passed with the new token: staging is empty, all 24 migrations pending. Check the token also reaches edge-prod.

## Staging deploy plan (waiting for owner's yes)
1. Temp branch from #113 without the four 202701040000 to 0700 migrations; db-deploy staging (Sonnet).
2. Load data: owner decrypts a pre-deploy backup and loads it into staging.
3. db-deploy staging from the #113 branch: applies the four; Haiku reads the logs.
4. Haiku runs role tests (allowed and refused) for signed-out, guest, student, faculty, AD, scoped admin, super admin, club team, event admin, coordinator, volunteer; test users inside a rolled-back transaction.
5. Opus checks backfills and permission results. 6. Wipe copied data.
