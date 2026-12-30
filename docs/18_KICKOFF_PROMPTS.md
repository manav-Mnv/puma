# Kickoff prompts for the three tools

Each tool works in **its own folder** (its own clone or git worktree). Two tools in one folder will overwrite each other.

## Claude Code (database)

```text
/work
You own supabase/, docs/ and logs/. Read AGENTS.md, logs/HANDOFF.md, docs/16 and docs/17.
Do T47 (roles and scopes), then T48 (event days, per-day check-in, awards table), then T49 (questions, guests flag, full first sign-up fields including gender).
One branch and pull request per task, with database tests. Keep the old database functions working for the old APK.
Before the app and screens need them, write each function's name, inputs and outputs in docs/19_API_CONTRACT.md.
Also let db-deploy target the staging project.
Use parallel subagents for independent work: cheap models for code search and test runs, a mid model for building, the strongest model for planning, security review and final checks. Never two writers on the same files.
```

## Antigravity (screens)

```text
You own src/app/ and src/components/. Read AGENTS.md, logs/HANDOFF.md, docs/16 and docs/17.
Do T50 and T51. Start with five screens using sample data: Events, Event page, My passes, Manage, and the first sign-up screen. Leaderboards come after 24 January.
The phone app stays uncluttered: browse, register, pass, scan, certificates, profile. Organiser and admin screens are for the web.
Reuse src/constants/theme.ts. Make it work first; polish later.
Do not edit supabase/ or src/lib/api/. Connect real data only when docs/19_API_CONTRACT.md names the function.
One branch and pull request per screen group. Use parallel agents, with fast models for simple screens and the strongest model for design and review.
```

## Codex (data layer, tests, review)

```text
You own src/lib/api/, src/__tests__/ and e2e/. Read AGENTS.md, logs/HANDOFF.md, docs/16 and docs/17.
Do T52: typed hooks for the functions in docs/19_API_CONTRACT.md, and journey tests for sign-up, event registration with questions, approval and per-day scanning.
Review every pull request from Claude Code and Antigravity, and report real bugs and access-rule holes.
Do not edit supabase/ or src/app/. Never claim a test passes without showing its output.
One branch and pull request per task. Use parallel agents, with fast models for search and test runs and the strongest model for review.
```
