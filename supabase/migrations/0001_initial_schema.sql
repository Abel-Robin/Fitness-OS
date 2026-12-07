-- FORGE — initial schema
-- Run with: supabase db push
--
-- This migration is the hosted-Postgres counterpart of the client data engine in
-- src/lib/store.ts. It has NOT been executed against a live project in this workspace
-- because no Supabase project credentials were available.

create extension if not exists "pgcrypto";
create extension if not exists "citext";

create type muscle_group as enum (
  'Chest','Back','Shoulders','Biceps','Triceps','Forearms',
  'Quadriceps','Hamstrings','Glutes','Calves','Abs','Full Body'
);
create type workout_status as enum ('active','paused','completed','discarded');
create type set_type as enum ('normal','warmup','drop');
create type pr_type as enum ('weight','reps','volume','est1rm');
create type goal_status as enum ('active','completed','archived');
create type friendship_status as enum ('pending','accepted','declined','blocked');
create type post_visibility as enum ('public','friends','private');
create type notification_type as enum (
  'workout','pr','achievement','goal','challenge','friend_request','friend_accept','like','comment','system'
);

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username citext not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 2 and 40),
  bio text not null default '' check (char_length(bio) <= 160),
  accent text not null default '#a8f21c',
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  streak integer not null default 0,
  best_streak integer not null default 0,
  total_workouts integer not null default 0,
  weekly_goal integer not null default 4 check (weekly_goal between 1 and 14),
  privacy jsonb not null default '{"profile":"public","activity":"public","showWorkouts":true}'::jsonb,
  created_at timestamptz not null default now(),
  last_workout_at timestamptz
);

create index profiles_username_idx on public.profiles (username);

-- --------------------------------------------------- username credentials
-- Login codes are never stored in plaintext. `login_code_hash` holds a PBKDF2
-- digest produced by the login-code edge function (service role only).
create table public.username_credentials (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  username_lower citext not null unique,
  login_code_hash text,
  login_code_salt text,
  code_created_at timestamptz,
  code_revoked boolean not null default false,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.username_credentials enable row level security;
-- No policies: only the service role may read or write this table.

-- ------------------------------------------------------------- exercises
create table public.exercises (
  id text primary key,
  name text not null,
  muscle_group muscle_group not null,
  secondary muscle_group[] not null default '{}',
  equipment text not null,
  difficulty text not null check (difficulty in ('Beginner','Intermediate','Advanced')),
  instructions text[] not null default '{}',
  tips text,
  is_custom boolean not null default false,
  owner_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((is_custom and owner_id is not null) or (not is_custom and owner_id is null))
);
create index exercises_group_idx on public.exercises (muscle_group);
create index exercises_owner_idx on public.exercises (owner_id);
create index exercises_search_idx on public.exercises using gin (to_tsvector('english', name));

-- --------------------------------------------------------------- routines
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  color text not null default '#a8f21c',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routines_user_idx on public.routines (user_id, updated_at desc);

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines(id) on delete cascade,
  exercise_id text not null references public.exercises(id) on delete restrict,
  name text not null,
  muscle_group muscle_group not null,
  position integer not null default 0,
  target_sets integer not null default 3 check (target_sets between 1 and 12),
  target_reps_min integer not null default 8,
  target_reps_max integer not null default 12,
  rest_sec integer not null default 90,
  notes text not null default ''
);
create index routine_exercises_routine_idx on public.routine_exercises (routine_id, position);

-- --------------------------------------------------------------- workouts
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'Freestyle Session',
  status workout_status not null default 'active',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  paused_at timestamptz,
  paused_ms bigint not null default 0,
  notes text not null default '',
  routine_id uuid references public.routines(id) on delete set null,
  schedule_id uuid,
  summary jsonb,
  client_id text,
  created_at timestamptz not null default now(),
  constraint workouts_one_active_per_user exclude (user_id with =)
    where (status in ('active','paused')),
  unique (user_id, client_id)
);
create index workouts_user_idx on public.workouts (user_id, ended_at desc);
create index workouts_status_idx on public.workouts (status) where status in ('active','paused');

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id text not null references public.exercises(id) on delete restrict,
  name text not null,
  muscle_group muscle_group not null,
  position integer not null default 0,
  notes text not null default ''
);
create index workout_exercises_workout_idx on public.workout_exercises (workout_id, position);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  position integer not null default 0,
  weight numeric(7,2) not null default 0 check (weight >= 0),
  reps integer not null default 0 check (reps >= 0),
  rpe numeric(3,1) check (rpe between 1 and 10),
  completed boolean not null default false,
  set_type set_type not null default 'normal'
);
create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id, position);

-- -------------------------------------------------------------- schedule
create table public.scheduled_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete set null,
  workout_id uuid references public.workouts(id) on delete set null,
  name text not null,
  scheduled_date date not null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','skipped')),
  created_at timestamptz not null default now(),
  unique (user_id, scheduled_date, routine_id)
);
create index scheduled_user_date_idx on public.scheduled_workouts (user_id, scheduled_date);

-- ------------------------------------------------------------------- PRs
create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id text not null references public.exercises(id) on delete cascade,
  exercise_name text not null,
  pr_type pr_type not null,
  value numeric(10,2) not null,
  weight numeric(7,2) not null default 0,
  reps integer not null default 0,
  workout_id uuid references public.workouts(id) on delete cascade,
  achieved_at timestamptz not null default now()
);
create index prs_user_idx on public.personal_records (user_id, exercise_id, pr_type, value desc);

-- ------------------------------------------------------------------ goals
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_type text not null check (goal_type in ('volume','workouts','duration','exercise_sets','bodyweight')),
  title text not null,
  target numeric(12,2) not null check (target > 0),
  unit text not null,
  period text not null check (period in ('week','month','all')),
  exercise_id text references public.exercises(id) on delete set null,
  start_date date not null default current_date,
  end_date date,
  progress numeric(12,2) not null default 0,
  status goal_status not null default 'active',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index goals_user_idx on public.goals (user_id, status);

-- ----------------------------------------------------------- gamification
create table public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, achievement_key)
);

create table public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 2000),
  reason text not null,
  ref_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, ref_id)
);
create index xp_user_idx on public.xp_transactions (user_id, created_at desc);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  challenge_key text not null unique,
  title text not null,
  description text not null,
  metric text not null check (metric in ('workouts','volume','sets','duration_min')),
  target numeric(12,2) not null,
  period text not null check (period in ('weekly','monthly')),
  xp integer not null default 100,
  start_date timestamptz not null,
  end_date timestamptz not null
);

create table public.challenge_participants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_key text not null references public.challenges(challenge_key) on delete cascade,
  progress numeric(12,2) not null default 0,
  joined_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, challenge_key)
);

-- -------------------------------------------------------------- community
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);
create index friendships_requester_idx on public.friendships (requester_id, status);
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text' check (kind in ('workout','pr','achievement','text','goal')),
  body text not null default '' check (char_length(body) <= 500),
  workout_id uuid references public.workouts(id) on delete set null,
  visibility post_visibility not null default 'public',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index posts_created_idx on public.posts (created_at desc) where deleted_at is null;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type notification_type not null,
  title text not null,
  body text not null default '',
  href text not null default '/dashboard',
  actor_id uuid references public.profiles(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  unit text not null default 'kg' check (unit in ('kg','lb')),
  theme text not null default 'dark' check (theme in ('dark','midnight')),
  default_rest_sec integer not null default 90 check (default_rest_sec between 15 and 600),
  auto_rest_timer boolean not null default true,
  rpe_enabled boolean not null default false,
  notifications jsonb not null default '{"workoutReminders":true,"prAlerts":true,"friendActivity":true,"likesAndComments":true}'::jsonb,
  privacy jsonb not null default '{"defaultPostVisibility":"public","shareWorkoutsByDefault":true}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------- functions
create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.can_view_profile(viewer uuid, target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when viewer = target then true
    when not exists (select 1 from profiles p where p.id = target) then false
    when is_blocked(viewer, target) then false
    when (select (privacy->>'profile') from profiles where id = target) = 'public' then true
    when viewer is null then false
    else is_friend(viewer, target)
  end;
$$;

create or replace function public.can_view_post(viewer uuid, p public.posts)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p.deleted_at is not null then false
    when auth.uid() = p.user_id then true
    when not can_view_profile(auth.uid(), p.user_id) then false
    when p.visibility = 'private' then false
    when p.visibility = 'friends' then is_friend(auth.uid(), p.user_id)
    else true
  end;
$$;

-- XP is awarded only server-side, once per ref_id, and re-derives the level.
create or replace function public.award_xp(p_user uuid, p_amount integer, p_reason text, p_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare inserted int;
begin
  if p_amount <= 0 or p_amount > 2000 then
    raise exception 'invalid xp amount';
  end if;
  insert into xp_transactions (user_id, amount, reason, ref_id)
  values (p_user, p_amount, p_reason, p_ref)
  on conflict (user_id, ref_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 0; end if;
  update profiles
     set xp = xp + p_amount,
         level = floor(sqrt((xp + p_amount) / 120.0))::int + 1
   where id = p_user;
  return p_amount;
end $$;

-- New auth users get a profile + settings; username is supplied in raw_user_meta_data.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'lifter_' || substr(new.id::text, 1, 6)),
    coalesce(new.raw_user_meta_data->>'display_name', 'Lifter')
  )
  on conflict (id) do nothing;
  insert into user_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------- RLS + policies
alter table public.profiles enable row level security;
alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.scheduled_workouts enable row level security;
alter table public.personal_records enable row level security;
alter table public.goals enable row level security;
alter table public.user_achievements enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.friendships enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.notifications enable row level security;
alter table public.user_settings enable row level security;
alter table public.reports enable row level security;

create policy "profiles readable when visible" on public.profiles
  for select using (can_view_profile(auth.uid(), id));
create policy "own profile writable" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "insert own profile" on public.profiles
  for insert with check (auth.uid() = id);
create policy "delete own profile" on public.profiles
  for delete using (auth.uid() = id);

create policy "library readable" on public.exercises
  for select using (not is_custom or owner_id = auth.uid());
create policy "custom exercises writable" on public.exercises
  for all using (owner_id = auth.uid() and is_custom)
  with check (owner_id = auth.uid() and is_custom);

create policy "own routines" on public.routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own routine exercises" on public.routine_exercises
  for all using (exists (select 1 from routines r where r.id = routine_id and r.user_id = auth.uid()))
  with check (exists (select 1 from routines r where r.id = routine_id and r.user_id = auth.uid()));

create policy "own or shared workouts" on public.workouts
  for select using (
    auth.uid() = user_id
    or (
      status = 'completed'
      and exists (select 1 from profiles p where p.id = user_id and (p.privacy->>'showWorkouts')::boolean)
      and is_friend(auth.uid(), user_id)
    )
  );
create policy "own workouts write" on public.workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "workout exercises read" on public.workout_exercises
  for select using (exists (
    select 1 from workouts w where w.id = workout_id
      and (w.user_id = auth.uid() or (w.status = 'completed' and is_friend(auth.uid(), w.user_id)))
  ));
create policy "workout exercises write" on public.workout_exercises
  for all using (exists (select 1 from workouts w where w.id = workout_id and w.user_id = auth.uid()))
  with check (exists (select 1 from workouts w where w.id = workout_id and w.user_id = auth.uid()));

create policy "workout sets read" on public.workout_sets
  for select using (exists (
    select 1 from workout_exercises we join workouts w on w.id = we.workout_id
    where we.id = workout_exercise_id
      and (w.user_id = auth.uid() or (w.status = 'completed' and is_friend(auth.uid(), w.user_id)))
  ));
create policy "workout sets write" on public.workout_sets
  for all using (exists (
    select 1 from workout_exercises we join workouts w on w.id = we.workout_id
    where we.id = workout_exercise_id and w.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from workout_exercises we join workouts w on w.id = we.workout_id
    where we.id = workout_exercise_id and w.user_id = auth.uid()
  ));

create policy "own schedule" on public.scheduled_workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own records" on public.personal_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own goals" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own achievements read" on public.user_achievements
  for select using (
    auth.uid() = user_id
    or exists (select 1 from profiles p where p.id = user_id and can_view_profile(auth.uid(), p.id))
  );
create policy "achievements server write" on public.user_achievements
  for insert with check (auth.uid() = user_id);

create policy "own xp read" on public.xp_transactions
  for select using (auth.uid() = user_id);
-- No client insert policy: XP is written by the award_xp function (security definer).

create policy "challenges readable" on public.challenges
  for select using (true);
create policy "own challenge participation" on public.challenge_participants
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "friendships visible to parties" on public.friendships
  for select using (auth.uid() = requester_id or auth.uid() = addressee_id);
create policy "send friend requests" on public.friendships
  for insert with check (auth.uid() = requester_id);
create policy "respond to requests" on public.friendships
  for update using (auth.uid() = requester_id or auth.uid() = addressee_id);
create policy "remove friendship" on public.friendships
  for delete using (auth.uid() = requester_id or auth.uid() = addressee_id);

create policy "posts visible per privacy" on public.posts
  for select using (can_view_post(auth.uid(), posts));
create policy "own posts write" on public.posts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "comments on visible posts" on public.comments
  for select using (exists (select 1 from posts p where p.id = post_id and can_view_post(auth.uid(), p)));
create policy "own comments write" on public.comments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "likes on visible posts" on public.likes
  for select using (exists (select 1 from posts p where p.id = post_id and can_view_post(auth.uid(), p)));
create policy "own likes write" on public.likes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own notifications" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "submit reports" on public.reports
  for insert with check (auth.uid() = reporter_id);
create policy "read own reports" on public.reports
  for select using (auth.uid() = reporter_id);
