#!/usr/bin/env node
/**
 * Mutation ("sabotage") audit.
 *
 * For each protected behaviour listed below the script rewrites one line of the
 * implementation to break that behaviour, runs the focused test file, and then
 * restores the original file from memory. A mutation that makes the suite fail
 * is "killed" (the behaviour is actually guarded). A mutation the suite still
 * passes is "survived" (a real gap in the tests).
 *
 * No new dependencies: it only uses fs + child_process.
 *
 *   node scripts/mutation-audit.mjs
 *
 * Writes artifacts/audit/mutation-checks.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = join(ROOT, 'artifacts', 'audit', 'mutation-checks.md');

/** Each entry breaks exactly one behaviour. `find` must occur exactly once. */
const MUTATIONS = [
  {
    id: 'routine-untitled-name',
    behaviour: 'Blank routine names fall back to "Untitled routine"',
    file: 'src/lib/data/routines.ts',
    find: "name: input.name.trim() || 'Untitled routine',",
    replace: 'name: input.name.trim(),',
    test: 'src/lib/data/routines.test.ts',
  },
  {
    id: 'routine-schedule-dedupe',
    behaviour: 'Scheduling the same user/date/routine twice reuses the row',
    file: 'src/lib/data/routines.ts',
    find: '  if (existing) return existing;',
    replace: '  if (false) return existing;',
    test: 'src/lib/data/routines.test.ts',
  },
  {
    id: 'routine-delete-clears-schedule',
    behaviour: 'Deleting a routine removes its scheduled sessions',
    file: 'src/lib/data/routines.ts',
    find: '    d.schedule = d.schedule.filter((s) => s.routineId !== routineId);\n',
    replace: '',
    test: 'src/lib/data/routines.test.ts',
  },
  {
    id: 'exercise-library-seed-dedupe',
    behaviour: 'Seeding the exercise library never duplicates rows',
    file: 'src/lib/data/exercises.ts',
    find: '  const additions = rows.filter((r) => !existing.has(r.id));',
    replace: '  const additions = rows;',
    test: 'src/lib/data/exercises.test.ts',
  },
  {
    id: 'friend-request-self',
    behaviour: 'A member cannot send a friend request to themselves',
    file: 'src/lib/data/community.ts',
    find: "  if (requesterId === addresseeId) throw new Error('You cannot add yourself.');",
    replace: "  if (false) throw new Error('You cannot add yourself.');",
    test: 'src/lib/data/community.test.ts',
  },
  {
    id: 'friend-request-blocked',
    behaviour: 'Blocked members cannot receive friend requests',
    file: 'src/lib/data/community.ts',
    find: "  if (isBlocked(requesterId, addresseeId)) throw new Error('This member is not available.');",
    replace: "  if (false) throw new Error('This member is not available.');",
    test: 'src/lib/data/community.test.ts',
    // Blocking always leaves a friendship row, so the existing-blocked branch
    // below rejects the request too: no test can tell the two guards apart.
    equivalent: true,
  },
  {
    id: 'post-private-visibility',
    behaviour: 'Private posts are never visible to other viewers',
    file: 'src/lib/data/community.ts',
    find: "  if (post.visibility === 'private') return false;",
    replace: "  if (post.visibility === 'private') return true;",
    test: 'src/lib/data/community.test.ts',
  },
  {
    id: 'like-toggle-off',
    behaviour: 'Liking twice removes the like',
    file: 'src/lib/data/community.ts',
    find: '      d.likes = d.likes.filter((l) => l.id !== existing.id);\n    });\n    return false;',
    replace:
      '      d.likes = d.likes.filter((l) => l.id !== existing.id);\n    });\n    return true;',
    test: 'src/lib/data/community.test.ts',
  },
  {
    id: 'workout-complete-idempotent',
    behaviour: 'Completing a workout twice is a no-op',
    file: 'src/lib/data/workouts.ts',
    find: "  if (existing.status === 'completed' && existing.summary) {",
    replace: '  if (false) {',
    test: 'src/lib/data/workouts.test.ts',
  },
  {
    id: 'workout-last-set-kept',
    behaviour: 'The final set of an exercise cannot be removed',
    file: 'src/lib/data/workouts.ts',
    find: '    if (!ex || ex.sets.length <= 1) return;',
    replace: '    if (!ex || ex.sets.length <= 0) return;',
    test: 'src/lib/data/workouts.test.ts',
  },
  {
    id: 'workout-elapsed-paused',
    behaviour: 'Elapsed time excludes paused time',
    file: 'src/lib/data/workouts.ts',
    find: '  return Math.max(0, Math.round((end - new Date(w.startedAt).getTime() - paused) / 1000));',
    replace:
      '  return Math.max(0, Math.round((end - new Date(w.startedAt).getTime() - 0) / 1000));',
    test: 'src/lib/data/workouts.test.ts',
  },
  {
    id: 'volume-trend-zero-guard',
    behaviour: 'Volume trend is null when the previous session had no volume',
    file: 'src/lib/data/workouts.ts',
    find: '  if (!prev) return null;',
    replace: '  if (false) return null;',
    test: 'src/lib/data/workouts.test.ts',
  },
  {
    id: 'pr-detection-disabled',
    behaviour: 'Finishing a workout records personal records',
    file: 'src/lib/data/workouts.ts',
    find: '    if (c.value <= best) return;',
    replace: '    if (true) return;',
    test: 'src/lib/data/workouts.test.ts',
  },
  {
    id: 'cloud-payload-excludes-auth',
    behaviour: 'Cloud snapshots never include credentials or sessions',
    file: 'src/lib/backend/supabase.ts',
    find: '  const { credentials, sessions, attempts, ...rest } = db();',
    replace: '  const { attempts, ...rest } = db();',
    test: 'src/lib/backend/supabase.test.ts',
  },
  {
    id: 'cloud-last-sync-guard',
    behaviour: 'A remote snapshot older than the last sync is not adopted',
    file: 'src/lib/backend/supabase.ts',
    find: '  if (lastSynced && remoteAt <= new Date(lastSynced).getTime()) return false;',
    replace: '  if (false) return false;',
    test: 'src/lib/backend/supabase.test.ts',
  },
  {
    id: 'reset-token-single-use',
    behaviour: 'A reset token cannot be used twice',
    file: 'src/lib/passwordReset.ts',
    find: "  if (!record || record.used) throw new Error('Invalid or already used reset token.');",
    replace: "  if (!record) throw new Error('Invalid or already used reset token.');",
    test: 'src/lib/passwordReset.test.ts',
  },
  {
    id: 'reset-token-expiry',
    behaviour: 'Expired reset tokens are rejected',
    file: 'src/lib/passwordReset.ts',
    find: '  if (new Date(record.expiresAt).getTime() < Date.now())',
    replace: '  if (false)',
    test: 'src/lib/passwordReset.test.ts',
  },
  {
    id: 'merge-append-dedupe',
    behaviour: 'Append-only merge unions ids without duplicating them',
    file: 'src/lib/backend/merge.ts',
    find: '    if (seen.has(r.id)) continue;',
    replace: '    if (false) continue;',
    test: 'src/lib/backend/merge.test.ts',
  },
  /* ------------------------- 20 feature spec ------------------------- */
  {
    id: 'week-start-offset',
    behaviour: 'Week boundaries honour the configured week start (Sunday vs Monday)',
    file: 'src/lib/week.ts',
    find: '  const offset = (d.getDay() - weekStartDay(weekStart) + 7) % 7;',
    replace: '  const offset = (d.getDay() - 1 + 7) % 7;',
    test: 'src/lib/week.test.ts',
  },
  {
    id: 'migration-envelope-unwrap',
    behaviour: 'The stored { schemaVersion, data } envelope is unwrapped before migration',
    file: 'src/lib/store.ts',
    find: "    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)",
    replace: '    false',
    test: 'src/lib/store.migration.test.ts',
  },
  {
    id: 'tempo-four-digits',
    behaviour: 'Tempo input must be exactly four digits',
    file: 'src/lib/prescriptions.ts',
    find: '  if (!/^\\d{4}$/.test(value)) {',
    replace: '  if (!/^\\d{5}$/.test(value)) {',
    test: 'src/lib/prescriptions.test.ts',
  },
  {
    id: 'rest-override-zero',
    behaviour: 'A rest override of 0 seconds is accepted (immediate next set)',
    file: 'src/lib/prescriptions.ts',
    find: '  if (!Number.isFinite(input) || input < 0 || input > 900) {',
    replace: '  if (!Number.isFinite(input) || input <= 0 || input > 900) {',
    test: 'src/lib/prescriptions.test.ts',
  },
  {
    id: 'volume-warmup-excluded',
    behaviour: 'Warm-up sets never count toward weekly volume',
    file: 'src/lib/volume.ts',
    find: "  return ex.sets.filter((s) => s.completed && s.type !== 'warmup');",
    replace: '  return ex.sets.filter((s) => s.completed);',
    test: 'src/lib/volume.test.ts',
  },
  {
    id: 'volume-secondary-half',
    behaviour: 'A secondary muscle receives half a set of credit',
    file: 'src/lib/volume.ts',
    find: '          out[group] += count * 0.5;',
    replace: '          out[group] += count;',
    test: 'src/lib/volume.test.ts',
  },
  {
    id: 'acwr-four-weeks',
    behaviour: 'ACWR needs four complete previous weeks before showing a ratio',
    file: 'src/lib/volume.ts',
    find: 'export const ACWR_MIN_WEEKS = 4;',
    replace: 'export const ACWR_MIN_WEEKS = 2;',
    test: 'src/lib/volume.test.ts',
  },
  {
    id: 'plateau-threshold',
    behaviour: 'A trend under 1% is flagged as a plateau',
    file: 'src/lib/plateau.ts',
    find: 'export const PLATEAU_THRESHOLD_PCT = 1;',
    replace: 'export const PLATEAU_THRESHOLD_PCT = 5;',
    test: 'src/lib/plateau.test.ts',
  },
  {
    id: 'plateau-stale-gap',
    behaviour: 'An exercise idle for more than six weeks is stale, not plateaued',
    file: 'src/lib/plateau.ts',
    find: 'export const PLATEAU_MAX_GAP_DAYS = 42;',
    replace: 'export const PLATEAU_MAX_GAP_DAYS = 400;',
    test: 'src/lib/plateau.test.ts',
  },
  {
    id: 'standards-threshold-inclusive',
    behaviour: 'A ratio exactly on a standard threshold lands in the higher band',
    file: 'src/lib/standards.ts',
    find: "  if (ratio >= thresholds[3]) return 'elite';",
    replace: "  if (ratio > thresholds[3]) return 'elite';",
    test: 'src/lib/standards.test.ts',
  },
  {
    id: 'projection-min-points',
    behaviour: 'A projection needs six data points',
    file: 'src/lib/projection.ts',
    find: 'export const PROJECTION_MIN_POINTS = 6;',
    replace: 'export const PROJECTION_MIN_POINTS = 3;',
    test: 'src/lib/projection.test.ts',
  },
  {
    id: 'records-days-standing',
    behaviour: 'A record set today has stood for zero days',
    file: 'src/lib/records.ts',
    find: '  return Math.max(0, calendarDaysBetween(achieved, now));',
    replace: '  return Math.max(0, calendarDaysBetween(achieved, now) + 1);',
    test: 'src/lib/records.test.ts',
  },
  {
    id: 'search-empty-query',
    behaviour: 'An empty history search returns the unfiltered list',
    file: 'src/lib/search.ts',
    find: '  if (!query) return filtered;',
    replace: '  if (!query) return [];',
    test: 'src/lib/search.test.ts',
  },
  {
    id: 'pain-severe-after-expiry',
    behaviour: 'An expired severe pain flag keeps excluding until explicitly cleared',
    file: 'src/lib/pain.ts',
    find: "  return flag.severity === 'severe';",
    replace: '  return false;',
    test: 'src/lib/pain.test.ts',
  },
  {
    id: 'equipment-second-piece',
    behaviour: 'A pull-up requires a bar in addition to the seeded tag',
    file: 'src/lib/equipment.ts',
    find: "  ex_pull_up: ['Barbell'],",
    replace: '  ex_pull_up: [],',
    test: 'src/lib/equipment.test.ts',
  },
  {
    id: 'generator-two-per-group',
    behaviour: 'The generator picks two exercises for every targeted muscle group',
    file: 'src/lib/generator.ts',
    find: '    const perGroup = 2;',
    replace: '    const perGroup = 1;',
    test: 'src/lib/generator.test.ts',
  },
  {
    id: 'program-deload-multiplier',
    behaviour: 'A deload week prescribes 60% of the sets',
    file: 'src/lib/program.ts',
    find: 'export const DELOAD_SETS_MULTIPLIER = 0.6;',
    replace: 'export const DELOAD_SETS_MULTIPLIER = 0.8;',
    test: 'src/lib/program.test.ts',
  },
  {
    id: 'program-award-after-all-complete',
    behaviour: 'A block is only awarded once every scheduled session is complete',
    file: 'src/lib/data/programs.ts',
    find: "  if (sessions.some((s) => s.status !== 'completed')) return 0;",
    replace: '  if (false) return 0;',
    test: 'src/lib/features.integration.test.ts',
  },
  {
    id: 'superset-rest-last-only',
    behaviour: 'Superset rest only fires after the final exercise of a round',
    file: 'src/lib/timers.ts',
    find: '  return isLastInRound(state);',
    replace: '  return true;',
    test: 'src/lib/timers.test.ts',
  },
  {
    id: 'digest-muted-kinds',
    behaviour: 'Muted notification kinds are excluded from the digest',
    file: 'src/lib/digest.ts',
    find: '    .filter((n) => !muted.has(n.type))',
    replace: '    .filter(() => true)',
    test: 'src/lib/digest.test.ts',
  },
  {
    id: 'voice-ambiguous-rejected',
    behaviour: 'An ambiguous voice phrase with extra numbers is rejected',
    file: 'src/lib/voice.ts',
    find: '  if (parts.length !== 2) {',
    replace: '  if (parts.length < 2) {',
    test: 'src/lib/voice.test.ts',
  },
  {
    id: 'transfer-future-schema',
    behaviour: 'A transfer code from a newer schema version is refused',
    file: 'src/lib/transfer.ts',
    find: '  if (envelope.schemaVersion > SCHEMA_VERSION) {',
    replace: '  if (false) {',
    test: 'src/lib/transfer.test.ts',
  },
  {
    id: 'transfer-adopt-owner',
    behaviour: 'Imported records are re-owned by the account that imports them',
    file: 'src/lib/transfer.ts',
    find: '      row.userId = userId;',
    replace: '      row.userId = row.userId;',
    test: 'src/lib/transfer.test.ts',
  },
  {
    id: 'transfer-adopt-xp-dedupe',
    behaviour: 'Import does not credit the same XP refId twice',
    file: 'src/lib/transfer.ts',
    find: '    copy.xp = copy.xp.filter((t) => !refIds.has(t.refId) && !xpIds.has(t.id));',
    replace: '    copy.xp = copy.xp.filter((t) => !xpIds.has(t.id));',
    test: 'src/lib/transfer.test.ts',
  },
  {
    id: 'transfer-summary-count',
    behaviour: 'The confirmation summary counts only records that are new',
    file: 'src/lib/transfer.ts',
    find: '  return rows.filter((r) => !ids.has(r.id));',
    replace: '  return rows;',
    test: 'src/lib/transfer.test.ts',
  },
  {
    id: 'transfer-summary-names',
    behaviour: 'The confirmation panel names the routines and workouts it will add',
    file: 'src/lib/transfer.ts',
    find: '    routineNames: routineRows.map((r) => r.name),',
    replace: '    routineNames: [],',
    test: 'src/lib/transfer.test.ts',
  },
  {
    id: 'notifier-once',
    behaviour: 'The rest notification fires at most once per timer key',
    file: 'src/lib/wakeLock.ts',
    find: '      if (fired.has(key)) return false;',
    replace: '      if (false) return false;',
    test: 'src/lib/wakeLock.test.ts',
  },
  {
    id: 'photo-size-limit',
    behaviour: 'Photos larger than 2 MB are rejected',
    file: 'src/lib/photos.ts',
    find: '  if (input.size > MAX_PHOTO_BYTES) {',
    replace: '  if (input.size > MAX_PHOTO_BYTES * 2) {',
    test: 'src/lib/photos.test.ts',
  },
  {
    id: 'print-sheet-no-interactive',
    behaviour: 'The printable sheet model carries no interactive state',
    file: 'src/lib/printSheet.ts',
    find: '    interactiveState: false,',
    replace: '    interactiveState: true,',
    test: 'src/lib/printSheet.test.ts',
  },
];

function runTests(testFile) {
  const result = spawnSync(`npx vitest run ${testFile} --silent --reporter=dot`, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    timeout: 240_000,
  });
  if (result.error) return { status: null, output: String(result.error) };
  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

const results = [];

for (const mutation of MUTATIONS) {
  const path = join(ROOT, mutation.file);
  const original = readFileSync(path, 'utf8');
  const needle = mutation.find;
  const occurrences = original.split(needle).length - 1;

  if (occurrences !== 1) {
    results.push({
      ...mutation,
      outcome: occurrences === 0 ? 'NOT-FOUND' : `AMBIGUOUS(${occurrences})`,
      detail: 'Mutation target did not match exactly once; nothing was changed.',
      restored: true,
    });
    console.log(`?  ${mutation.id}: target matched ${occurrences} times`);
    continue;
  }

  let outcome = 'ERROR';
  let detail = '';
  let restored = false;
  try {
    writeFileSync(path, original.replace(needle, mutation.replace));
    const run = runTests(mutation.test);
    if (run.status === null) {
      outcome = 'ERROR';
      detail = 'Test run failed to start or timed out.';
    } else if (run.status === 0) {
      outcome = 'SURVIVED';
      detail = 'The focused suite still passed with the behaviour broken.';
    } else {
      outcome = 'KILLED';
      detail = 'The focused suite failed (behaviour is guarded).';
    }
  } finally {
    writeFileSync(path, original);
    restored = readFileSync(path, 'utf8') === original;
  }

  results.push({ ...mutation, outcome, detail, restored });
  console.log(`${outcome === 'KILLED' ? '✓' : '✗'} ${mutation.id}: ${outcome}`);
}

const killed = results.filter((r) => r.outcome === 'KILLED').length;
const survived = results.filter((r) => r.outcome === 'SURVIVED' && !r.equivalent);
const equivalent = results.filter((r) => r.outcome === 'SURVIVED' && r.equivalent);
const errored = results.filter((r) => !['KILLED', 'SURVIVED'].includes(r.outcome));
const date = new Date().toISOString().slice(0, 10);

const lines = [
  '# Mutation / Sabotage Audit',
  '',
  `Generated ${date} by \`node scripts/mutation-audit.mjs\` (no new dependencies).`,
  '',
  'Each row rewrites one implementation line to break a single protected behaviour,',
  'runs only the focused test file, then restores the original source byte-for-byte.',
  '',
  '- **KILLED** — the suite failed with the mutation applied, so the behaviour is guarded.',
  '- **SURVIVED** — the suite still passed, so that behaviour is not really tested.',
  '- **NOT-FOUND / AMBIGUOUS / ERROR** — the harness could not apply or verify the mutation.',
  '',
  `**Result: ${killed} killed, ${survived.length} survived, ${equivalent.length} equivalent, ${errored.length} harness errors, of ${results.length} mutations.**`,
  '',
  '| # | Behaviour under test | File | Mutation | Focused suite | Result |',
  '| - | -------------------- | ---- | -------- | ------------- | ------ |',
  ...results.map((r, i) => {
    const mutation = `${r.find.trim().slice(0, 70).replace(/\|/g, '\\|')} → ${r.replace
      .trim()
      .slice(0, 40)
      .replace(/\|/g, '\\|')}`;
    return `| ${i + 1} | ${r.behaviour} | \`${r.file}\` | \`${mutation}\` | \`${r.test}\` | **${r.outcome}** |`;
  }),
  '',
];

if (survived.length) {
  lines.push('## Survived mutations (test gaps)', '');
  survived.forEach((r) => lines.push(`- **${r.id}** — ${r.behaviour} (\`${r.file}\`)`));
  lines.push('');
} else {
  lines.push('## Survived mutations', '', 'None — every mutated behaviour was detected.', '');
}

if (equivalent.length) {
  lines.push(
    '## Equivalent mutants',
    '',
    'Breaks nothing observable, so no test can detect it:',
    '',
  );
  equivalent.forEach((r) =>
    lines.push(`- **${r.id}** — ${r.behaviour} (\`${r.file}\`): redundant guard.`),
  );
  lines.push('');
}

if (errored.length) {
  lines.push('## Harness errors', '');
  errored.forEach((r) => lines.push(`- **${r.id}** — ${r.outcome}: ${r.detail}`));
  lines.push('');
}

const notRestored = results.filter((r) => r.restored === false);
lines.push(
  '## Source integrity',
  '',
  notRestored.length
    ? `WARNING: ${notRestored.length} file(s) may not have been restored — check git diff before continuing.`
    : 'All mutated files were restored and verified byte-for-byte against the originals.',
  '',
);

writeFileSync(REPORT, lines.join('\n'));

console.log(
  `\n${killed}/${results.length} mutations killed (${equivalent.length} equivalent, ${survived.length} survived).`,
);
console.log(
  survived.length ? `Survived: ${survived.map((r) => r.id).join(', ')}` : 'No survivors.',
);
console.log(`Report: ${REPORT}`);

if (notRestored.length) process.exitCode = 1;
