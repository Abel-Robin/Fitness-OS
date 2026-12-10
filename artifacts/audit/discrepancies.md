# Discrepancies

## Found and fixed in this pass

1. **The completion summary never appeared after finishing a session.**
   `WorkoutPage` returned its "Start a session" screen whenever `activeWorkout()`
   was undefined, and `completeWorkout()` clears the active session, so the
   `CompletionModal` was unreachable. Fixed by hoisting the modal into a
   `completionModal` element rendered in both branches. Covered by
   `e2e/workout.spec.ts`.

2. **Transfer code generation hung in a real browser.** `gzip()` and `gunzip()`
   wrote the whole payload and closed the stream before reading it. A real
   `CompressionStream` applies backpressure, so the write never settled and the
   button stayed disabled. Fixed with a `pipeThrough` helper that drains the
   readable side while writing. jsdom has no `CompressionStream`, so a unit test
   now installs Node's implementation to keep this path covered.

3. **A real account could never produce a transfer code.** The payload included
   the 69-row seeded exercise library, so a fresh account encoded to about
   **10,776** characters against a 1,200-character limit; only the JSON export
   was ever possible. Fixed by transferring portable records only (the library is
   the same static seed on every device and is not sent; credentials, sessions
   and transient records are also left out) and by raising the limit to **3,200**
   characters, which fits a version-40 QR code at error-correction level M. The
   A seeded account with three generated routines encodes to about **3,848**
   characters. The limit is **4,300** characters (about 2,867 gzip bytes), which
   fits a version-40 QR at error-correction level L (2,953 bytes). A decode test
   showed a fixed 340 px canvas is not readable (about 1.9 px per module), so the
   canvas is now sized from the module count with a whole number of pixels per
   module (at least 4). A fractional scale, which earlier attempts used, makes
   modules uneven and `jsqr` fails even at 4.5 px per module; a standalone probe
   confirmed this for 2,900–4,290 character payloads. A near-limit code now
   decodes back exactly.
   `e2e/transfer.spec.ts` creates the code, renders the QR image and imports it
   back, and `e2e/transfer-second-device.spec.ts` moves the data into a
   different account in a clean browser profile. Unit tests cover the exclusion
   and the compressed round trip.

4. **Imported codes were not usable.** A code carried no credentials, and its
   routines kept the sender's user id, so the data sat under a profile nobody
   could sign in to and never appeared for the account that imported it. Import
   now re-owns the training records (`workouts`, `routines`, `schedule`,
   `records`, `goals`, `achievements`, `xp`, `notifications`, `painFlags`,
   `bodyweights`, `programs`) to the importing account, drops the sender's
   profile, credentials, settings and social rows, skips XP refIds and
   achievements that are already credited, and recomputes the cached profile XP
   from the ledger. The Settings text now says that importing adds the records to
   the account you are signed in to. Covered by a unit test and by
   `e2e/transfer-second-device.spec.ts`, which imports into a second account and
   checks the routines are visible and owned by that account.

   Import now needs a confirmation step. `Import code` decodes and adopts the
   code, then shows a `Confirm import` panel with the counts that are actually
   new (routines, workouts, records, goals, achievements, XP entries and amount,
   scheduled sessions, bodyweights, pain flags, programs). Nothing is written
   until `Add to my account` is pressed; `Cancel` closes the panel and leaves the
   store untouched. The counts come from `summariseTransfer`, which compares ids
   against the live store, so records already present are not counted. Three
   sabotage entries now break the adoption logic (owner rewrite, XP refId dedupe,
   summary count) and the focused suite kills all three.

   The panel lists the routine names and the workout names that will arrive. It
   shows six names at a time with a `Show all N` control, so a long list cannot
   push the buttons off the panel and no name is cut off. The panel also states
   that nothing is removed and that the XP total is recalculated. A code that
   matches the account fully shows "No new records" and no name lists. Names are
   not deduplicated for display: two imported routines with the same name both
   appear, because the count is by id, not by name.

   A manual probe at 320×640 and 360×800 found four layout faults, all fixed:

   - long routine names were cut with an ellipsis, so the name could not be read;
     names now wrap onto more lines;
   - on a phone the panel opened below the fold, so pressing `Import code` gave
     almost no feedback; the panel now scrolls itself into view, clear of the
     sticky header, and takes focus;
   - a fixed-height inner scroll area cut the last name line in half; replaced by
     the six-name preview and the `Show all N` control;
   - the counts repeated the list headings (`6 routines` then `Routines`), so the
     count now lives in the heading (`Routines (6)`).

   After the fixes the probe measured `document.scrollWidth` equal to the 320 px
   viewport, a 390 px tall panel and both buttons fully inside the screen. That
   probe is now a permanent test: `e2e/transfer-confirm-narrow.spec.ts` runs the
   same code in two phone contexts (320×640 at 2× device pixel ratio and 390×844
   at 3×, both `isMobile` with touch), checks there is no sideways scroll, that
   the panel sits below the sticky header, that both buttons are inside the
   viewport before and after expanding both lists, and that `Show all 7` reveals
   the seventh routine and the seventh workout, with two `Show fewer` controls
   after the click. It also confirms the import to prove the controls work. Both
   name lists are covered, at two widths, but only in headless Chromium, not on a
   physical phone, and not at widths other than 320 px and 390 px. The source
   account has seven routines and seven small workouts; a code that hits the
   4,300-character limit still falls back to the JSON export and is not tested
   here.

   The `Show all` / `Show fewer` control now sits on the list heading row, right
   aligned, instead of under the names, where it read like one more name. A
   screenshot at 390 px with both lists expanded was checked after this change:
   panel 324 px wide inside the 390 px screen, 484 px tall, no clipped text, both
   buttons visible.

   That run also exposed a second problem: `transfer-qr.spec.ts` ("a code just
   under the limit still decodes") failed about once in six runs with `null` from
   `jsqr`. The panel change does not touch the QR path, so the cause was in the QR
   test and drawing. Fixed:

   - The test read the canvas pixels as soon as the `<canvas>` became visible,
     but `toCanvas` draws asynchronously. It could read a half-drawn image. The
     test now waits until the canvas width leaves its default 300 px before it
     reads pixels. This was the main cause.
   - The QR image used a 1-module margin. The QR standard asks for 4 quiet
     modules, so the margin is now 4.
   - Codes above 160 modules now get at least 5 pixels per module instead of 4,
     which helps dense codes decode.

   After the fix, 8 repeated runs of the near-limit test all passed, and
   `verify:full` passed with 10 of 10 e2e flows. The fix was tested with `jsqr` on a
   rendered canvas only; no phone camera was used, and the limit is still 4,300
   characters.

5. **Mutation survivor: program XP needs every session complete.** The sabotage
   audit removed the `if (sessions.some((s) => s.status !== 'completed')) return 0;`
   guard and the suite still passed. A focused assertion was added; the mutation
   is now killed.

## Open discrepancies

6. **Large accounts still exceed the transfer limit.** An account with a long
   workout history can pass 4,300 characters, so the UI falls back to the JSON
   export. That is the documented behaviour and is covered by a unit test; no
   further change was made.

7. **`boot()` does not catch a failing session lookup.** `supabaseCloud.boot()`
   awaits `sessionOf()` before its `try` block, so a provider throw rejects the
   promise instead of reporting `cloud.status = 'error'`. Asserted as current
   behaviour.

8. **The Supabase configuration is baked into `import.meta.env` at Vite startup.**
   The test setup sets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in
   `vitest.config.ts` and replaces the SDK with an in-memory fake.

9. **The adapter is tested against a fake, not a real backend.** Postgres, RLS,
   the auth server and the Edge Function are covered only by the Docker-dependent
   suites, which cannot run here.

10. **Equivalent mutant:** `sendFriendRequest`'s `isBlocked()` guard is redundant —
   blocking always leaves a `friendships` row, so the existing-blocked branch
   rejects the same call.

11. **e2e coverage is still a subset.** Ten flows run; print, photos,
    pain/substitution, timers and voice have no browser-level test. Their logic
    is covered by the 196 unit/integration tests.

12. **QR verify is a decoder, not a phone camera.** `jsqr` reads the canvas at its
    drawing resolution. That proves the symbol is valid and not over-dense, but it
    does not test a phone camera, screen glare or a printed copy. No screenshot
    or print-preview review was done either. A dense code is about 716 px wide
    and scrolls inside its card, which is not a typical phone layout.

13. **Custom exercises do not travel.** The code leaves out the whole `exercises`
    collection, which also holds the sender's custom movements. A transferred
    workout that used a custom exercise keeps the id but the receiving device has
    no such exercise. The Settings text lists custom exercises as excluded.

14. `audit:tests` excludes `supabase/functions` from its privileged-key scan so
    the Edge Function's legitimate elevated-key use is not flagged.

15. Password reset uses an outbox mailer when Supabase is unconfigured; no real
    email is sent.

16. `jsqr` was added as a **devDependency** for the QR decode test. It is not in
    the runtime bundle; `size:check` is unchanged.

17. **Reported sign-in failure.** A user reported "wrong account password"
    after registering. The email + password path was reproduced in headless
    Chromium (register, reload, sign out, sign in) and worked; the stored hash
    verified and the session opened. The likely causes that could be reproduced
    were addressed:

    - The password tab only accepted the email. A user who typed the username
      shown at signup got "Email or password is incorrect." The field now
      accepts either (case-insensitive, optional leading `@`), and the error
      says `Email, username or password is incorrect.`
    - An identifier that is not stored on this browser now says so, instead of
      blaming the password: the store is per browser, so an account made in
      another browser, another origin (`localhost` vs `127.0.0.1`) or after
      clearing site data cannot be signed in to, and the old message hid that.

    A password with spaces at its start or end now works. Sign up and sign in
    call `normalizePassword()` (`src/lib/auth.ts`), which trims the password, so
    a space added by autofill is not stored and cannot fail a later sign-in.
    Only the ends are trimmed: a space in the middle is still part of the
    password. Covered by a unit test (`src/lib/auth.test.ts`) and a browser test
    (`e2e/auth-signin.spec.ts`, `a password copied with spaces at its ends still
    signs in`).

    What is still not covered: a real phone keyboard and a real
    password-manager autofill. The browser test types the spaces into the
    fields itself.

18. Commits `3e0caa5` and the sign-in fix are pushed to `origin/main`
    (`Abel-Robin/Fitness-OS`). Earlier runs in this file said the tree was
    uncommitted; that is no longer true.
