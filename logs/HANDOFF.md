# HANDOFF: resume point (overwrite at every stop)

**Updated:** 2026-12-24 · **By:** Claude (Manager) · **Phase:** redesign + QR fix + database hardening, waiting for Party A to merge

## Open pull requests, none merged
- `feat/T20-edge-design`: new look for every screen, QR opens the app, five bug fixes, research report (docs/12).
- `feat/T21-db-hardening`: 10 missing indexes, push alerts sent in batches, old notifications cleaned up. Needs **db-deploy** after merging.
- [#21](https://github.com/manav-Mnv/puma/pull/21) shorter ticket code and [#23](https://github.com/manav-Mnv/puma/pull/23) Expo Observe: older, on hold. Both touch files the redesign changed, so expect conflicts if they merge second.

## Party A, in this order
1. Merge T20. The website deploys by itself.
2. Check that https://edge-parul.manavbarad978.workers.dev/.well-known/assetlinks.json shows JSON, not the home page.
3. Merge T21, then run **db-deploy**. The push migration from T14 is also still waiting for it.
4. Run **mobile-build** and install the new APK. The old APK keeps opening the website.
5. On a real phone: scan the projector QR, and check that a push arrives.

## Not checked yet
- Nothing has run on a real phone or emulator since the redesign.
- Native push delivery, iPhone.

## Next (see docs/12 §7)
Terms and Privacy pages, Sentry, restore drill, real institute list, seat limits, change log for roles and approvals.

## Local testing notes
- `E2E_DB_CONTAINER=supabase_db_edge E2E_CHANNEL=msedge npx playwright test` runs the journey against local Supabase, without psql installed.
- React Compiler reads `x!.y` during render even inside a callback. Never use `!` on a value that can be null there; Jest does not catch it, only a real build does.
- `Link asChild` drops function styles on web. Give the child a plain style.
