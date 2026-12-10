# Checklist

- [x] `format:check` passes (whole repo, including `e2e/` and `playwright.config.ts`)
- [x] `tsc -b` passes
- [x] `npm test` passes — 35 files, 196 tests
- [x] Coverage thresholds 80 statements / 70 branches met — 85.36 / 85.05
- [x] `npm run build` passes
- [x] `size:check` passes — initial gzip 220220 bytes (limit 300 kB)
- [x] `surface:check` passes
- [x] `audit:tests` passes
- [x] `qrcode` is dynamically imported only and lives in its own lazy chunk
      (`assets/browser-*.js`), not in the entry bundle
- [x] Sabotage audit executed — 47 mutations, 46 killed, 1 equivalent, 0 survived
      (`mutation-checks.md`)
- [x] One sabotage entry exists for every feature in the brief
- [x] Playwright installed (Chromium headless shell 159)
- [x] `npm run e2e` passes — 11 browser flows
- [x] Generator flow covered: split generated, saved as routines, used to build a
      block that persists after reload
- [x] Transfer flow covered: real account gets a code (about 3,848 characters),
      QR image renders, code imports through the merge with no duplicate routines
      and no lost exercises
- [x] QR decode covered: `e2e/transfer-qr.spec.ts` reads the rendered canvas with
      `jsqr` and gets the exact code back
- [x] Limit shown to be scannable: a code within 200 characters of the
      4,300-character limit is decoded from its rendered canvas (8 repeated runs
      passed after the draw fix); the canvas uses a whole number of pixels per
      module, a 4-module quiet zone, and at least 5 px per module above 160
      modules
- [x] Second-profile flow covered: code created in one browser context and
      imported into a different account in a clean context; the imported routines
      are re-owned by the importing account, visible on `/routines`, the library
      is re-seeded once, the cached XP matches the ledger, and the state survives
      a reload
- [x] Import is usable: the code's records are adopted by the signed-in account
      (no unreachable second profile), and the Settings text says what happens
- [x] Import asks for confirmation first: a `Confirm import` panel lists the
      routine, workout, record, goal, achievement, XP, schedule, bodyweight, pain
      flag and program counts that are new, plus the names of the routines and
      workouts, and nothing changes until the user presses `Add to my account`;
      Cancel leaves the store untouched
- [x] Confirm panel on a phone is a permanent test at 320 px and 390 px:
      `e2e/transfer-confirm-narrow.spec.ts` (phone contexts, 320×640 at 2× DPR
      and 390×844 at 3× DPR, `isMobile`, touch) checks no sideways scroll, the
      panel below the sticky header, both buttons inside the viewport before and
      after expanding both lists, that the seventh routine and seventh workout
      appear behind `Show all 7`, and that the import still applies
- [x] The whole e2e suite (10 flows) passes in `npm run verify:full`
- [x] Sign-in accepts the email or the username (with or without `@`), and an
      unknown identifier says no account is stored on this browser instead of
      blaming the password; covered by a unit test and
      `e2e/auth-signin.spec.ts`
- [x] The near-limit QR test no longer races the canvas draw: it waits until the
      canvas width leaves its default 300 px before reading pixels; 8 repeated
      runs passed after the fix
- [x] Transfer payload leaves out the shared movement library and device-only
      records; limit 4,300 characters fits a version-40 QR at level L
- [x] Unit tests cover the exclusion and the compressed encode/decode path
- [x] Defects found and fixed: transfer generation hung in a browser; the code
      limited every real account to the JSON fallback; the workout completion
      summary was unreachable
- [x] `npm run verify:full` passes (verify + e2e), log in `verify.log`
- [x] Audit artifacts regenerated from real command output
- [x] Runtime dependencies: only `qrcode` added, and it is lazy-loaded
- [x] `jsqr` added as a devDependency only, for the QR decode test (not in the bundle)
- [ ] Docker-dependent tests (`test:db`, pgTAP, mirror integration) not run — no Docker
- [ ] Real Supabase project not exercised — offline, credential-free environment
- [ ] Print, photos, pain, timers and voice have no e2e flow
- [ ] Custom exercises are not transferred; a transferred workout can reference a
      custom exercise the receiving device does not have
- [ ] QR decoded in software only; not tried on a phone camera, glare or print
- [ ] Dense code is about 716 px wide and scrolls inside its card; narrow phone
      layouts were not reviewed
- [ ] Print output and new panels not visually inspected
