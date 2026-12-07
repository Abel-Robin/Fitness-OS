import type { Notification, NotificationType } from '../types';
import { filterBy, write } from '../store';
import { nowISO, uid } from '../utils';

export function notify(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  href = '/dashboard',
  actorId?: string,
) {
  const row: Notification = {
    id: uid('ntf'),
    userId,
    type,
    title,
    body,
    href,
    read: false,
    actorId,
    createdAt: nowISO(),
  };
  write((d) => d.notifications.push(row));
  return row;
}

export function notificationsFor(userId: string): Notification[] {
  return filterBy('notifications', (n) => n.userId === userId).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function unreadCount(userId: string): number {
  return filterBy('notifications', (n) => n.userId === userId && !n.read).length;
}

export function markRead(id: string) {
  write((d) => {
    const n = d.notifications.find((x) => x.id === id);
    if (n) n.read = true;
  });
}

export function markAllRead(userId: string) {
  write((d) => {
    d.notifications.forEach((n) => {
      if (n.userId === userId) n.read = true;
    });
  });
}

export function clearRead(userId: string) {
  write((d) => {
    d.notifications = d.notifications.filter((n) => n.userId !== userId || !n.read);
  });
}

export function dismiss(id: string) {
  write((d) => {
    d.notifications = d.notifications.filter((n) => n.id !== id);
  });
}
