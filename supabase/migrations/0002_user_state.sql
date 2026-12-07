-- FORGE — cloud mirror for the document store.
--
-- The client keeps an offline-first local database and mirrors it here as one
-- JSON document per user. This keeps the synchronous data-layer API intact
-- while giving hosted persistence, cross-device restore and Row Level Security
-- with no additional client wiring.
--
-- The normalized schema in 0001_initial_schema.sql remains available for teams
-- that want relational reporting; this table is the sync transport.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.user_state is
  'Per-user snapshot of the FORGE document store. Credentials and session tokens are never stored here.';

alter table public.user_state enable row level security;

drop policy if exists "read own state" on public.user_state;
create policy "read own state" on public.user_state
  for select using (auth.uid() = user_id);

drop policy if exists "create own state" on public.user_state;
create policy "create own state" on public.user_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "update own state" on public.user_state;
create policy "update own state" on public.user_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "delete own state" on public.user_state;
create policy "delete own state" on public.user_state
  for delete using (auth.uid() = user_id);

-- Keep the row small and well-formed.
alter table public.user_state
  add constraint user_state_payload_is_object check (jsonb_typeof(data) = 'object');
