import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Check,
  Dumbbell,
  Flag,
  Heart,
  Lock,
  MessageCircle,
  MoreVertical,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, IconButton } from '@/components/ui/Button';
import { Avatar, Badge, Card, EmptyState, Progress, Tabs } from '@/components/ui/Card';
import { Dropdown, DropdownItem, Modal } from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import {
  acceptFriendRequest,
  addComment,
  blockedUsers,
  blockUser,
  cancelFriendRequest,
  canViewProfile,
  commentsFor,
  createPost,
  deleteComment,
  declineFriendRequest,
  deletePost,
  feedFor,
  friendsOf,
  hasLiked,
  incomingRequests,
  isBlocked,
  likeCount,
  outgoingRequests,
  removeFriend,
  reportUser,
  searchMembers,
  sendFriendRequest,
  toggleLike,
  unblockUser,
} from '@/lib/data/community';
import { profileById, settingsFor } from '@/lib/data/settings';
import { workoutsVisibleTo } from '@/lib/data/privacy';
import { levelProgress, timeAgo, formatVolume, formatDuration } from '@/lib/utils';
import type { Post, Profile } from '@/lib/types';

type Tab = 'feed' | 'friends' | 'discover';

export default function CommunityPage() {
  const { user, settings, toast } = useApp();
  const [tab, setTab] = useState<Tab>('feed');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'friends' | 'private'>(
    settings.privacy.defaultPostVisibility,
  );
  const [report, setReport] = useState<Profile | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or abuse');
  const [viewProfile, setViewProfile] = useState<Profile | null>(null);
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  if (!user) return null;

  const feed = feedFor(user.id);
  const friends = friendsOf(user.id);
  const incoming = incomingRequests(user.id);
  const outgoing = outgoingRequests(user.id);
  const blocked = blockedUsers(user.id);
  const members = searchMembers(user.id, query);

  function publish() {
    if (!body.trim()) return;
    createPost(user!.id, { body, kind: 'text', visibility });
    setBody('');
    toast('Posted to your feed');
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <p className="eyebrow">Together</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
          Community
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          {friends.length} friend{friends.length === 1 ? '' : 's'} · {feed.length} posts visible to
          you
        </p>
      </div>

      <Tabs
        value={tab}
        onChange={(t) => setTab(t as Tab)}
        tabs={[
          { value: 'feed', label: 'Activity feed', icon: Dumbbell },
          { value: 'friends', label: 'Friends', icon: Users, count: incoming.length || undefined },
          { value: 'discover', label: 'Discover', icon: UserPlus },
        ]}
      />

      {tab === 'feed' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-start gap-3">
              <Avatar name={user.displayName} accent={user.accent} size={36} />
              <div className="min-w-0 flex-1">
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Share a session, a PR, or something you learned…"
                  className="min-h-[72px] border-0 bg-transparent px-0 focus:ring-0"
                  maxLength={500}
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-2">
                  <Select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                    className="w-auto py-1 text-xs"
                    aria-label="Post visibility"
                  >
                    <option value="public">Public</option>
                    <option value="friends">Friends only</option>
                    <option value="private">Private (only me)</option>
                  </Select>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-ink-500">{body.length}/500</span>
                    <Button size="sm" icon={Send} disabled={!body.trim()} onClick={publish}>
                      Post
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {feed.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Your feed is quiet"
              description="Follow friends or add training partners to see their sessions here."
              action={
                <Button variant="secondary" onClick={() => setTab('discover')}>
                  Find members
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {feed.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  viewerId={user.id}
                  menuOpen={menu === post.id}
                  onMenu={() => setMenu(menu === post.id ? null : post.id)}
                  onReport={(author) => {
                    setReport(author);
                    setMenu(null);
                  }}
                  onViewProfile={setViewProfile}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'friends' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
              Requests — {incoming.length}
            </h2>
            {incoming.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-500">No pending requests.</p>
            ) : (
              <div className="space-y-2">
                {incoming.map(({ friendship, profile }) => (
                  <div key={friendship.id} className="flex items-center gap-2.5">
                    <Avatar name={profile.displayName} accent={profile.accent} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-white">
                        {profile.displayName}
                      </p>
                      <p className="text-[10px] text-ink-500">@{profile.username}</p>
                    </div>
                    <Button
                      size="sm"
                      icon={Check}
                      onClick={() => {
                        acceptFriendRequest(friendship.id, user.id);
                        toast(`You and ${profile.displayName} are now friends`);
                      }}
                    >
                      Accept
                    </Button>
                    <IconButton
                      icon={X}
                      label="Decline request"
                      onClick={() => declineFriendRequest(friendship.id, user.id)}
                    />
                  </div>
                ))}
              </div>
            )}
            {outgoing.length > 0 && (
              <div className="mt-4 border-t border-white/[0.05] pt-3">
                <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-ink-500">Sent</p>
                {outgoing.map(({ friendship, profile }) => (
                  <div key={friendship.id} className="flex items-center gap-2 py-1">
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-300">
                      {profile.displayName}{' '}
                      <span className="text-ink-500">@{profile.username}</span>
                    </span>
                    <Badge>Pending</Badge>
                    <IconButton
                      icon={X}
                      label="Cancel request"
                      onClick={() => cancelFriendRequest(friendship.id, user.id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
              Your friends — {friends.length}
            </h2>
            {friends.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-500">
                No friends yet. Find training partners in Discover.
              </p>
            ) : (
              <div className="space-y-2">
                {friends.map((f) => (
                  <div key={f.id} className="flex items-center gap-2.5">
                    <Avatar name={f.displayName} accent={f.accent} size={32} />
                    <button
                      type="button"
                      onClick={() => setViewProfile(f)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium text-white">{f.displayName}</p>
                      <p className="text-[10px] text-ink-500">
                        Lv {f.level} · {f.totalWorkouts} sessions
                      </p>
                    </button>
                    <Button size="sm" variant="ghost" onClick={() => setViewProfile(f)}>
                      View
                    </Button>
                    <IconButton
                      icon={Ban}
                      label={`Block ${f.displayName}`}
                      onClick={() => {
                        blockUser(user.id, f.id);
                        toast(`${f.displayName} blocked`, 'info');
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {blocked.length > 0 && (
              <div className="mt-4 border-t border-white/[0.05] pt-3">
                <p className="mb-2 flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-ink-500">
                  <ShieldAlert className="h-3 w-3" /> Blocked — {blocked.length}
                </p>
                {blocked.map((b) => (
                  <div key={b.id} className="flex items-center gap-2 py-1">
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-400">
                      @{b.username}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => unblockUser(user.id, b.id)}>
                      Unblock
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'discover' && (
        <div className="space-y-3">
          <Card className="p-3">
            <div className="relative">
              <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search members by name or username…"
                className="pl-9"
              />
            </div>
          </Card>

          {members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No members found"
              description="Members with private profiles are hidden from search."
            />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => {
                const friend = friends.some((f) => f.id === m.id);
                const pending = outgoing.some((o) => o.profile.id === m.id);
                const blockedUser = isBlocked(user.id, m.id);
                return (
                  <Card key={m.id} className="p-3.5">
                    <div className="flex items-start gap-2.5">
                      <Avatar name={m.displayName} accent={m.accent} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{m.displayName}</p>
                        <p className="truncate text-[11px] text-ink-400">@{m.username}</p>
                        <p className="mt-0.5 text-[10px] text-ink-500">
                          Lv {m.level} · {m.totalWorkouts} sessions
                        </p>
                      </div>
                      {m.privacy.profile === 'private' && (
                        <Lock className="h-3.5 w-3.5 text-ink-500" />
                      )}
                    </div>
                    <div className="mt-2.5 flex gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="flex-1"
                        onClick={() => setViewProfile(m)}
                      >
                        Profile
                      </Button>
                      {friend ? (
                        <Badge tone="lime" className="self-center">
                          Friends
                        </Badge>
                      ) : pending ? (
                        <Badge className="self-center">Pending</Badge>
                      ) : (
                        <Button
                          size="sm"
                          icon={UserPlus}
                          className="flex-1"
                          disabled={blockedUser}
                          onClick={() => {
                            try {
                              sendFriendRequest(user.id, m.id);
                              toast(`Request sent to ${m.displayName}`);
                            } catch (err) {
                              toast(
                                err instanceof Error ? err.message : 'Could not send request',
                                'error',
                              );
                            }
                          }}
                        >
                          Add
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Member profile */}
      <Modal
        open={Boolean(viewProfile)}
        onClose={() => setViewProfile(null)}
        title={viewProfile?.displayName ?? ''}
        description={viewProfile ? `@${viewProfile.username}` : ''}
        footer={
          viewProfile && viewProfile.id !== user.id ? (
            friends.some((f) => f.id === viewProfile.id) ? (
              <Button
                variant="danger"
                onClick={() => {
                  removeFriend(user.id, viewProfile.id);
                  toast('Friend removed', 'info');
                  setViewProfile(null);
                }}
              >
                Remove friend
              </Button>
            ) : (
              <Button
                icon={UserPlus}
                onClick={() => {
                  try {
                    sendFriendRequest(user.id, viewProfile.id);
                    toast('Friend request sent');
                    setViewProfile(null);
                  } catch (err) {
                    toast(err instanceof Error ? err.message : 'Could not send request', 'error');
                  }
                }}
              >
                Add friend
              </Button>
            )
          ) : null
        }
      >
        {viewProfile && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar name={viewProfile.displayName} accent={viewProfile.accent} size={52} />
              <div>
                <p className="text-sm font-semibold text-white">{viewProfile.displayName}</p>
                <p className="text-[11px] text-ink-400">@{viewProfile.username}</p>
                {viewProfile.bio && <p className="mt-1 text-xs text-ink-300">{viewProfile.bio}</p>}
              </div>
            </div>

            {!canViewProfile(user.id, viewProfile) ? (
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-900/50 p-3 text-xs text-ink-400">
                <Lock className="h-4 w-4" /> This profile is private. Add them as a friend to see
                details.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Level', value: viewProfile.level },
                    { label: 'Sessions', value: viewProfile.totalWorkouts },
                    { label: 'Streak', value: viewProfile.streak },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-lg border border-white/[0.06] bg-ink-900/50 p-2.5 text-center"
                    >
                      <p className="font-mono text-sm font-semibold text-white">{s.value}</p>
                      <p className="text-[10px] uppercase tracking-[0.1em] text-ink-500">
                        {s.label}
                      </p>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-ink-500">
                    <span>Level {levelProgress(viewProfile.xp).level}</span>
                    <span>{viewProfile.xp.toLocaleString()} XP</span>
                  </div>
                  <Progress value={levelProgress(viewProfile.xp).pct} height="h-1" />
                </div>

                {settingsFor(viewProfile.id).privacy.shareWorkoutsByDefault && (
                  <div>
                    <p className="mb-1.5 text-[10px] uppercase tracking-[0.12em] text-ink-500">
                      Recent sessions
                    </p>
                    <div className="space-y-1.5">
                      {workoutsVisibleTo(user.id, viewProfile.id)
                        .slice(0, 3)
                        .map((w) => (
                          <div
                            key={w.id}
                            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-ink-900/40 px-2.5 py-2"
                          >
                            <span className="truncate text-xs text-ink-100">{w.name}</span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-ink-400">
                              {w.summary
                                ? formatVolume(w.summary.volume, settings.unit)
                                : formatDuration(0)}
                            </span>
                          </div>
                        ))}
                      {workoutsVisibleTo(user.id, viewProfile.id).length === 0 && (
                        <p className="text-xs text-ink-500">No shared sessions.</p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Report */}
      <Modal
        open={Boolean(report)}
        onClose={() => setReport(null)}
        title="Report member"
        description="Reports are reviewed by the FORGE team."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReport(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (report) {
                  reportUser(user.id, report.id, reportReason);
                  toast('Report submitted', 'info');
                  setReport(null);
                }
              }}
            >
              Submit report
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-300">
            Reporting <strong className="text-white">@{report?.username}</strong>
          </p>
          <Field label="Reason">
            <Select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              {[
                'Harassment or abuse',
                'Spam',
                'Inappropriate content',
                'Impersonation',
                'Other',
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function PostCard({
  post,
  viewerId,
  menuOpen,
  onMenu,
  onReport,
  onViewProfile,
}: {
  post: Post;
  viewerId: string;
  menuOpen: boolean;
  onMenu: () => void;
  onReport: (profile: Profile) => void;
  onViewProfile: (p: Profile) => void;
}) {
  const { settings, toast } = useApp();
  const [comment, setComment] = useState('');
  const [showComments, setShowComments] = useState(false);
  const author = profileById(post.userId);
  const liked = hasLiked(post.id, viewerId);
  const likes = likeCount(post.id);
  const comments = useMemo(() => commentsFor(post.id), [post.id, showComments]);
  if (!author) return null;

  return (
    <Card className="p-4">
      <div className="flex items-start gap-2.5">
        <button type="button" onClick={() => onViewProfile(author)}>
          <Avatar name={author.displayName} accent={author.accent} size={36} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onViewProfile(author)}
              className="text-sm font-semibold text-white hover:text-lime-300"
            >
              {author.displayName}
            </button>
            <span className="text-[11px] text-ink-500">@{author.username}</span>
            <span className="text-[11px] text-ink-600">·</span>
            <span className="text-[11px] text-ink-500">{timeAgo(post.createdAt)}</span>
            {post.visibility !== 'public' && (
              <Badge tone="violet">{post.visibility === 'friends' ? 'Friends' : 'Private'}</Badge>
            )}
            {post.kind === 'workout' && <Badge tone="lime">Session</Badge>}
          </div>
          {post.body && (
            <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-200">
              {post.body}
            </p>
          )}

          {post.kind === 'workout' && post.meta.volume !== undefined && (
            <div className="mt-2 rounded-lg border border-white/[0.06] bg-ink-900/50 p-2.5">
              <div className="flex items-center gap-2">
                <Dumbbell className="h-3.5 w-3.5 text-lime-300" />
                <span className="text-xs font-semibold text-white">{post.meta.label}</span>
                {post.workoutId && (
                  <Link
                    to={`/history/${post.workoutId}`}
                    className="ml-auto text-[10px] text-ink-400 hover:text-lime-300"
                  >
                    View session
                  </Link>
                )}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="font-mono text-xs font-semibold text-white">
                    {formatVolume(post.meta.volume, settings.unit)}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-ink-500">Volume</p>
                </div>
                <div>
                  <p className="font-mono text-xs font-semibold text-white">
                    {post.meta.durationSec ? formatDuration(post.meta.durationSec) : '—'}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-ink-500">Time</p>
                </div>
                <div>
                  <p className="font-mono text-xs font-semibold text-white">
                    {post.meta.sets ?? 0}
                  </p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-ink-500">Sets</p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => toggleLike(post.id, viewerId)}
              className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                liked ? 'text-ember' : 'text-ink-400 hover:text-ember'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-ember' : ''}`} /> {likes}
            </button>
            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className="flex items-center gap-1.5 text-[11px] text-ink-400 transition-colors hover:text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" /> {comments.length}
            </button>
            {post.userId === viewerId ? (
              <button
                type="button"
                onClick={() => {
                  deletePost(post.id, viewerId);
                  toast('Post deleted', 'info');
                }}
                className="ml-auto flex items-center gap-1 text-[11px] text-ink-500 hover:text-ember"
              >
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            ) : (
              <div className="relative ml-auto" data-dropdown-root>
                <IconButton
                  icon={MoreVertical}
                  label="Post options"
                  onClick={onMenu}
                  className="h-7 w-7"
                />
                <Dropdown open={menuOpen} onClose={onMenu}>
                  <DropdownItem onClick={() => onReport(author)}>
                    <Flag className="h-4 w-4" /> Report post
                  </DropdownItem>
                  <DropdownItem
                    danger
                    onClick={() => {
                      blockUser(viewerId, author.id);
                      toast(`${author.displayName} blocked`, 'info');
                      onMenu();
                    }}
                  >
                    <Ban className="h-4 w-4" /> Block member
                  </DropdownItem>
                </Dropdown>
              </div>
            )}
          </div>

          {showComments && (
            <div className="mt-2.5 space-y-2 border-t border-white/[0.05] pt-2.5">
              {comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2">
                  <Avatar name={c.author?.displayName ?? '?'} accent={c.author?.accent} size={22} />
                  <div className="min-w-0 flex-1 rounded-lg bg-white/[0.03] px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-ink-100">
                        {c.author?.displayName ?? 'Member'}
                      </span>
                      <span className="text-[9px] text-ink-500">{timeAgo(c.createdAt)}</span>
                      {c.userId === viewerId && (
                        <button
                          type="button"
                          onClick={() => deleteComment(c.id, viewerId)}
                          className="ml-auto text-ink-500 hover:text-ember"
                          aria-label="Delete comment"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-ink-300">{c.body}</p>
                  </div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!comment.trim()) return;
                  addComment(post.id, viewerId, comment);
                  setComment('');
                }}
                className="flex items-center gap-2"
              >
                <Input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment…"
                  className="py-1.5 text-xs"
                  maxLength={300}
                />
                <Button size="sm" type="submit" disabled={!comment.trim()}>
                  Send
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
