import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense } from 'react';
import {
  Award,
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  LibraryBig,
  LineChart,
  ListChecks,
  LogOut,
  Menu,
  Search,
  Settings,
  Swords,
  Target,
  Trophy,
  UserRound,
  Users,
  X,
  CalendarRange,
  History,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Avatar, Badge, Progress } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Dropdown, DropdownItem } from '@/components/ui/Modal';
import { Toasts } from '@/components/ui/Toasts';
import { useApp } from '@/app/AppContext';
import { cn, levelProgress, timeAgo } from '@/lib/utils';
import { markAllRead, markRead, notificationsFor, unreadCount } from '@/lib/data/notifications';
import { activeWorkout } from '@/lib/data/workouts';
import type { Notification } from '@/lib/types';

const NAV_GROUPS: {
  label: string;
  items: { to: string; label: string; icon: typeof LayoutDashboard }[];
}[] = [
  {
    label: 'Train',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/workout', label: 'Start Workout', icon: Dumbbell },
      { to: '/planner', label: 'Workout Planner', icon: CalendarRange },
      { to: '/routines', label: 'My Routines', icon: ListChecks },
      { to: '/library', label: 'Exercise Library', icon: LibraryBig },
    ],
  },
  {
    label: 'Progress',
    items: [
      { to: '/history', label: 'Workout History', icon: History },
      { to: '/records', label: 'Personal Records', icon: Trophy },
      { to: '/analytics', label: 'Progress Analytics', icon: LineChart },
      { to: '/calendar', label: 'Training Calendar', icon: CalendarDays },
      { to: '/goals', label: 'Goals', icon: Target },
    ],
  },
  {
    label: 'Community',
    items: [
      { to: '/achievements', label: 'Achievements', icon: Award },
      { to: '/challenges', label: 'Challenges', icon: Swords },
      { to: '/community', label: 'Community', icon: Users },
      { to: '/profile', label: 'Profile', icon: UserRound },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/workout': 'Live Workout',
  '/planner': 'Workout Planner',
  '/routines': 'My Routines',
  '/library': 'Exercise Library',
  '/history': 'Workout History',
  '/records': 'Personal Records',
  '/analytics': 'Progress Analytics',
  '/calendar': 'Training Calendar',
  '/goals': 'Goals',
  '/achievements': 'Achievements',
  '/challenges': 'Challenges',
  '/community': 'Community',
  '/profile': 'Profile',
  '/settings': 'Settings',
};

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const handler = () => setMatches(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);
  return matches;
}

function RouteSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-live="polite">
      <div className="h-8 w-48 rounded-lg bg-white/[0.06]" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-white/[0.04]" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-white/[0.04]" />
    </div>
  );
}

export function Shell() {
  const { user, settings, signOut } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [drawer, setDrawer] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDrawer(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!user) return null;

  const active = activeWorkout(user.id);
  const unread = unreadCount(user.id);
  const notifications = notificationsFor(user.id).slice(0, 8);
  const progress = levelProgress(user.xp);
  const title = PAGE_TITLES[location.pathname] ?? 'FORGE';

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.trim().toLowerCase();
    const pages = NAV_GROUPS.flatMap((g) => g.items).filter((i) =>
      i.label.toLowerCase().includes(q),
    );
    return pages.slice(0, 6);
  }, [query]);

  const nav = (
    <nav className="flex flex-col gap-5 px-3 pb-6">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-500">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'bg-lime-400/[0.09] text-white'
                        : 'text-ink-300 hover:bg-white/[0.04] hover:text-white',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        className={cn(
                          'h-[17px] w-[17px] shrink-0 transition-colors',
                          isActive ? 'text-lime-400' : 'text-ink-400 group-hover:text-ink-200',
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                      {item.to === '/workout' && active && (
                        <span className="ml-auto h-1.5 w-1.5 animate-pulse rounded-full bg-lime-400" />
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-ink-950">
      {/* Desktop sidebar */}
      {isDesktop && (
        <aside className="sticky top-0 flex h-screen w-[248px] shrink-0 flex-col border-r border-white/[0.05] bg-ink-900/60">
          <div className="px-5 py-5">
            <Link to="/dashboard" aria-label="FORGE home">
              <Logo />
            </Link>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
          <div className="border-t border-white/[0.05] p-3">
            <div className="rounded-xl border border-lime-400/15 bg-lime-400/[0.05] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-[0.12em] text-lime-300">
                  Level {progress.level}
                </span>
                <span className="font-mono text-ink-300">
                  {progress.into}/{progress.need}
                </span>
              </div>
              <Progress value={progress.pct} className="mt-2" tone="lime" />
              <p className="mt-2 text-[11px] text-ink-400">
                {Math.round(user.xp).toLocaleString()} XP earned
              </p>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile drawer */}
      {!isDesktop && drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawer(false)}
          />
          <aside className="relative flex h-full w-[270px] flex-col border-r border-white/[0.06] bg-ink-900 animate-fade-in">
            <div className="flex items-center justify-between px-5 py-5">
              <Logo />
              <IconButton icon={X} label="Close menu" onClick={() => setDrawer(false)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-white/[0.05] bg-ink-950/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
            {!isDesktop && (
              <IconButton icon={Menu} label="Open menu" onClick={() => setDrawer(true)} />
            )}
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <span className="truncate font-display text-sm font-semibold tracking-tight text-white">
                {title}
              </span>
              {active && (
                <Badge tone="lime" className="animate-pulse-ring">
                  Session live
                </Badge>
              )}
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-ink-900/70 px-3 py-1.5 text-xs text-ink-400 transition-colors hover:border-white/[0.14] hover:text-ink-200 md:flex"
              >
                <Search className="h-3.5 w-3.5" />
                Jump to…
                <kbd className="ml-6 rounded border border-white/10 px-1 font-mono text-[10px] text-ink-500">
                  ⌘K
                </kbd>
              </button>

              {active && (
                <Button
                  size="sm"
                  variant="primary"
                  className="ml-1"
                  onClick={() => navigate('/workout')}
                >
                  <span className="hidden sm:inline">Resume session</span>
                  <span className="sm:hidden">Resume</span>
                </Button>
              )}

              <div className="relative" data-dropdown-root>
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative grid h-9 w-9 place-items-center rounded-lg text-ink-300 transition-colors hover:bg-white/[0.07] hover:text-white"
                  aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {unread > 0 && (
                    <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime-400 px-1 text-[9px] font-bold text-ink-950">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <NotificationPanel
                    notifications={notifications}
                    unread={unread}
                    onClose={() => setNotifOpen(false)}
                    userId={user.id}
                    onNavigate={(href) => {
                      setNotifOpen(false);
                      navigate(href);
                    }}
                  />
                )}
              </div>

              <div className="relative" data-dropdown-root>
                <button
                  type="button"
                  onClick={() => setUserMenu((v) => !v)}
                  className="ml-0.5 flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-white/[0.06]"
                  aria-label="Account menu"
                >
                  <Avatar name={user.displayName} accent={user.accent} size={28} />
                  <span className="hidden text-xs font-medium text-ink-200 sm:block">
                    {user.username}
                  </span>
                </button>
                <Dropdown open={userMenu} onClose={() => setUserMenu(false)}>
                  <div className="border-b border-white/[0.06] px-2.5 pb-2.5 pt-1.5">
                    <p className="text-sm font-semibold text-white">{user.displayName}</p>
                    <p className="text-xs text-ink-400">@{user.username}</p>
                  </div>
                  <div className="py-1">
                    <DropdownItem
                      onClick={() => {
                        setUserMenu(false);
                        navigate('/profile');
                      }}
                    >
                      <UserRound className="h-4 w-4" /> Profile
                    </DropdownItem>
                    <DropdownItem
                      onClick={() => {
                        setUserMenu(false);
                        navigate('/settings');
                      }}
                    >
                      <Settings className="h-4 w-4" /> Settings
                    </DropdownItem>
                    <DropdownItem
                      onClick={() => {
                        setUserMenu(false);
                        navigate('/achievements');
                      }}
                    >
                      <Award className="h-4 w-4" /> Achievements
                    </DropdownItem>
                    <DropdownItem
                      danger
                      onClick={() => {
                        setUserMenu(false);
                        signOut();
                        navigate('/login', { replace: true });
                      }}
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </DropdownItem>
                  </div>
                </Dropdown>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.04] px-4 py-1.5 sm:hidden">
            <Link to="/dashboard" className="flex items-center gap-2">
              <LogoMarkSmall />
              <span className="font-display text-[13px] font-bold tracking-[0.14em] text-white">
                FORGE
              </span>
            </Link>
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-500">
              {settings.unit === 'kg' ? 'Metric' : 'Imperial'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6 sm:py-7">
          <Suspense fallback={<RouteSkeleton />}>
            <Outlet />
          </Suspense>
        </main>

        <footer className="border-t border-white/[0.04] px-6 py-4 text-[11px] text-ink-500">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} FORGE Performance — train with intent.</span>
            <span className="font-mono uppercase tracking-[0.14em]">
              {user.totalWorkouts} sessions · {Math.round(user.xp).toLocaleString()} XP
            </span>
          </div>
        </footer>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[15vh]">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.09] bg-ink-850 shadow-lift animate-pop-in">
            <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
              <Search className="h-4 w-4 text-ink-400" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                  if (e.key === 'Enter' && searchResults[0]) {
                    navigate(searchResults[0].to);
                    setSearchOpen(false);
                    setQuery('');
                  }
                }}
                placeholder="Search pages — dashboard, records, planner…"
                className="w-full bg-transparent text-sm text-white placeholder:text-ink-500 focus:outline-none"
              />
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">
                esc
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {searchResults.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-ink-500">
                  {query ? 'No matching pages.' : 'Start typing to jump anywhere in the app.'}
                </p>
              ) : (
                searchResults.map((r) => (
                  <button
                    key={r.to}
                    type="button"
                    onClick={() => {
                      navigate(r.to);
                      setSearchOpen(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-ink-200 hover:bg-white/[0.06] hover:text-white"
                  >
                    <r.icon className="h-4 w-4 text-ink-400" />
                    {r.label}
                    <ChevronRight className="ml-auto h-3.5 w-3.5 text-ink-500" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <Toasts />
    </div>
  );
}

function LogoMarkSmall() {
  return (
    <span className="grid h-6 w-6 place-items-center rounded-md bg-lime-400">
      <Compass className="h-3.5 w-3.5 text-ink-950" />
    </span>
  );
}

const NOTIFY_ICON: Record<Notification['type'], typeof Bell> = {
  workout: Dumbbell,
  pr: Trophy,
  achievement: Award,
  goal: Target,
  challenge: Swords,
  friend_request: Users,
  friend_accept: Users,
  like: CheckCircle2,
  comment: ClipboardList,
  system: Bell,
};

function NotificationPanel({
  notifications,
  unread,
  onClose,
  userId,
  onNavigate,
}: {
  notifications: Notification[];
  unread: number;
  onClose: () => void;
  userId: string;
  onNavigate: (href: string) => void;
}) {
  return (
    <div
      className="absolute right-0 top-[calc(100%+8px)] z-40 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/[0.09] bg-ink-850 shadow-lift animate-pop-in"
      data-dropdown-root
    >
      <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-300">
            Notifications
          </span>
          {unread > 0 && <Badge tone="lime">{unread} new</Badge>}
        </div>
        <button
          type="button"
          onClick={() => markAllRead(userId)}
          className="flex items-center gap-1 text-[11px] text-ink-400 transition-colors hover:text-lime-300"
        >
          <CheckCheck className="h-3 w-3" /> Mark all
        </button>
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-ink-500">You're all caught up.</p>
        ) : (
          notifications.map((n) => {
            const Icon = NOTIFY_ICON[n.type] ?? Bell;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markRead(n.id);
                  onNavigate(n.href);
                  onClose();
                }}
                className={cn(
                  'flex w-full items-start gap-2.5 border-b border-white/[0.04] px-3.5 py-2.5 text-left transition-colors last:border-0 hover:bg-white/[0.04]',
                  !n.read && 'bg-lime-400/[0.04]',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg',
                    n.read ? 'bg-white/[0.05] text-ink-400' : 'bg-lime-400/12 text-lime-300',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-white">{n.title}</span>
                    {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime-400" />}
                  </span>
                  <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-ink-400">
                    {n.body}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-ink-500">
                    {timeAgo(n.createdAt)}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
      <button
        type="button"
        onClick={() => onNavigate('/settings?tab=notifications')}
        className="w-full border-t border-white/[0.06] py-2 text-[11px] text-ink-400 hover:text-white"
      >
        Notification settings
      </button>
    </div>
  );
}
