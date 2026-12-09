# Report

## Defects addressed

- Added test harness (Vitest, Playwright config, tsconfig.test.json)
- Added unit tests for crypto, auth, store, merge, password reset, integration
- Implemented merge module, mailer, password reset
- Code splitting via routes.ts and lazy loading
- Audit artifacts populated

## Coverage work in this pass

- `src/lib/backend/supabase.ts`: 15% → 97.91% statements. Tested with an
  in-memory fake of `@supabase/supabase-js` (`src/lib/backend/supabase.test.ts`):
  boot/pull/push, debounced `markDirty`, sign-in/sign-up error paths, snapshot
  adoption with credential re-keying, staleness guards, malformed payloads and
  provider exceptions.
- New focused suites for previously thin data modules:
  `exercises.test.ts` (100%), `routines.test.ts` (100%), `workouts.test.ts` (100%),
  `community.test.ts` (99.39%).
- Shared fixtures in `src/test/factory.ts`.
- Coverage thresholds restored from 60/60 to **80 statements / 70 branches**;
  actual coverage is **88.81% statements, 85.6% branches, 94.13% functions**
  across 13 test files / 79 tests.

## Mutation audit

`npm run audit:mutation` (`scripts/mutation-audit.mjs`) sabotages one behaviour at
a time, runs the focused suite and restores the file. 18 mutations attempted:
**17 killed, 1 equivalent, 0 survived**. Per-mutation results are in
`artifacts/audit/mutation-checks.md`.

## Files added

See git status (untracked files).

## Bundle sizes

- Baseline: entry 932.05 kB raw / 253.94 kB gzip
- Final: entry 130.08 kB raw / 40.20 kB gzip; initial closure 211.46 kB gzip

## Decisions

- The Supabase adapter is tested against an in-memory SDK fake because the
  environment is offline and has no credentials; Vite bakes `import.meta.env` at
  startup, so the test config supplies placeholder URL/key and `src/test/setup.ts`
  installs the fake so no test can reach the network.
- `audit:tests` privileged-key scan excludes `supabase/functions` (the Edge
  Function legitimately needs an elevated key).

## Discrepancies

See `artifacts/audit/discrepancies.md`. Notable finding: `cloud.boot()` lets a
failing session lookup reject instead of reporting `status = 'error'`.

## Limitations

- Docker-dependent tests not run (Docker unavailable).
- Snapshot-level replication only; no real Supabase project or RLS coverage.
- Outbox stands in for real email when Supabase unconfigured.
- `e2e` was not run in this pass.
