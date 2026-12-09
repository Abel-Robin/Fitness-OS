import { beforeEach, describe, expect, it } from 'vitest';
import {
  db,
  persist,
  write,
  subscribe,
  getVersion,
  __resetCacheForTests,
  replaceDatabase,
  clearDatabase,
  table,
  insertRow,
  updateRow,
  deleteRow,
  findBy,
  filterBy,
  seedOnce,
} from './store';
import * as utils from './utils';

describe('store + utils', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
  });

  it('read/write/migrate/cache', () => {
    const v = getVersion();
    expect(typeof v).toBe('number');
    const before = db();
    write((d) => {
      d.profiles.push({
        id: 'p1',
        username: 'u',
        displayName: 'U',
        email: 'e@x.com',
        emailLower: 'e@x.com',
        bio: '',
        privacy: { profile: 'public', workouts: 'public' },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as any);
    });
    expect(db().profiles.length).toBeGreaterThanOrEqual(1);
    // subscribe
    let called = false;
    const unsub = subscribe(() => {
      called = true;
    });
    write((d) => {
      d.profiles = d.profiles;
    });
    expect(called).toBe(true);
    unsub();
    // table/insert/update/delete
    const t = table('profiles');
    expect(Array.isArray(t)).toBe(true);
    const row = insertRow('profiles', { id: 'p2', username: 'u2' } as any);
    expect(row.id).toBe('p2');
    updateRow('profiles', 'p2', { username: 'u3' } as any);
    expect(findBy('profiles', (r: any) => r.id === 'p2')?.username).toBe('u3');
    expect(filterBy('profiles', (r: any) => r.id === 'p2').length).toBe(1);
    deleteRow('profiles', 'p2');
    expect(findBy('profiles', (r: any) => r.id === 'p2')).toBeUndefined();
    // replace/clear
    replaceDatabase(db());
    clearDatabase();
    expect(db().profiles.length).toBe(0);
    void before;
    void persist;
    void seedOnce;
  });

  it('utils basic', () => {
    expect(utils.uid('x')).toContain('x');
    expect(utils.nowISO()).toBeTruthy();
    expect(utils.toDateKey(new Date())).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(utils.addDays(new Date('2026-01-01'), 1).toISOString().slice(0, 10)).toBe('2026-01-02');
    expect(utils.startOfWeek(new Date())).toBeTruthy();
    expect(utils.startOfMonth(new Date())).toBeTruthy();
    expect(utils.formatNumber(1234)).toBeTruthy();
    expect(utils.displayWeight(10, 'kg')).toBeTruthy();
    expect(utils.toKg(2.2046, 'lb')).toBeCloseTo(1, 1);
    expect(utils.formatWeight(10, 'kg')).toBeTruthy();
    expect(utils.formatVolume(1000, 'kg')).toBeTruthy();
    expect(utils.formatDuration(65)).toBeTruthy();
    expect(utils.formatClock(65)).toBeTruthy();
    expect(utils.timeAgo(new Date().toISOString())).toBeTruthy();
    expect(utils.prettyDate(new Date().toISOString())).toBeTruthy();
    expect(utils.estimate1RM(100, 5)).toBeGreaterThan(100);
    expect(utils.clamp(5, 0, 10)).toBe(5);
    expect(utils.completionXpForSets(3)).toBeGreaterThan(0);
    expect(utils.sum([1, 2, 3])).toBe(6);
    expect(utils.average([1, 2, 3])).toBe(2);
    expect(utils.pct(1, 4)).toBe(25);
    expect(utils.levelForXp(100)).toBeGreaterThanOrEqual(1);
    expect(utils.xpForLevel(2)).toBeGreaterThan(0);
    expect(utils.levelProgress(100)).toBeTruthy();
    expect(utils.initials('John Doe')).toBe('JD');
    expect(utils.accentFor('a')).toBeTruthy();
    expect(utils.KG_TO_LB).toBeGreaterThan(2);
    expect(Array.isArray(utils.ACCENTS)).toBe(true);
  });
});
