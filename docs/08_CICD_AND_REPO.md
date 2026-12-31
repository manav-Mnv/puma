# CI/CD, Environments and Repo Standards

The workflow YAML gets written on **Day 1** (tasks D0-2/T03b). **Owner: Party B** (DevOps lane), or the `release-manager` agent in solo mode. This doc is the spec that work follows.

## Environments
| Env | Supabase | Web | Mobile | Trigger |
|---|---|---|---|---|
| **local** | `supabase start` (Docker) | `npx expo start --web` | Expo Go / dev build | developer |
| **preview** | local DB inside CI (ephemeral) | Cloudflare Pages preview URL per PR | EAS Update channel `preview` | every PR |
| **production** | Supabase cloud project (free, Mumbai region) | Cloudflare Pages prod | EAS Update channel `production` + APK | merge to `main` (+ manual approval for DB) |

> With only 2 free Supabase projects, use **prod + a local DB in CI** rather than a cloud staging project. Keep the second free slot for an emergency restore.

## Pipelines (GitHub Actions)
| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR, push | install (cached) → typecheck → lint → unit tests → `supabase start` + `db reset` + **RLS/RPC tests** → RLS-enabled check → web export build → Playwright smoke |
| `deploy.yml` | push to `main` | gate: CI green → Cloudflare Pages deploy → `eas update --channel production` → smoke against the prod URL |
| `db-deploy.yml` | **manual only** (`workflow_dispatch`), runs only if `github.actor == 'manav-Mnv'` | backup → `supabase db push` to the chosen `target` (`staging` by default, or `production`) → RLS smoke. Staging needs the secrets `SUPABASE_STAGING_PROJECT_REF` and `SUPABASE_STAGING_DB_PASSWORD`, under the same Supabase account as production. This replaces Environment "required reviewers", which aren't available for private repos on our plan (see docs/09 Part 7). |
| `mobile-build.yml` | tag `v*` or manual | `eas build -p android --profile production` (APK/AAB). iOS only when Apple is funded. |
| `keepalive.yml` | cron daily | a lightweight query to Supabase so the free project never pauses |
| `backup.yml` | cron weekly + manual | `pg_dump` → encrypted artifact (30-day retention). Monthly restore drill into a local DB. |
| `loadtest.yml` | manual | k6 against `self_check_in` (1,000 VUs / 60 s), with thresholds that fail the run |

## Secrets (GitHub → Settings → Secrets, never in the repo)
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `EXPO_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SENTRY_AUTH_TOKEN`, `BACKUP_ENCRYPTION_KEY`.
The client gets only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

## Repo standards
- **Branch protection on `main`:** PR required, CI green, 1 approval (Party A is code owner), linear history, no force-push. ⚠️ On a private repo this needs **GitHub Pro** (free with the Student Developer Pack) or a public repo.
- **Commits:** Conventional Commits with the task ID, e.g. `feat(checkin): idempotent check_in_by_ticket (T07)`.
- **PRs:** use the template, under 400 lines, screenshots for UI, test output pasted.
- **Releases:** semver tags, with release notes generated from commits.
- **What NOT to commit:** `.env*` (except `.env.example`), `node_modules`, build outputs, `logs/*.local.md`, DB dumps, keystores, `*.p8`/`*.p12`, `CLAUDE.local.md`.
- **Dependabot** weekly for npm + GitHub Actions.

## Release checklist (release-manager)
1. CI is green on `main`. All R-tasks in TASKS.md are **Verified**.
2. Backup taken right before `db push`.
3. Deploy, then run the smoke test on the prod URL.
4. Tag, write release notes, and update HANDOFF + AGENT_LOG.
5. Rollback: revert the commit → redeploy web + `eas update --republish` of the previous group. Roll the DB forward with a fix migration (never edit applied migrations).

## Backup restore drill (verified 2026-12-28, T33)
Monthly restore test against a **local, isolated** Supabase Postgres container (never live `edge-prod`):

1. **Download & decrypt** the latest `edge-backup-<run_id>` artifact (unpacked to `backup/roles.sql`, `backup/schema.sql`, `backup/data.sql`). On Windows PowerShell, read the key via `Read-Host -AsSecureString` into `$env:KEY` (Git's `mingw64\bin\openssl.exe` interactive TTY ignores pasted input) and clear `$env:KEY` immediately:
   ```powershell
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in edge-backup.tgz.enc -out backup.tgz -pass env:KEY
   tar -xzf backup.tgz
   ```
2. **Start a clean, offline Postgres 17 instance** using a separate `project_id` (`edgerestoretest`) so local dev data stays untouched, initialized via `supabase db start --workdir restore-test` and then isolated with `--network none` and `-c listen_addresses=''` (Unix socket only, host port `54322` unreachable).
3. **Restore in order** (`roles.sql` → `schema.sql` → `data.sql`):
   ```powershell
   docker cp backup supabase_db_edgerestoretest:/tmp/backup
   docker exec supabase_db_edgerestoretest psql -U postgres -d postgres -f /tmp/backup/roles.sql
   docker exec supabase_db_edgerestoretest psql -U postgres -d postgres -f /tmp/backup/schema.sql
   docker exec supabase_db_edgerestoretest psql -U postgres -d postgres -f /tmp/backup/data.sql
   ```
   - **Time taken (`2026-12-28` drill):** **`2.92 s`** (`TotalSeconds: 2.916`) for all three files.
   - **Expected harmless messages:** `roles.sql` warns on `supabase_admin` / `log_min_messages`; `data.sql` skips newer Supabase Cloud internal columns/tables in `auth.*` (`custom_oauth_providers`, `one_time_tokens`, `saml_providers`) and `storage.*` (`bucket_lifecycle_states`, `buckets_vectors`, `lifecycle_abandoned_artifacts`, `vector_indexes`). `public.*` and `auth.users` restored with zero errors.
4. **Verify counts** across `auth.users`, `public.profiles`, `public.events`, `public.registrations`, and `public.certificates` against live `edge-prod` SQL Editor (all 5 matched 100%).
5. **Clean up immediately** (`docker rm -f`, `docker volume rm`, `docker network rm`, delete all decrypted files and `.zip` because `data.sql` contains student phone numbers). Never share decrypted backups or rows with AI.
