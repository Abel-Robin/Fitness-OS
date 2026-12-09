import { describe, expect, it } from 'vitest';
import { buildDigest, digestSummary, muteKind } from './digest';
import type { Notification } from './types';

const at = (day: number, hour: number) => new Date(2026, 0, day, hour, 9, 0).toISOString();

function note(
  id: string,
  type: Notification['type'],
  over: Partial<Notification> = {},
): Notification {
  return {
    id,
    userId: 'u1',
    type,
    title: id,
    body: '',
    href: '/dashboard',
    read: false,
    createdAt: at(10, 9),
    ...over,
  };
}

describe('notification digest', () => {
  const now = new Date(2026, 0, 10, 18, 0, 0);
  const rows = [
    note('n1', 'workout'),
    note('n2', 'workout', { createdAt: at(10, 10) }),
    note('n3', 'pr'),
    note('n4', 'pr', { read: true }),
    note('n5', 'like', { createdAt: at(9, 23) }),
  ];

  it('groups unread notifications of the same day by kind', () => {
    const groups = buildDigest({ notifications: rows, now });
    expect(groups.map((g) => [g.type, g.count])).toEqual([
      ['workout', 2],
      ['pr', 1],
    ]);
    // Newest first inside a group.
    expect(groups[0].notifications.map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(groups[0].id).toBe('digest:2026-01-10:workout');
  });

  it('is idempotent and never marks anything read', () => {
    const first = buildDigest({ notifications: rows, now });
    const second = buildDigest({ notifications: rows, now });
    expect(second).toEqual(first);
    expect(rows.every((n) => n.read === (n.id === 'n4'))).toBe(true);
  });

  it('mutes a kind from the digest without touching the list', () => {
    const muted = muteKind([], 'pr');
    expect(muted).toEqual(['pr']);
    const groups = buildDigest({ notifications: rows, now, muted });
    expect(groups.map((g) => g.type)).toEqual(['workout']);
    expect(rows.filter((n) => n.type === 'pr')).toHaveLength(2);
    expect(muteKind(muted, 'pr')).toEqual([]);
  });

  it('is empty rather than misleading when there is nothing to group', () => {
    const groups = buildDigest({ notifications: [], now });
    expect(groups).toEqual([]);
    expect(digestSummary(groups)).toBe('Nothing new to group today.');
  });
});
