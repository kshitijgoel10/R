-- Ghar Ka Menu: MVP schema (Postgres / Supabase)
-- Revised 2026-12-14: first-household signup under RLS, invite join for a
-- second login, members.role and members.eats_dinner_at_home, tighter RLS.
-- See CHANGES.md next to this file.

create extension if not exists "pgcrypto";

create table households (
  id uuid primary key default gen_random_uuid(),
  name text,
  city text,
  pin_code text,
  timezone text not null default 'Asia/Kolkata',
  family_message_time time not null default '21:00',
  lock_time time not null default '22:00',
  language text not null default 'en',
  -- Short code a second family member enters to join this household.
  invite_code text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table app_users (
  id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  display_name text,
  phone text not null,
  whatsapp_opt_in_at timestamptz,
  created_at timestamptz not null default now()
);
create index app_users_household_idx on app_users(household_id);

create type member_goal as enum ('none','lose_weight','more_protein','low_salt','low_sugar','toddler');

create table members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  role text not null default 'adult' check (role in ('adult','child','elder')),
  age_band text check (age_band in ('toddler','child','teen','adult','elder')),
  goal member_goal not null default 'none',
  default_roti int not null default 2 check (default_roti between 0 and 10),
  -- false for someone who usually eats dinner elsewhere (hostel, night shift);
  -- the planner leaves them out of roti totals unless a plan says otherwise.
  eats_dinner_at_home boolean not null default true,
  sort_order int not null default 0
);
create index members_household_idx on members(household_id);

create table cooks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  whatsapp_phone text not null,
  language text not null default 'hi',
  meals text[] not null default array['dinner'],
  arrival_time time not null default '19:00',
  lead_minutes int not null default 180,
  days_off int[] not null default array[]::int[], -- 0=Sunday .. 6=Saturday
  consent_given_at timestamptz
);
create index cooks_household_idx on cooks(household_id);

create table food_rules (
  household_id uuid primary key references households(id) on delete cascade,
  diet text not null default 'veg' check (diet in ('veg','veg_egg','non_veg')),
  no_egg_weekdays int[] not null default array[]::int[], -- 0=Sunday .. 6=Saturday
  dislikes text[] not null default array[]::text[],
  fasting_weekdays int[] not null default array[]::int[]
);

create table dishes (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_hi text not null,
  tags text[] not null default array[]::text[],
  ingredients text[] not null default array[]::text[],
  minutes int,
  approx_protein_g int,
  has_egg boolean not null default false,
  has_roti boolean not null default false,
  photo_url text
);

create table taste_scores (
  household_id uuid not null references households(id) on delete cascade,
  dish_id uuid not null references dishes(id) on delete cascade,
  initial_score smallint not null check (initial_score between -1 and 1),
  learned_weight real not null default 0,
  updated_at timestamptz not null default now(),
  primary key (household_id, dish_id)
);

create type plan_status as enum ('draft','confirmed','changed','skipped');

create table plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  plan_date date not null,
  meal text not null default 'dinner',
  dish_id uuid references dishes(id),
  status plan_status not null default 'draft',
  roti_total int,
  guests int not null default 0,
  people_out uuid[] not null default array[]::uuid[],
  reason text,
  per_person_notes jsonb not null default '{}'::jsonb,
  confirmed_by text check (confirmed_by in ('user','silence')),
  cook_message_sent_at timestamptz,
  unique (household_id, plan_date, meal)
);

create table plan_events (
  id bigserial primary key,
  household_id uuid not null references households(id) on delete cascade,
  plan_id uuid references plans(id) on delete set null,
  kind text not null, -- approved, swapped, skipped, eating_out, guests, cook_ok, cook_out_of
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index plan_events_household_idx on plan_events(household_id, created_at);

create table pantry_signals (
  id bigserial primary key,
  household_id uuid not null references households(id) on delete cascade,
  item text not null,
  state text not null check (state in ('in','out')),
  source text not null check (source in ('cook_reply','order','plan','user')),
  created_at timestamptz not null default now()
);
create index pantry_signals_household_idx on pantry_signals(household_id, created_at);

create table shopping_items (
  id bigserial primary key,
  household_id uuid not null references households(id) on delete cascade,
  item text not null,
  qty text,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index shopping_items_household_idx on shopping_items(household_id);

create table messages (
  id bigserial primary key,
  household_id uuid references households(id) on delete cascade,
  direction text not null check (direction in ('out','in')),
  audience text not null check (audience in ('family','cook')),
  template text,
  idempotency_key text unique,
  payload jsonb not null default '{}'::jsonb,
  provider_message_id text,
  status text,
  created_at timestamptz not null default now()
);
create index messages_household_idx on messages(household_id, created_at);

-- ---------------------------------------------------------------------------
-- Row-level security: a user sees only their own household.
-- Server jobs (cron, WhatsApp webhook) use the service role and bypass RLS.
-- ---------------------------------------------------------------------------
alter table households enable row level security;
alter table app_users enable row level security;
alter table members enable row level security;
alter table cooks enable row level security;
alter table food_rules enable row level security;
alter table dishes enable row level security;
alter table taste_scores enable row level security;
alter table plans enable row level security;
alter table plan_events enable row level security;
alter table pantry_signals enable row level security;
alter table shopping_items enable row level security;
alter table messages enable row level security;

-- Security definer so it can read app_users without tripping app_users' own
-- policy (which calls this function). search_path pinned for safety.
create or replace function public.my_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from public.app_users where id = auth.uid()
$$;
revoke execute on function public.my_household() from public, anon;
grant execute on function public.my_household() to authenticated;

-- households: read and edit your own. No direct insert or delete; new
-- households come only from create_household() below.
create policy own_household_select on households for select to authenticated
  using (id = (select my_household()));
create policy own_household_update on households for update to authenticated
  using (id = (select my_household()))
  with check (id = (select my_household()));

-- app_users: see everyone in your household, edit only your own row and never
-- move it to another household. Rows are created by create_household() or
-- join_household(), so nobody can attach another login to their household.
create policy own_user_select on app_users for select to authenticated
  using (household_id = (select my_household()));
create policy own_user_update on app_users for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and household_id = (select my_household()));

create policy own_members on members for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_cooks on cooks for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_rules on food_rules for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_taste on taste_scores for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_plans on plans for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_events on plan_events for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_pantry on pantry_signals for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
create policy own_shopping on shopping_items for all to authenticated
  using (household_id = (select my_household()))
  with check (household_id = (select my_household()));
-- messages are written by the server (service role); users can only read.
create policy own_messages on messages for select to authenticated
  using (household_id = (select my_household()));

-- dishes is a shared catalogue: readable by all signed-in users.
create policy read_dishes on dishes for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Signup: a signed-in user with no household creates one.
-- Called from the app at the start of setup, before the taste swipe:
--   supabase.rpc('create_household', { p_name, p_city, p_pin_code, p_display_name })
-- Creates the household, the caller's app_users row (phone from auth) and a
-- default food_rules row, in one transaction. Returns the household id.
-- ---------------------------------------------------------------------------
create or replace function public.create_household(
  p_name text default null,
  p_city text default null,
  p_pin_code text default null,
  p_display_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_household uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if exists (select 1 from app_users where id = v_uid) then
    raise exception 'user already belongs to a household' using errcode = '23505';
  end if;

  select coalesce(phone, '') into v_phone from auth.users where id = v_uid;
  if v_phone is null or v_phone = '' then
    raise exception 'user has no verified phone' using errcode = '22023';
  end if;

  insert into households (name, city, pin_code, created_by)
  values (p_name, p_city, p_pin_code, v_uid)
  returning id into v_household;

  insert into app_users (id, household_id, display_name, phone)
  values (v_uid, v_household, p_display_name, v_phone);

  insert into food_rules (household_id) values (v_household);

  return v_household;
end;
$$;
revoke execute on function public.create_household(text, text, text, text) from public, anon;
grant execute on function public.create_household(text, text, text, text) to authenticated;

-- Second login (spouse, parent): join an existing household by invite code.
--   supabase.rpc('join_household', { p_invite_code, p_display_name })
create or replace function public.join_household(
  p_invite_code text,
  p_display_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_household uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if exists (select 1 from app_users where id = v_uid) then
    raise exception 'user already belongs to a household' using errcode = '23505';
  end if;

  select id into v_household from households
  where invite_code = upper(trim(p_invite_code));
  if v_household is null then
    raise exception 'invalid invite code' using errcode = '22023';
  end if;

  select coalesce(phone, '') into v_phone from auth.users where id = v_uid;
  if v_phone is null or v_phone = '' then
    raise exception 'user has no verified phone' using errcode = '22023';
  end if;

  insert into app_users (id, household_id, display_name, phone)
  values (v_uid, v_household, p_display_name, v_phone);

  return v_household;
end;
$$;
revoke execute on function public.join_household(text, text) from public, anon;
grant execute on function public.join_household(text, text) to authenticated;
