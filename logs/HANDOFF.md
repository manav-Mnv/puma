# HANDOFF (30 Dec)

## Done
- Merged: #100, #101, #105 (T47), #106 (T48), #109 (T49 + review fixes), #110. Local tests 608 pass (only known stubs: 011 ×5, 014).
- Opus review of #111, #102, #103, #104, #107, #108: only #104 OK. Findings in `logs/REVIEW_APP_PRS.md`.

## Waiting on the owner
- Merging to `main` auto-deploys the live website. Decide: gate samples / deploy database first / hold.
- db-deploy needs secrets `STAGING_SUPABASE_PROJECT_REF`, `STAGING_SUPABASE_DB_PASSWORD`. Never run yet. Live database is unchanged.
- ADR-021 is still "Proposed".

## Next
1. Antigravity fixes the review findings (it owns src/ and e2e/).
2. Claude re-reviews, then merges 111, 102, 103, 104, 107, 108 once the owner allows.
3. Staging rehearsal of migrations on a copy of live data.
4. Privacy page must list gender and organiser phone access.
