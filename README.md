# FORGE — gym training platform

A dark-first training platform: live set logging, routines and scheduling, automatic
personal records, analytics, goals, XP/achievements, challenges, community and
notification centre.

React 18 · TypeScript · Vite · Tailwind CSS · Lucide · Recharts · Supabase schema (Postgres + RLS + Edge Function)

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # typecheck + production bundle
npm run typecheck
```

Create an account from `/login` (email + password, or username + generated login code).
The first run seeds the 69-exercise library and three starter routines.

## Verified (see artifacts/audit/verify.log)

- format:check: PASS
- tsc -b: PASS
- test:coverage: PASS (80/70 thresholds; actual 88.81% statements / 85.6% branches)
- audit:mutation: 17/18 killed (1 equivalent, 0 survived)
- build: PASS
- size:check: PASS
- surface:check: PASS
- audit:tests: PASS
- Docker-dependent tests (test:db, mirror integration): not run in this environment (Docker unavailable)

## Authentication

Two real sign-in methods, both backed by PBKDF2-SHA256 hashing:

| Method                | Flow                                                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Email + password      | Registration, sign-in, password change, password reset via login code                                                                               |
| Username + login code | 8-character code generated once at signup, displayed exactly once, regenerable and revocable with the account password, usable for account recovery |

Security properties implemented in `src/lib/auth.ts` and `src/lib/crypto.ts`:

- Passwords: PBKDF2-SHA256, 120,000 iterations, 16-byte random salt. Never stored in plaintext.
- Login codes: PBKDF2-SHA256 (60,000 iterations) — only the hash and a masked preview
  (`WH••-••PV`) are persisted. The plaintext code is shown once, at creation or regeneration.
- Rate limiting: per-identifier attempt windows (8 per 15 minutes) plus account lockout for
  5 failed code/password attempts, then 15 minutes.
- Sessions: random 32-byte token, only its SHA-256 hash is stored, 30-day expiry, device list
  with per-session revocation, and "sign out other devices".
- Recovery: username + active login code verifies identity before a password reset.

> **Hosted mode.** `supabase/migrations/0001_initial_schema.sql` and
> `supabase/functions/login-code/index.ts` contain the Postgres schema, RLS policies and
> service-role Edge Function for a hosted deployment (see _Supabase_ below). No Supabase
> project credentials were available in this environment, so those migrations were **not
> executed** and the running app uses the built-in persistence engine described next.

## Data persistence

All domain records are written through `src/lib/store.ts` into a versioned, namespaced
document store (localStorage key `forge.db.v1`). It is a real persistence layer — nothing is
hard-coded UI state:

- Workouts save on every set/edit, so a refresh restores the exact session (verified).
- Completion runs one server-shaped transaction: summary → PR evaluation → XP (idempotent per
  workout) → achievements → goals → challenges → notifications → feed post → schedule status.
- Units are stored in kilograms and converted for display (`formatWeight`), so switching
  kg/lb updates history, analytics, PRs and live logging consistently.
- Deletion and exports operate on the same records (Settings → Danger zone).

Each module under `src/lib/data/` is the single source of truth for its feature, mirroring the
SQL tables so a hosted adapter can replace the store without touching UI code.

### Cloud mirror (optional)

`src/lib/backend/` puts a real persistence backend behind that same synchronous API. With
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` present, every local write is mirrored to
`public.user_state` (one jsonb snapshot per authenticated user, RLS-protected) after a 2 s
debounce, and a newer remote snapshot is adopted on load. Without those two values the backend
reports `disabled`, makes no network calls and the app behaves exactly as before.

- Local storage stays authoritative for reads, so the UI never waits on the network and the app
  keeps working offline.
- Credentials, session tokens and rate-limit attempts are **never** uploaded — only domain
  records. Password hashes do not leave the device.
- Profile ids can differ between devices, so an adopted snapshot re-keys local credentials and
  sessions by username instead of discarding them.
- Settings → Account shows the live state (`Local only`, `Up to date`, `Not connected`,
  `Sync error`) and a manual **Sync now**; controls are hidden when sync is unavailable.
- Failures are contained: an unreachable project leaves sign-in and all local features intact.

Deploy with `supabase/migrations/0002_user_state.sql` (see _Supabase deployment_).

## Feature map

| Route           | What it does                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`    | Today's scheduled session, weekly volume/XP/streak, resume banner, recent sessions, PRs, next achievement, quick start                                         |
| `/workout`      | Live session: add/remove/reorder exercises, sets with weight+reps+RPE, warm-up tagging, rest timer with ±15/30s, pause/resume, autosave, notes, finish/discard |
| `/planner`      | Week grid, schedule routines per day, copy a week forward, skip/remove, start from a plan                                                                      |
| `/routines`     | Create/edit/duplicate/delete routines with target sets, rep ranges, rest per exercise                                                                          |
| `/library`      | 69 exercises across 12 muscle groups, search + filters, instructions, tips, custom exercises, last performance and best lift                                   |
| `/history`      | Filters/search, month grouping, repeat a past session                                                                                                          |
| `/history/:id`  | Full set-by-set session detail, records set, notes                                                                                                             |
| `/records`      | Auto-detected heaviest set, most reps, best set volume and estimated 1RM per exercise                                                                          |
| `/analytics`    | Volume trend, strength progression, weekday frequency, muscle split, monthly consistency, exercise leaderboard — all from completed sets                       |
| `/calendar`     | Month view combining completed workouts and planned sessions                                                                                                   |
| `/goals`        | Volume/workouts/duration/exercise-set goals with live progress, XP on completion                                                                               |
| `/achievements` | 20 badges with tiers, progress bars, weekly XP and XP ledger                                                                                                   |
| `/challenges`   | Weekly and monthly targets with server-verified progress and one-time rewards                                                                                  |
| `/community`    | Feed, posts, likes, comments, friends, requests, discover, blocking, reporting, privacy rules                                                                  |
| `/profile`      | Public profile, badges, stats, posts, recent sessions, profile editing                                                                                         |
| `/settings`     | Account, sign-in & security, workout preferences, appearance, privacy, notifications, sessions, export/delete                                                  |

Sidebar navigation exposes all 15 destinations on desktop and a drawer on mobile.

## Verification performed

Executed against the running app in a browser:

- Registration (email/password), session creation, one-time login-code modal.
- Sign-out (account menu + settings), password sign-in, username + login-code sign-in after
  code regeneration; verified only the PBKDF2 hash is stored (no plaintext in the record).
- Full workout: routine load, set logging, volume totals, rest timer, pause/resume,
  mid-session refresh recovery, completion → 4 PRs, +XP, level-up, 2 achievements, goal
  progress 1/3 → 2/3, challenge progress, feed post, notifications, scheduled session marked
  completed.
- Routine creation, scheduling via planner, starting from dashboard "Today's session".
- Unit switch kg → lb showing converted values (140 kg → 308.6 lb), then back to kg.
- Two accounts: friend request, cross-user notification, accept, friend list, feed visibility,
  like + comment with author notification, private-profile enforcement in Discover.
- All 15 sidebar routes render; analytics/charts read live records.
- Settings flows on a throwaway account: password change (wrong current password rejected, then
  old password fails and the new one signs in), email change (duplicate address rejected, new
  address signs in), username change (duplicate rejected, login code works under the new
  username), session list with single revoke and "Sign out others" (other sessions removed, the
  current one kept), account deletion (wrong password rejected; correct password removes the
  profile, credential, sessions, routines, goals, settings and notifications, ends the session
  and the deleted credentials can no longer sign in).
- Cloud backend without credentials stays disabled; with an unreachable project it reports the
  failure and sign-in still succeeds.
- `tsc -b` and `vite build` pass; sources are formatted with Prettier (`.prettierrc.json`,
  `npm run format`).

## Supabase deployment

1. Create a project, then enable the email provider you want.
2. `supabase db push` to apply `supabase/migrations/0001_initial_schema.sql` (tables, FKs,
   constraints, indexes, enums, triggers, RLS policies, `award_xp`, `can_view_profile`,
   `can_view_post`, `handle_new_user`).
3. Seed `public.exercises` from the rows in `src/lib/seed/exercises.ts`.
4. `supabase functions deploy login-code --no-verify-jwt` and set the service-role secret.
5. Write the hashed code into `username_credentials` on signup (server-side only) using the
   same PBKDF2 parameters as `supabase/functions/login-code/index.ts`.
6. `supabase db push` also applies `supabase/migrations/0002_user_state.sql` — the RLS-protected
   snapshot table used by the cloud mirror.
7. Set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `.env` (or `.env.local`) to enable the
   mirror. The adapter signs the user in with Supabase Auth using the same email/password, so
   the project needs the email provider enabled; without a session it reports `Not connected`
   and keeps working locally.

Never expose the service role key to the browser.

## Design

Near-black canvas (`#08090a`), charcoal surfaces, electric lime accent (`#a8f21c`), Space
Grotesk display + Inter UI + JetBrains Mono numerics, glass hairline borders, subtle glow, and
a second "Midnight" theme. Components: buttons, inputs, selects, switches, segmented controls,
modals, dropdowns, tabs, progress bars, badges, toasts, stat cards, avatars, empty states and
Recharts wrappers.

## Known limitations

- Supabase migrations are authored but not applied here (no project credentials), and the cloud
  mirror was exercised only through its disabled and unreachable-project paths — not against a
  live project. The app runs on the local engine.
- The mirror is a per-user snapshot (last write wins), not row-level replication. Signing in on a
  second device still needs that device to hold a local credential, or a hosted auth flow that is
  not part of this build.
- Password reset by email requires a hosted email provider; the shipped recovery flow uses the
  login code instead.
- Bundle is a single ~920 kB chunk (no route-level code splitting yet).
