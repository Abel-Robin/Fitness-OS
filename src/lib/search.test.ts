import { describe, expect, it } from 'vitest';
import { foldText, parseTagInput, searchSessions, type SearchableWorkout } from './search';

function session(
  id: string,
  name: string,
  opts: Partial<SearchableWorkout> = {},
): SearchableWorkout {
  return {
    id,
    name,
    notes: '',
    tags: [],
    startedAt: `2026-01-0${id.length}T10:00:00`,
    endedAt: `2026-01-0${id.length}T11:00:00`,
    exercises: [],
    ...opts,
  };
}

const corpus: SearchableWorkout[] = [
  session('a', 'Push day', {
    tags: ['Push', 'Heavy'],
    exercises: [{ exerciseId: 'ex_barbell_bench_press', name: 'Barbell Bench Press' }],
    endedAt: '2026-01-05T11:00:00',
  }),
  session('b', 'Leg Day', {
    tags: ['Leg Day'],
    exercises: [{ exerciseId: 'ex_back_squat', name: 'Back Squat' }],
    endedAt: '2026-01-06T11:00:00',
  }),
  session('c', 'Café circuit', {
    notes: 'Felt strong, café afterwards',
    tags: ['Conditioning'],
    endedAt: '2026-01-07T11:00:00',
  }),
];

describe('history search', () => {
  it('folds case and accents and searches names, exercises and notes', () => {
    expect(foldText('Café')).toBe('cafe');
    expect(searchSessions(corpus, { query: 'CAFE' }).map((w) => w.id)).toContain('c');
    expect(searchSessions(corpus, { query: 'squat' }).map((w) => w.id)).toEqual(['b']);
    expect(searchSessions(corpus, { query: 'bench' }).map((w) => w.id)).toEqual(['a']);
  });

  it('matches a tag only as a whole tag', () => {
    expect(searchSessions(corpus, { tag: 'Push' }).map((w) => w.id)).toEqual(['a']);
    expect(searchSessions(corpus, { tag: 'Leg Day' }).map((w) => w.id)).toEqual(['b']);
    // "Leg" is a substring of the tag "Leg Day" and must not match it.
    expect(searchSessions(corpus, { tag: 'Leg' })).toEqual([]);
    // "eav" is only a fragment of the tag "Heavy"; no name, note or exercise
    // contains it, so a partial tag cannot match.
    expect(searchSessions(corpus, { query: 'eav' })).toEqual([]);
  });

  it('returns the unfiltered list in its existing order for an empty query', () => {
    expect(searchSessions(corpus, { query: '   ' }).map((w) => w.id)).toEqual(['a', 'b', 'c']);
    expect(searchSessions(corpus).map((w) => w.id)).toEqual(['a', 'b', 'c']);
  });

  it('filters by exercise and ranks name matches above notes', () => {
    expect(searchSessions(corpus, { exerciseId: 'ex_back_squat' }).map((w) => w.id)).toEqual(['b']);
    const ranked = searchSessions(corpus, { query: 'day' });
    // Both a and b contain "day"; b's name is "Leg Day" (contains, +3) and a's
    // is "Push day" (+3), so recency breaks the tie → b (6 Jan) first.
    expect(ranked.map((w) => w.id)).toEqual(['b', 'a']);
  });

  it('normalises tag input into a de-duplicated list', () => {
    expect(parseTagInput(' Push, heavy , PUSH , Leg Day ')).toEqual(['Push', 'heavy', 'Leg Day']);
  });
});
