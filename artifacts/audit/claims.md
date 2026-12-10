# Claims

Every claim below is backed by a command run in this workspace after the final
edit. Unit, build, check and e2e output is in `artifacts/audit/verify.log`
(`npm run verify:full`, exit 0). Sabotage results are in `mutation-checks.md`.

| Claim | Proving command | Result | Evidence |
|---|---|---|---|
| Format check passes | `npm run format:check` | PASS | `All matched files use Prettier code style!` |
| TypeScript build passes | `npx tsc -b` | PASS | exit 0, no diagnostics |
| Unit/integration tests pass | `npm run test:coverage` | PASS | `Test Files 35 passed (35)`, `Tests 196 passed (196)` |
| Coverage thresholds (80 stmts / 70 branches) met | `npm run test:coverage` | PASS | `All files | 85.36 | 85.05 | 84.94 | 85.36` |
| Production build succeeds | `npm run build` | PASS | `✓ built in` |
| Initial JS stays inside budget | `npm run size:check` | PASS | `TOTAL initial gzip: 220220 bytes`, limit 300 kB |
| Public API surface unchanged | `npm run surface:check` | PASS | `surface:check: PASS` |
| Audit hygiene checks pass | `npm run audit:tests` | PASS | `audit:tests: PASS` |
| Sabotage audit kills every guarded behaviour | `npm run audit:mutation` | PASS | 46 killed, 1 equivalent, 0 survived of 47 |
| `qrcode` is not in the entry bundle | `dist/.vite/manifest.json` + `size:check` chunks | PASS | only the Settings page imports it dynamically → `assets/browser-*.js` |
| Auth guard, registration and session restore work in a browser | `npm run e2e` | PASS | 11 flows |
| A password with spaces at its ends signs in | `e2e/auth-signin.spec.ts` | PASS | `a password copied with spaces at its ends still signs in`: `" Passw0rd! "` typed into the field reaches the dashboard |
| A registered account signs in with its username or its email | `e2e/auth-signin.spec.ts` | PASS | handle, `@handle` and email each reach the dashboard; a wrong password is refused with `Email, username or password is incorrect.` |
| A generated split is saved as routines and becomes a block | `npm run e2e` | PASS | `e2e/generator.spec.ts` |
| A real account gets a usable transfer code and its QR image | `npm run e2e` | PASS | `e2e/transfer.spec.ts`: code shown, ≤ 4,300 characters, QR canvas visible |
| A code moves data into a new account in a clean profile | `npm run e2e` | PASS | `e2e/transfer-second-device.spec.ts` |
| Imported data is usable in the account that imports it | `npm run e2e` | PASS | imported routines are re-owned by the importing account, visible on `/routines`, no second profile left behind |
| The XP total still matches the ledger after import | `npm run e2e` | PASS | `profile.xp === sum(xp.amount)` after the merge |
| Import asks for confirmation and names what will be added | `npm run e2e` | PASS | `Confirm import` panel lists counts; Cancel leaves the store unchanged; `Add to my account` applies it |
| The confirmation counts only records that are new | `npx vitest run src/lib/transfer.test.ts` | PASS | existing routine, unlocked achievement and zero-valued collections are not counted |
| The confirmation names the routines and workouts it will add | `npm run e2e` | PASS | panel lists routine names, and the e2e check reads a generated routine name before pressing Add |
| The names come from the rows that are actually new | `npx vitest run src/lib/transfer.test.ts` | PASS | summary returns `['Pull']` and `['Squat day']`; the existing routine's name is absent |
| The confirm panel fits a phone without sideways scrolling at 320 px and 390 px | `npx playwright test e2e/transfer-confirm-narrow.spec.ts` | PASS | phone contexts (320×640 at 2× DPR, 390×844 at 3× DPR, `isMobile`, touch): `document.scrollWidth` ≤ width, panel inside the screen; run twice, both passed |
| Pressing `Import code` brings the panel into view | `e2e/transfer-confirm-narrow.spec.ts` | PASS | panel top is below the sticky header after it appears |
| Both buttons stay visible on a phone, even with both lists expanded | `e2e/transfer-confirm-narrow.spec.ts` | PASS | `Add to my account` and `Cancel` are inside the viewport before and after expanding, at both widths |
| A long name list expands and collapses | `e2e/transfer-confirm-narrow.spec.ts` | PASS | seventh routine and seventh workout are absent before the click, visible after `Show all 7`, then two `Show fewer` controls appear; no sideways scroll while expanded |
| Sabotage entries cover the adoption logic | `npm run audit:mutation` | PASS | owner rewrite, XP refId dedupe and summary count each killed by the focused suite |
| The library is re-seeded once and nothing is missing after import | `npm run e2e` | PASS | 69 exercise ids, no duplicates, no routine exercise id missing |
| The rendered QR image really decodes | `npm run e2e` | PASS | `e2e/transfer-qr.spec.ts` reads the canvas pixels with `jsqr` and gets the exact code back |
| A code near the 4,300-character limit still decodes | `npm run e2e` | PASS | account grown to within 200 characters of the limit, QR read back exactly; 8 repeated runs passed after the test learned to wait for the canvas draw |
| The payload leaves out the shared library and device records | `npx vitest run src/lib/transfer.test.ts` | PASS | 9 tests; decoded `exercises`, `credentials`, `sessions`, `attempts` are empty; input not mutated |
| Import re-owns records and does not double-credit XP or achievements | `npx vitest run src/lib/transfer.test.ts` | PASS | owner id rewritten, profiles/credentials dropped, already-credited refIds and unlocked achievements removed |

## Second-profile transfer (what the test does)

`e2e/transfer-second-device.spec.ts` opens two separate browser contexts, so
each has its own empty `localStorage`.

1. Profile 1 registers an account, generates a 3-day split and saves the three
   routines, then creates a transfer code in Settings → Danger zone.
2. Profile 2 registers a different account. Its store holds its own profile and
   the 69-row exercise library.
3. Profile 2 pastes the code and imports it.
4. The import re-owns the code's training records to the account that imports
   them, because the code has no profile or credentials of its own. After the
   merge: only profile 2 exists, the imported routines arrive with the same ids
   but profile 2 as their owner, they are visible on `/routines`, the library is
   exactly 69 unique ids, every exercise id used by the imported routines
   exists, and `profile.xp` equals the ledger sum. The state is identical after a
   reload.

## Transfer code design (measured)

A seeded account with three routines has a 33 kB JSON document. The old code
included the 69-row exercise library and needed about **10,776** characters
against a 1,200-character limit.

The code now carries only portable records. `exercises` (the same static seed on
every device), `credentials`, `sessions`, `attempts`, `outbox`,
`passwordResets` and `reports` are removed, and the limit is **4,300**
characters — about 2,867 gzip bytes, inside a version-40 QR code at
error-correction level L (2,953 bytes). An account with three generated routines
plus the three starters encodes to about **3,848** characters.

Decoding was measured, not assumed. A 340 px canvas gave about 1.9 px per
module and `jsqr` returned nothing. The canvas is now sized from the real module
count with **whole pixels per module** (at least 4), `width = (modules + 2) ×
scale`, so a 177-module code is 716 px. Fractional scales such as 3.5 or 4.5
produce uneven modules and failed to decode in a standalone probe.

The limit test grows the account until the code is within 200 characters of
4,300, trims back to what the live document accepts, then decodes the rendered
canvas and requires the exact string. Long histories can still exceed the limit,
which keeps the documented JSON export fallback.

## Not claimed

- Docker-dependent checks (`test:db`, pgTAP, mirror integration) were **not**
  run; this machine has no Docker.
- No test talks to a hosted Supabase project.
- No visual inspection of the UI or of printed output was performed.
