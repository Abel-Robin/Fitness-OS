import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCacheForTests, db, write } from '../store';
import { seedUsers } from '../../test/factory';
import {
  acceptedFriendship,
  acceptFriendRequest,
  addComment,
  blockedUsers,
  blockUser,
  canViewPost,
  canViewProfile,
  cancelFriendRequest,
  commentsFor,
  createPost,
  declineFriendRequest,
  deleteComment,
  deletePost,
  feedFor,
  friendshipBetween,
  friendsOf,
  hasLiked,
  incomingRequests,
  isBlocked,
  likeCount,
  outgoingRequests,
  postsBy,
  removeFriend,
  reportUser,
  searchMembers,
  sendFriendRequest,
  toggleLike,
  unblockUser,
} from './community';
import { workoutsVisibleTo } from './privacy';
import { notificationsFor, unreadCount } from './notifications';
import { setUnit, updateSettings } from './settings';
import type { Workout } from '../types';

function ids() {
  return {
    a: db().profiles.find((p) => p.id === 'a')!,
    b: db().profiles.find((p) => p.id === 'b')!,
    c: db().profiles.find((p) => p.id === 'c')!,
  };
}

describe('community', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetCacheForTests();
    seedUsers(['a', 'b', 'c']);
  });

  it('creates friend requests and guards duplicates', () => {
    const request = sendFriendRequest('a', 'b');
    expect(request.status).toBe('pending');
    expect(friendshipBetween('a', 'b')?.id).toBe(request.id);
    expect(acceptedFriendship('a', 'b')).toBeUndefined();
    expect(incomingRequests('b').map((x) => x.profile.id)).toEqual(['a']);
    expect(outgoingRequests('a').map((x) => x.profile.id)).toEqual(['b']);
    expect(incomingRequests('a')).toHaveLength(0);
    expect(outgoingRequests('b')).toHaveLength(0);
    expect(unreadCount('b')).toBe(1);

    expect(() => sendFriendRequest('a', 'a')).toThrow('cannot add yourself');
    expect(() => sendFriendRequest('a', 'b')).toThrow('Request already sent');
    expect(() => sendFriendRequest('b', 'a')).toThrow('already sent you a request');

    // A declined history is revived as a fresh pending row for the new direction.
    declineFriendRequest(request.id, 'b');
    const revived = sendFriendRequest('b', 'a');
    expect(revived.id).toBe(request.id);
    expect(db().friendships.find((f) => f.id === request.id)).toMatchObject({
      status: 'pending',
      requesterId: 'b',
      addresseeId: 'a',
    });
  });

  it('accepts, removes and cancels friendships', () => {
    const request = sendFriendRequest('a', 'b');
    acceptFriendRequest(request.id, 'c'); // wrong addressee: no-op
    expect(acceptedFriendship('a', 'b')).toBeUndefined();
    acceptFriendRequest(request.id, 'b');
    expect(acceptedFriendship('a', 'b')?.id).toBe(request.id);
    expect(friendsOf('a').map((p) => p.id)).toEqual(['b']);
    expect(friendsOf('b').map((p) => p.id)).toEqual(['a']);
    expect(unreadCount('a')).toBe(1);
    expect(() => sendFriendRequest('a', 'b')).toThrow('already friends');

    removeFriend('a', 'zzz'); // no-op
    removeFriend('a', 'b');
    expect(acceptedFriendship('a', 'b')).toBeUndefined();
    expect(friendsOf('a')).toHaveLength(0);

    const second = sendFriendRequest('a', 'c');
    cancelFriendRequest(second.id, 'b'); // wrong requester: retained
    expect(friendshipBetween('a', 'c')).toBeDefined();
    cancelFriendRequest(second.id, 'a');
    expect(friendshipBetween('a', 'c')).toBeUndefined();
  });

  it('declines only for the addressee', () => {
    const request = sendFriendRequest('a', 'b');
    declineFriendRequest(request.id, 'a');
    expect(friendshipBetween('a', 'b')?.status).toBe('pending');
    declineFriendRequest(request.id, 'b');
    expect(friendshipBetween('a', 'b')?.status).toBe('declined');
  });

  it('blocks, unblocks and reports members', () => {
    blockUser('a', 'b');
    expect(isBlocked('a', 'b')).toBe(true);
    expect(isBlocked('b', 'a')).toBe(true);
    expect(blockedUsers('a').map((p) => p.id)).toEqual(['b']);
    expect(blockedUsers('b')).toHaveLength(0);
    expect(() => sendFriendRequest('a', 'b')).toThrow('not available');

    // Blocking an existing friendship converts the row and clears pending requests.
    unblockUser('a', 'b');
    expect(isBlocked('a', 'b')).toBe(false);

    const pending = sendFriendRequest('a', 'b');
    expect(pending.status).toBe('pending');
    blockUser('b', 'a');
    expect(db().friendships.filter((f) => f.status === 'pending')).toHaveLength(0);
    expect(isBlocked('a', 'b')).toBe(true);

    // Unblock only removes blocks created by this user in this direction.
    unblockUser('a', 'b');
    expect(isBlocked('a', 'b')).toBe(true);
    unblockUser('b', 'a');
    expect(isBlocked('a', 'b')).toBe(false);

    reportUser('a', 'c', 'spam');
    expect(db().reports).toHaveLength(1);
    expect(db().reports[0]).toMatchObject({ reporterId: 'a', targetUserId: 'c', reason: 'spam' });
  });

  it('searches members with privacy and query filters', () => {
    expect(
      searchMembers('a', '')
        .map((p) => p.id)
        .sort(),
    ).toEqual(['b', 'c']);
    expect(searchMembers('a', 'member b').map((p) => p.id)).toEqual(['b']);
    expect(searchMembers('a', 'member')).toHaveLength(2);

    updateSettings('c', { privacy: db().settings.find((s) => s.userId === 'c')!.privacy });
    write((d) => {
      d.profiles.find((p) => p.id === 'c')!.privacy.profile = 'private';
    });
    expect(searchMembers('a', '').map((p) => p.id)).toEqual(['b']);

    write((d) => {
      d.profiles.find((p) => p.id === 'b')!.deletedAt = new Date().toISOString();
    });
    expect(searchMembers('a', '')).toHaveLength(0);
  });

  it('decides post visibility for every privacy combination', () => {
    const post = (over: Partial<Parameters<typeof canViewPost>[1]>) => ({
      id: 'post_1',
      userId: 'b',
      kind: 'text' as const,
      body: 'hello',
      workoutId: null,
      visibility: 'public' as const,
      meta: {},
      createdAt: new Date().toISOString(),
      deletedAt: null,
      ...over,
    });

    expect(canViewPost('a', post({}))).toBe(true);
    expect(canViewPost('b', post({}))).toBe(true);
    expect(canViewPost('a', post({ deletedAt: 'now' }))).toBe(false);
    expect(canViewPost('a', post({ userId: 'ghost' }))).toBe(false);
    expect(canViewPost('a', post({ visibility: 'private' }))).toBe(false);
    expect(canViewPost('a', post({ visibility: 'friends' }))).toBe(false);
    expect(canViewPost(null, post({ visibility: 'friends' }))).toBe(false);
    expect(canViewPost(null, post({ visibility: 'public' }))).toBe(true);

    const request = sendFriendRequest('a', 'b');
    acceptFriendRequest(request.id, 'b');
    expect(canViewPost('a', post({ visibility: 'friends' }))).toBe(true);

    write((d) => {
      d.profiles.find((p) => p.id === 'b')!.privacy.profile = 'private';
    });
    expect(canViewPost('c', post({}))).toBe(false);
    expect(canViewPost('a', post({}))).toBe(true);

    blockUser('c', 'b');
    expect(canViewPost('c', post({ userId: 'b' }))).toBe(false);

    write((d) => {
      d.profiles.find((p) => p.id === 'b')!.deletedAt = 'gone';
    });
    expect(canViewPost('b', post({}))).toBe(false);
  });

  it('builds feeds, posts and moderates them', () => {
    const first = createPost('a', { body: '  first post  ' });
    expect(first.body).toBe('first post');
    expect(first.kind).toBe('text');
    expect(first.visibility).toBe('public');

    const second = createPost('b', { body: 'private one', visibility: 'private', kind: 'workout' });
    expect(second.visibility).toBe('private');
    expect(second.kind).toBe('workout');

    expect(feedFor('a').map((p) => p.id)).toEqual([first.id]);
    expect(postsBy('b', 'b').map((p) => p.id)).toEqual([second.id]);
    expect(postsBy('b', 'a')).toHaveLength(0);

    // Default visibility comes from the author's settings.
    updateSettings('a', {
      privacy: { defaultPostVisibility: 'friends', shareWorkoutsByDefault: true },
    });
    const fancy = createPost('a', { body: 'friends only' });
    expect(fancy.visibility).toBe('friends');
    expect(feedFor('c').some((p) => p.id === fancy.id)).toBe(false);

    deletePost(first.id, 'b'); // wrong owner
    expect(feedFor('a').some((p) => p.id === first.id)).toBe(true);
    deletePost(first.id, 'a');
    expect(feedFor('a').some((p) => p.id === first.id)).toBe(false);
    deletePost('missing', 'a');
  });

  it('toggles likes and notifies the author once', () => {
    const post = createPost('b', { body: 'like me' });
    expect(hasLiked(post.id, 'a')).toBe(false);
    expect(likeCount(post.id)).toBe(0);

    expect(toggleLike(post.id, 'a')).toBe(true);
    expect(hasLiked(post.id, 'a')).toBe(true);
    expect(likeCount(post.id)).toBe(1);
    expect(notificationsFor('b').some((n) => n.type === 'like')).toBe(true);

    expect(toggleLike(post.id, 'a')).toBe(false);
    expect(hasLiked(post.id, 'a')).toBe(false);
    expect(likeCount(post.id)).toBe(0);

    // Liking your own post sends no notification.
    toggleLike(post.id, 'b');
    expect(notificationsFor('b').filter((n) => n.type === 'like')).toHaveLength(1);

    // Likes on a vanished post are harmless.
    expect(toggleLike('missing', 'a')).toBe(true);
  });

  it('handles comments and comment notifications', () => {
    const post = createPost('b', { body: 'comment me' });
    expect(addComment(post.id, 'a', '   ')).toBeNull();

    const comment = addComment(post.id, 'a', '  nice work  ')!;
    expect(comment.body).toBe('nice work');
    expect(commentsFor(post.id).map((c) => c.author?.id)).toEqual(['a']);
    expect(notificationsFor('b').some((n) => n.type === 'comment')).toBe(true);

    // Author comments on their own post: no new notification.
    addComment(post.id, 'b', 'thanks');
    expect(notificationsFor('b').filter((n) => n.type === 'comment')).toHaveLength(1);
    expect(commentsFor(post.id)).toHaveLength(2);

    deleteComment(comment.id, 'b'); // wrong owner
    expect(commentsFor(post.id)).toHaveLength(2);
    deleteComment(comment.id, 'a');
    expect(commentsFor(post.id)).toHaveLength(1);

    // Comments on a missing post still persist without notification.
    addComment('missing', 'a', 'orphan');
    expect(commentsFor('missing')).toHaveLength(1);
  });

  it('decides profile and workout visibility', () => {
    const { a, b, c } = ids();
    expect(canViewProfile('a', a)).toBe(true);
    expect(canViewProfile(null, a)).toBe(true);

    write((d) => {
      d.profiles.find((p) => p.id === 'b')!.privacy.profile = 'private';
    });
    const privateProfile = db().profiles.find((p) => p.id === 'b')!;
    expect(canViewProfile('a', privateProfile)).toBe(false);
    expect(canViewProfile('b', privateProfile)).toBe(true);
    expect(canViewProfile(null, privateProfile)).toBe(false);

    const request = sendFriendRequest('a', 'b');
    acceptFriendRequest(request.id, 'b');
    expect(canViewProfile('a', privateProfile)).toBe(true);

    blockUser('c', 'b');
    expect(canViewProfile('c', privateProfile)).toBe(false);

    const workout = (userId: string, status: Workout['status'] = 'completed'): Workout => ({
      id: `w_${userId}_${status}`,
      userId,
      name: 'Session',
      status,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      pausedAt: null,
      pausedMs: 0,
      notes: '',
      routineId: null,
      scheduleId: null,
      exercises: [],
      summary: null,
      createdAt: new Date().toISOString(),
    });
    write((d) => {
      d.workouts.push(workout('b'), workout('b', 'active'), workout('c'));
    });

    expect(workoutsVisibleTo('b', 'b')).toHaveLength(1);
    // a and b are friends, so shared workouts are visible.
    expect(workoutsVisibleTo('a', 'b')).toHaveLength(1);
    expect(workoutsVisibleTo('c', 'b')).toHaveLength(0);

    updateSettings('b', {
      privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: false },
    });
    expect(workoutsVisibleTo('a', 'b')).toHaveLength(0);
    updateSettings('b', {
      privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
    });
    expect(workoutsVisibleTo('a', 'b')).toHaveLength(1);

    updateSettings('c', {
      privacy: { defaultPostVisibility: 'public', shareWorkoutsByDefault: true },
    });
    expect(workoutsVisibleTo('a', 'c')).toHaveLength(0);

    setUnit('a', 'lb');
    expect(db().settings.find((s) => s.userId === 'a')!.unit).toBe('lb');
  });
});
