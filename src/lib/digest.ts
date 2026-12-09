import type { Notification, NotificationType } from './types';
import { dayKey } from './week';

/**
 * Daily notification digest: a pure grouping over the existing notification
 * model. It never marks anything read and never duplicates the underlying
 * notifications — the digest is a derived view with stable ids.
 */

export interface DigestGroup {
  id: string;
  day: string;
  type: NotificationType;
  count: number;
  notifications: Notification[];
  title: string;
}

export const DIGEST_KIND_LABEL: Record<NotificationType, string> = {
  workout: 'Sessions',
  pr: 'Personal records',
  achievement: 'Achievements',
  goal: 'Goals',
  challenge: 'Challenges',
  friend_request: 'Friend requests',
  friend_accept: 'New friends',
  like: 'Likes',
  comment: 'Comments',
  system: 'System',
};

export function buildDigest(input: {
  notifications: Notification[];
  now: Date;
  muted?: NotificationType[];
  /** Only unread notifications are grouped. */
  includeRead?: boolean;
}): DigestGroup[] {
  const day = dayKey(input.now);
  const muted = new Set(input.muted ?? []);
  const groups = new Map<NotificationType, Notification[]>();

  input.notifications
    .filter((n) => (input.includeRead ? true : !n.read))
    .filter((n) => !muted.has(n.type))
    .filter((n) => dayKey(new Date(n.createdAt)) === day)
    .forEach((n) => {
      const rows = groups.get(n.type) ?? [];
      rows.push(n);
      groups.set(n.type, rows);
    });

  return [...groups.entries()]
    .map(([type, rows]) => {
      const ordered = [...rows].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id),
      );
      return {
        id: `digest:${day}:${type}`,
        day,
        type,
        count: ordered.length,
        notifications: ordered,
        title: DIGEST_KIND_LABEL[type],
      };
    })
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/** Stable, deterministic summary line for a digest. */
export function digestSummary(groups: DigestGroup[]): string {
  if (!groups.length) return 'Nothing new to group today.';
  const total = groups.reduce((a, g) => a + g.count, 0);
  return `${total} update${total === 1 ? '' : 's'} across ${groups.length} ${
    groups.length === 1 ? 'category' : 'categories'
  }.`;
}

/** Toggling a kind removes it from the digest without touching the list. */
export function muteKind(muted: NotificationType[], type: NotificationType): NotificationType[] {
  return muted.includes(type) ? muted.filter((t) => t !== type) : [...muted, type];
}
