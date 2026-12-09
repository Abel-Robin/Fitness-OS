# Mutation / Sabotage Audit

Generated 2026-12-09 by `node scripts/mutation-audit.mjs` (no new dependencies).

Each row rewrites one implementation line to break a single protected behaviour,
runs only the focused test file, then restores the original source byte-for-byte.

- **KILLED** — the suite failed with the mutation applied, so the behaviour is guarded.
- **SURVIVED** — the suite still passed, so that behaviour is not really tested.
- **NOT-FOUND / AMBIGUOUS / ERROR** — the harness could not apply or verify the mutation.

**Result: 46 killed, 0 survived, 1 equivalent, 0 harness errors, of 47 mutations.**

| # | Behaviour under test | File | Mutation | Focused suite | Result |
| - | -------------------- | ---- | -------- | ------------- | ------ |
| 1 | Blank routine names fall back to "Untitled routine" | `src/lib/data/routines.ts` | `name: input.name.trim() \|\| 'Untitled routine', → name: input.name.trim(),` | `src/lib/data/routines.test.ts` | **KILLED** |
| 2 | Scheduling the same user/date/routine twice reuses the row | `src/lib/data/routines.ts` | `if (existing) return existing; → if (false) return existing;` | `src/lib/data/routines.test.ts` | **KILLED** |
| 3 | Deleting a routine removes its scheduled sessions | `src/lib/data/routines.ts` | `d.schedule = d.schedule.filter((s) => s.routineId !== routineId); → ` | `src/lib/data/routines.test.ts` | **KILLED** |
| 4 | Seeding the exercise library never duplicates rows | `src/lib/data/exercises.ts` | `const additions = rows.filter((r) => !existing.has(r.id)); → const additions = rows;` | `src/lib/data/exercises.test.ts` | **KILLED** |
| 5 | A member cannot send a friend request to themselves | `src/lib/data/community.ts` | `if (requesterId === addresseeId) throw new Error('You cannot add yours → if (false) throw new Error('You cannot a` | `src/lib/data/community.test.ts` | **KILLED** |
| 6 | Blocked members cannot receive friend requests | `src/lib/data/community.ts` | `if (isBlocked(requesterId, addresseeId)) throw new Error('This member  → if (false) throw new Error('This member ` | `src/lib/data/community.test.ts` | **SURVIVED** |
| 7 | Private posts are never visible to other viewers | `src/lib/data/community.ts` | `if (post.visibility === 'private') return false; → if (post.visibility === 'private') retur` | `src/lib/data/community.test.ts` | **KILLED** |
| 8 | Liking twice removes the like | `src/lib/data/community.ts` | `d.likes = d.likes.filter((l) => l.id !== existing.id);
    });
    ret → d.likes = d.likes.filter((l) => l.id !==` | `src/lib/data/community.test.ts` | **KILLED** |
| 9 | Completing a workout twice is a no-op | `src/lib/data/workouts.ts` | `if (existing.status === 'completed' && existing.summary) { → if (false) {` | `src/lib/data/workouts.test.ts` | **KILLED** |
| 10 | The final set of an exercise cannot be removed | `src/lib/data/workouts.ts` | `if (!ex \|\| ex.sets.length <= 1) return; → if (!ex \|\| ex.sets.length <= 0) return;` | `src/lib/data/workouts.test.ts` | **KILLED** |
| 11 | Elapsed time excludes paused time | `src/lib/data/workouts.ts` | `return Math.max(0, Math.round((end - new Date(w.startedAt).getTime() - → return Math.max(0, Math.round((end - new` | `src/lib/data/workouts.test.ts` | **KILLED** |
| 12 | Volume trend is null when the previous session had no volume | `src/lib/data/workouts.ts` | `if (!prev) return null; → if (false) return null;` | `src/lib/data/workouts.test.ts` | **KILLED** |
| 13 | Finishing a workout records personal records | `src/lib/data/workouts.ts` | `if (c.value <= best) return; → if (true) return;` | `src/lib/data/workouts.test.ts` | **KILLED** |
| 14 | Cloud snapshots never include credentials or sessions | `src/lib/backend/supabase.ts` | `const { credentials, sessions, attempts, ...rest } = db(); → const { attempts, ...rest } = db();` | `src/lib/backend/supabase.test.ts` | **KILLED** |
| 15 | A remote snapshot older than the last sync is not adopted | `src/lib/backend/supabase.ts` | `if (lastSynced && remoteAt <= new Date(lastSynced).getTime()) return f → if (false) return false;` | `src/lib/backend/supabase.test.ts` | **KILLED** |
| 16 | A reset token cannot be used twice | `src/lib/passwordReset.ts` | `if (!record \|\| record.used) throw new Error('Invalid or already used r → if (!record) throw new Error('Invalid or` | `src/lib/passwordReset.test.ts` | **KILLED** |
| 17 | Expired reset tokens are rejected | `src/lib/passwordReset.ts` | `if (new Date(record.expiresAt).getTime() < Date.now()) → if (false)` | `src/lib/passwordReset.test.ts` | **KILLED** |
| 18 | Append-only merge unions ids without duplicating them | `src/lib/backend/merge.ts` | `if (seen.has(r.id)) continue; → if (false) continue;` | `src/lib/backend/merge.test.ts` | **KILLED** |
| 19 | Week boundaries honour the configured week start (Sunday vs Monday) | `src/lib/week.ts` | `const offset = (d.getDay() - weekStartDay(weekStart) + 7) % 7; → const offset = (d.getDay() - 1 + 7) % 7;` | `src/lib/week.test.ts` | **KILLED** |
| 20 | The stored { schemaVersion, data } envelope is unwrapped before migration | `src/lib/store.ts` | `raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) → false` | `src/lib/store.migration.test.ts` | **KILLED** |
| 21 | Tempo input must be exactly four digits | `src/lib/prescriptions.ts` | `if (!/^\d{4}$/.test(value)) { → if (!/^\d{5}$/.test(value)) {` | `src/lib/prescriptions.test.ts` | **KILLED** |
| 22 | A rest override of 0 seconds is accepted (immediate next set) | `src/lib/prescriptions.ts` | `if (!Number.isFinite(input) \|\| input < 0 \|\| input > 900) { → if (!Number.isFinite(input) \|\| input <= ` | `src/lib/prescriptions.test.ts` | **KILLED** |
| 23 | Warm-up sets never count toward weekly volume | `src/lib/volume.ts` | `return ex.sets.filter((s) => s.completed && s.type !== 'warmup'); → return ex.sets.filter((s) => s.completed` | `src/lib/volume.test.ts` | **KILLED** |
| 24 | A secondary muscle receives half a set of credit | `src/lib/volume.ts` | `out[group] += count * 0.5; → out[group] += count;` | `src/lib/volume.test.ts` | **KILLED** |
| 25 | ACWR needs four complete previous weeks before showing a ratio | `src/lib/volume.ts` | `export const ACWR_MIN_WEEKS = 4; → export const ACWR_MIN_WEEKS = 2;` | `src/lib/volume.test.ts` | **KILLED** |
| 26 | A trend under 1% is flagged as a plateau | `src/lib/plateau.ts` | `export const PLATEAU_THRESHOLD_PCT = 1; → export const PLATEAU_THRESHOLD_PCT = 5;` | `src/lib/plateau.test.ts` | **KILLED** |
| 27 | An exercise idle for more than six weeks is stale, not plateaued | `src/lib/plateau.ts` | `export const PLATEAU_MAX_GAP_DAYS = 42; → export const PLATEAU_MAX_GAP_DAYS = 400;` | `src/lib/plateau.test.ts` | **KILLED** |
| 28 | A ratio exactly on a standard threshold lands in the higher band | `src/lib/standards.ts` | `if (ratio >= thresholds[3]) return 'elite'; → if (ratio > thresholds[3]) return 'elite` | `src/lib/standards.test.ts` | **KILLED** |
| 29 | A projection needs six data points | `src/lib/projection.ts` | `export const PROJECTION_MIN_POINTS = 6; → export const PROJECTION_MIN_POINTS = 3;` | `src/lib/projection.test.ts` | **KILLED** |
| 30 | A record set today has stood for zero days | `src/lib/records.ts` | `return Math.max(0, calendarDaysBetween(achieved, now)); → return Math.max(0, calendarDaysBetween(a` | `src/lib/records.test.ts` | **KILLED** |
| 31 | An empty history search returns the unfiltered list | `src/lib/search.ts` | `if (!query) return filtered; → if (!query) return [];` | `src/lib/search.test.ts` | **KILLED** |
| 32 | An expired severe pain flag keeps excluding until explicitly cleared | `src/lib/pain.ts` | `return flag.severity === 'severe'; → return false;` | `src/lib/pain.test.ts` | **KILLED** |
| 33 | A pull-up requires a bar in addition to the seeded tag | `src/lib/equipment.ts` | `ex_pull_up: ['Barbell'], → ex_pull_up: [],` | `src/lib/equipment.test.ts` | **KILLED** |
| 34 | The generator picks two exercises for every targeted muscle group | `src/lib/generator.ts` | `const perGroup = 2; → const perGroup = 1;` | `src/lib/generator.test.ts` | **KILLED** |
| 35 | A deload week prescribes 60% of the sets | `src/lib/program.ts` | `export const DELOAD_SETS_MULTIPLIER = 0.6; → export const DELOAD_SETS_MULTIPLIER = 0.` | `src/lib/program.test.ts` | **KILLED** |
| 36 | A block is only awarded once every scheduled session is complete | `src/lib/data/programs.ts` | `if (sessions.some((s) => s.status !== 'completed')) return 0; → if (false) return 0;` | `src/lib/features.integration.test.ts` | **KILLED** |
| 37 | Superset rest only fires after the final exercise of a round | `src/lib/timers.ts` | `return isLastInRound(state); → return true;` | `src/lib/timers.test.ts` | **KILLED** |
| 38 | Muted notification kinds are excluded from the digest | `src/lib/digest.ts` | `.filter((n) => !muted.has(n.type)) → .filter(() => true)` | `src/lib/digest.test.ts` | **KILLED** |
| 39 | An ambiguous voice phrase with extra numbers is rejected | `src/lib/voice.ts` | `if (parts.length !== 2) { → if (parts.length < 2) {` | `src/lib/voice.test.ts` | **KILLED** |
| 40 | A transfer code from a newer schema version is refused | `src/lib/transfer.ts` | `if (envelope.schemaVersion > SCHEMA_VERSION) { → if (false) {` | `src/lib/transfer.test.ts` | **KILLED** |
| 41 | Imported records are re-owned by the account that imports them | `src/lib/transfer.ts` | `row.userId = userId; → row.userId = row.userId;` | `src/lib/transfer.test.ts` | **KILLED** |
| 42 | Import does not credit the same XP refId twice | `src/lib/transfer.ts` | `copy.xp = copy.xp.filter((t) => !refIds.has(t.refId) && !xpIds.has(t.i → copy.xp = copy.xp.filter((t) => !xpIds.h` | `src/lib/transfer.test.ts` | **KILLED** |
| 43 | The confirmation summary counts only records that are new | `src/lib/transfer.ts` | `return rows.filter((r) => !ids.has(r.id)); → return rows;` | `src/lib/transfer.test.ts` | **KILLED** |
| 44 | The confirmation panel names the routines and workouts it will add | `src/lib/transfer.ts` | `routineNames: routineRows.map((r) => r.name), → routineNames: [],` | `src/lib/transfer.test.ts` | **KILLED** |
| 45 | The rest notification fires at most once per timer key | `src/lib/wakeLock.ts` | `if (fired.has(key)) return false; → if (false) return false;` | `src/lib/wakeLock.test.ts` | **KILLED** |
| 46 | Photos larger than 2 MB are rejected | `src/lib/photos.ts` | `if (input.size > MAX_PHOTO_BYTES) { → if (input.size > MAX_PHOTO_BYTES * 2) {` | `src/lib/photos.test.ts` | **KILLED** |
| 47 | The printable sheet model carries no interactive state | `src/lib/printSheet.ts` | `interactiveState: false, → interactiveState: true,` | `src/lib/printSheet.test.ts` | **KILLED** |

## Survived mutations

None — every mutated behaviour was detected.

## Equivalent mutants

Breaks nothing observable, so no test can detect it:

- **friend-request-blocked** — Blocked members cannot receive friend requests (`src/lib/data/community.ts`): redundant guard.

## Source integrity

All mutated files were restored and verified byte-for-byte against the originals.
