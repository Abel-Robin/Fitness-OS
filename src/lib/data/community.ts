import type { Friendship, Post, Profile } from '../types';
import { db, filterBy, findBy, write } from '../store';
import { nowISO, uid } from '../utils';
import { notify } from './notifications';
import { settingsFor } from './settings';

export function acceptedFriendship(a: string, b: string): Friendship | undefined {
  return findBy(
    'friendships',
    (f) =>
      f.status === 'accepted' &&
      ((f.requesterId === a && f.addresseeId === b) ||
        (f.requesterId === b && f.addresseeId === a)),
  );
}

export function friendshipBetween(a: string, b: string): Friendship | undefined {
  return findBy(
    'friendships',
    (f) =>
      (f.requesterId === a && f.addresseeId === b) || (f.requesterId === b && f.addresseeId === a),
  );
}

export function isBlocked(a: string, b: string): boolean {
  return Boolean(
    findBy(
      'friendships',
      (f) =>
        f.status === 'blocked' &&
        ((f.requesterId === a && f.addresseeId === b) ||
          (f.requesterId === b && f.addresseeId === a)),
    ),
  );
}

export function friendsOf(userId: string): Profile[] {
  const ids = filterBy(
    'friendships',
    (f) => f.status === 'accepted' && (f.requesterId === userId || f.addresseeId === userId),
  ).map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId));
  return ids
    .map((id) => db().profiles.find((p) => p.id === id && !p.deletedAt))
    .filter((p): p is Profile => Boolean(p));
}

export function incomingRequests(userId: string): { friendship: Friendship; profile: Profile }[] {
  return filterBy('friendships', (f) => f.addresseeId === userId && f.status === 'pending')
    .map((friendship) => {
      const profile = db().profiles.find((p) => p.id === friendship.requesterId);
      return profile ? { friendship, profile } : null;
    })
    .filter((x): x is { friendship: Friendship; profile: Profile } => Boolean(x));
}

export function outgoingRequests(userId: string): { friendship: Friendship; profile: Profile }[] {
  return filterBy('friendships', (f) => f.requesterId === userId && f.status === 'pending')
    .map((friendship) => {
      const profile = db().profiles.find((p) => p.id === friendship.addresseeId);
      return profile ? { friendship, profile } : null;
    })
    .filter((x): x is { friendship: Friendship; profile: Profile } => Boolean(x));
}

export function searchMembers(userId: string, query: string): Profile[] {
  const q = query.trim().toLowerCase();
  return db().profiles.filter(
    (p) =>
      p.id !== userId &&
      !p.deletedAt &&
      p.privacy.profile !== 'private' &&
      (!q || p.usernameLower.includes(q) || p.displayName.toLowerCase().includes(q)),
  );
}

export function sendFriendRequest(requesterId: string, addresseeId: string): Friendship {
  if (requesterId === addresseeId) throw new Error('You cannot add yourself.');
  if (isBlocked(requesterId, addresseeId)) throw new Error('This member is not available.');
  const existing = friendshipBetween(requesterId, addresseeId);
  if (existing) {
    if (existing.status === 'accepted') throw new Error('You are already friends.');
    if (existing.status === 'pending')
      throw new Error(
        existing.requesterId === requesterId
          ? 'Request already sent.'
          : 'They already sent you a request.',
      );
    if (existing.status === 'blocked') throw new Error('This member is not available.');
    write((d) => {
      const f = d.friendships.find((x) => x.id === existing.id);
      if (!f) return;
      f.status = 'pending';
      f.requesterId = requesterId;
      f.addresseeId = addresseeId;
      f.updatedAt = nowISO();
    });
    if (settingsFor(addresseeId).notifications.friendActivity) {
      notify(
        addresseeId,
        'friend_request',
        'New friend request',
        'Someone wants to train with you.',
        '/community',
        requesterId,
      );
    }
    return existing;
  }
  const row: Friendship = {
    id: uid('fr'),
    requesterId,
    addresseeId,
    status: 'pending',
    createdAt: nowISO(),
    updatedAt: nowISO(),
  };
  write((d) => d.friendships.push(row));
  if (settingsFor(addresseeId).notifications.friendActivity) {
    notify(
      addresseeId,
      'friend_request',
      'New friend request',
      'Someone wants to train with you.',
      '/community',
      requesterId,
    );
  }
  return row;
}

export function acceptFriendRequest(friendshipId: string, userId: string) {
  let requester: string | null = null;
  write((d) => {
    const f = d.friendships.find((x) => x.id === friendshipId);
    if (!f || f.addresseeId !== userId) return;
    f.status = 'accepted';
    f.updatedAt = nowISO();
    requester = f.requesterId;
  });
  if (requester) {
    const me = db().profiles.find((p) => p.id === userId);
    if (settingsFor(requester).notifications.friendActivity) {
      notify(
        requester,
        'friend_accept',
        'Friend request accepted',
        `${me?.displayName ?? 'A member'} accepted your request.`,
        '/community',
        userId,
      );
    }
    // Refresh friend achievements on both sides.
  }
}

export function declineFriendRequest(friendshipId: string, userId: string) {
  write((d) => {
    const f = d.friendships.find((x) => x.id === friendshipId);
    if (!f || f.addresseeId !== userId) return;
    f.status = 'declined';
    f.updatedAt = nowISO();
  });
}

export function cancelFriendRequest(friendshipId: string, userId: string) {
  write((d) => {
    d.friendships = d.friendships.filter(
      (f) => !(f.id === friendshipId && f.requesterId === userId),
    );
  });
}

export function removeFriend(userId: string, otherId: string) {
  const f = acceptedFriendship(userId, otherId);
  if (!f) return;
  write((d) => {
    d.friendships = d.friendships.filter((x) => x.id !== f.id);
  });
}

export function blockUser(userId: string, targetId: string) {
  const existing = friendshipBetween(userId, targetId);
  write((d) => {
    if (existing) {
      const f = d.friendships.find((x) => x.id === existing.id);
      if (f) {
        f.status = 'blocked';
        f.requesterId = userId;
        f.addresseeId = targetId;
        f.updatedAt = nowISO();
      }
    } else {
      d.friendships.push({
        id: uid('fr'),
        requesterId: userId,
        addresseeId: targetId,
        status: 'blocked',
        createdAt: nowISO(),
        updatedAt: nowISO(),
      });
    }
    // Remove pending requests between the two accounts.
    d.friendships = d.friendships.filter(
      (f) =>
        !(
          f.status === 'pending' &&
          ((f.requesterId === userId && f.addresseeId === targetId) ||
            (f.requesterId === targetId && f.addresseeId === userId))
        ),
    );
  });
}

export function unblockUser(userId: string, targetId: string) {
  write((d) => {
    d.friendships = d.friendships.filter(
      (f) => !(f.status === 'blocked' && f.requesterId === userId && f.addresseeId === targetId),
    );
  });
}

export function blockedUsers(userId: string): Profile[] {
  return filterBy('friendships', (f) => f.status === 'blocked' && f.requesterId === userId)
    .map((f) => db().profiles.find((p) => p.id === f.addresseeId))
    .filter((p): p is Profile => Boolean(p));
}

export function reportUser(reporterId: string, targetUserId: string, reason: string) {
  write((d) => {
    d.reports.push({
      id: uid('rep'),
      reporterId,
      targetUserId,
      reason,
      createdAt: nowISO(),
    });
  });
}

/* ------------------------------ Feed ------------------------------ */

export function canViewPost(viewerId: string | null, post: Post): boolean {
  if (post.deletedAt) return false;
  const author = db().profiles.find((p) => p.id === post.userId);
  if (!author || author.deletedAt) return false;
  if (viewerId === post.userId) return true;
  if (viewerId && isBlocked(viewerId, post.userId)) return false;
  if (viewerId && author.privacy.profile === 'private' && !acceptedFriendship(viewerId, author.id))
    return false;
  const friend = viewerId ? Boolean(acceptedFriendship(viewerId, author.id)) : false;
  if (post.visibility === 'private') return false;
  if (post.visibility === 'friends') return friend;
  return true;
}

export function feedFor(viewerId: string): Post[] {
  return db()
    .posts.filter((p) => canViewPost(viewerId, p))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function postsBy(userId: string, viewerId: string): Post[] {
  return db()
    .posts.filter((p) => p.userId === userId && canViewPost(viewerId, p))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createPost(
  userId: string,
  input: { body: string; kind?: Post['kind']; visibility?: Post['visibility'] },
): Post {
  const post: Post = {
    id: uid('post'),
    userId,
    kind: input.kind ?? 'text',
    body: input.body.trim(),
    workoutId: null,
    visibility: input.visibility ?? settingsFor(userId).privacy.defaultPostVisibility,
    meta: {},
    createdAt: nowISO(),
    deletedAt: null,
  };
  write((d) => d.posts.push(post));
  return post;
}

export function deletePost(postId: string, userId: string) {
  write((d) => {
    const p = d.posts.find((x) => x.id === postId);
    if (p && p.userId === userId) p.deletedAt = nowISO();
  });
}

export function likeCount(postId: string): number {
  return db().likes.filter((l) => l.postId === postId).length;
}

export function hasLiked(postId: string, userId: string): boolean {
  return Boolean(db().likes.find((l) => l.postId === postId && l.userId === userId));
}

export function toggleLike(postId: string, userId: string): boolean {
  const existing = db().likes.find((l) => l.postId === postId && l.userId === userId);
  if (existing) {
    write((d) => {
      d.likes = d.likes.filter((l) => l.id !== existing.id);
    });
    return false;
  }
  write((d) => {
    d.likes.push({ id: uid('like'), postId, userId, createdAt: nowISO() });
  });
  const post = db().posts.find((p) => p.id === postId);
  if (post && post.userId !== userId) {
    const me = db().profiles.find((p) => p.id === userId);
    if (settingsFor(post.userId).notifications.likesAndComments) {
      notify(
        post.userId,
        'like',
        'New like',
        `${me?.displayName ?? 'Someone'} liked your post.`,
        '/community',
        userId,
      );
    }
  }
  return true;
}

export function commentsFor(postId: string) {
  return db()
    .comments.filter((c) => c.postId === postId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((c) => ({ ...c, author: db().profiles.find((p) => p.id === c.userId) }));
}

export function addComment(postId: string, userId: string, body: string) {
  if (!body.trim()) return null;
  const comment = { id: uid('cmt'), postId, userId, body: body.trim(), createdAt: nowISO() };
  write((d) => d.comments.push(comment));
  const post = db().posts.find((p) => p.id === postId);
  if (post && post.userId !== userId && settingsFor(post.userId).notifications.likesAndComments) {
    const me = db().profiles.find((p) => p.id === userId);
    notify(
      post.userId,
      'comment',
      'New comment',
      `${me?.displayName ?? 'Someone'}: ${body.slice(0, 80)}`,
      '/community',
      userId,
    );
  }
  return comment;
}

export function deleteComment(commentId: string, userId: string) {
  write((d) => {
    d.comments = d.comments.filter((c) => !(c.id === commentId && c.userId === userId));
  });
}

export function canViewProfile(viewerId: string | null, profile: Profile): boolean {
  if (profile.privacy.profile === 'public') return true;
  if (viewerId === profile.id) return true;
  if (!viewerId) return false;
  if (isBlocked(viewerId, profile.id)) return false;
  return Boolean(acceptedFriendship(viewerId, profile.id));
}
