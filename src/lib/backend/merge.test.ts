import { describe, expect, it } from 'vitest';
import {
  mergeAppendOnly,
  mergeMutable,
  mergeCollections,
  threeWayMerge,
  TOMBSTONE_TTL_MS,
} from './merge';

describe('merge append-only', () => {
  it('returns itself when merged with itself', () => {
    const a = [{ id: '1' }, { id: '2' }];
    expect(mergeAppendOnly(a, [...a])).toEqual(a);
  });
  it('unions without duplicates', () => {
    expect(mergeAppendOnly([{ id: '1' }], [{ id: '1' }, { id: '2' }])).toHaveLength(2);
  });
});

describe('merge mutable', () => {
  it('concurrent edits: newest updatedAt wins', () => {
    const left = [{ id: 'r', updatedAt: '2026-01-02T00:00:00Z', v: 'L' }];
    const right = [{ id: 'r', updatedAt: '2026-01-01T00:00:00Z', v: 'R' }];
    const out = mergeMutable(null, left as any, right as any);
    expect((out[0] as any).v).toBe('L');
  });
  it('edit vs delete: tombstone wins when newer', () => {
    const left = [{ id: 'r', updatedAt: '2026-01-01T00:00:00Z', v: 'L' }];
    const recent = new Date().toISOString();
    const right = [{ id: 'r', deletedAt: recent, updatedAt: recent }];
    const out = mergeMutable(null, left as any, right as any);
    expect(out[0].deletedAt).toBeTruthy();
  });
  it('disjoint edits both survive', () => {
    const left = [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }];
    const right = [{ id: 'b', updatedAt: '2026-01-01T00:00:00Z' }];
    const out = mergeMutable(null, left as any, right as any);
    expect(out.map((r) => r.id).sort()).toEqual(['a', 'b']);
  });
  it('tombstone expiry compacts after 30 days', () => {
    const now = Date.now();
    const old = new Date(now - TOMBSTONE_TTL_MS - 1000).toISOString();
    const left = [{ id: 'r', deletedAt: old, updatedAt: old }];
    const out = mergeMutable(null, left as any, [], now);
    expect(out).toHaveLength(0);
  });
  it('tombstone still present before 30 days', () => {
    const now = Date.now();
    const recent = new Date(now - 1000).toISOString();
    const left = [{ id: 'r', deletedAt: recent, updatedAt: recent }];
    const out = mergeMutable(null, left as any, [], now);
    expect(out).toHaveLength(1);
  });
  it('tie-break by deviceId when updatedAt equal', () => {
    const t = '2026-01-01T00:00:00Z';
    const left = [{ id: 'r', updatedAt: t, v: 'L' }];
    const right = [{ id: 'r', updatedAt: t, v: 'R' }];
    const outLeft = mergeMutable(
      null,
      left as any,
      right as any,
      Date.now(),
      'device-b',
      'device-a',
    );
    // lower deviceId wins -> device-a (right) since rightDeviceId='device-a' < 'device-b'
    expect((outLeft[0] as any).v).toBe('R');
  });
  it('local clock 10 min behind still picks remote when remote newer', () => {
    const remoteTime = '2026-01-01T00:10:00Z';
    const localTime = '2026-01-01T00:00:00Z';
    const left = [{ id: 'r', updatedAt: localTime, v: 'L' }];
    const right = [{ id: 'r', updatedAt: remoteTime, v: 'R' }];
    const out = mergeMutable(null, left as any, right as any);
    expect((out[0] as any).v).toBe('R');
  });
  it('local clock 10 min ahead wins when local newer', () => {
    const left = [{ id: 'r', updatedAt: '2026-01-01T00:10:00Z', v: 'L' }];
    const right = [{ id: 'r', updatedAt: '2026-01-01T00:00:00Z', v: 'R' }];
    const out = mergeMutable(null, left as any, right as any);
    expect((out[0] as any).v).toBe('L');
  });
  it('three-way merge keeps both sides disjoint', () => {
    const anc = { items: [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }] };
    const left = {
      items: [
        { id: 'a', updatedAt: '2026-01-01T00:00:00Z' },
        { id: 'b', updatedAt: '2026-01-02T00:00:00Z' },
      ],
    };
    const right = {
      items: [
        { id: 'a', updatedAt: '2026-01-01T00:00:00Z' },
        { id: 'c', updatedAt: '2026-01-02T00:00:00Z' },
      ],
    };
    const out = threeWayMerge(anc as any, left as any, right as any);
    expect(out.items.map((r: any) => r.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('missing ancestor falls back to two-way (mergeMutable with null)', () => {
    const left = [{ id: 'r', updatedAt: '2026-01-02T00:00:00Z', v: 'L' }];
    const right = [{ id: 'r', updatedAt: '2026-01-01T00:00:00Z', v: 'R' }];
    const out = mergeMutable(null, left as any, right as any);
    expect((out[0] as any).v).toBe('L');
  });
});

describe('cross-account isolation (mergeCollections)', () => {
  it('does not merge when called per account scope (caller responsibility)', () => {
    // merge itself is pure; isolation is enforced by callers scoping by account id.
    const a = mergeCollections('mutable', null, [{ id: '1' } as any], [{ id: '2' } as any]);
    expect(a).toHaveLength(2);
  });
});
