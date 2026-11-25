-- Core schema (Phase 1). See docs/PLAN.md "Data model refinements".
--
-- Conventions:
-- * Text + CHECK constraints instead of Postgres enums: enums are painful to change, and the
--   clothing taxonomy will evolve. Only small, stable sets (category slots, statuses, style
--   families) are checked here; long lists (subcategories, occasions) are validated in the app
--   (src/domain/).
-- * Every user-owned table has `user_id default auth.uid()`, so the client never sends it.
-- * Child tables also carry user_id, with composite foreign keys (parent_id, user_id). A row can
--   then only point at parents owned by the same user (you can't put someone else's item in your
--   outfit), and every RLS policy stays a simple `user_id = auth.uid()`.
-- * Wear dates are `date` (the user's calendar day), not timestamps: "worn 2 days ago" must not
--   shift at midnight UTC (IST is UTC+5:30).

-- ---------------------------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- profiles: one row per user, created by a trigger when they first sign in
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 60),
  -- Human-readable place label from geocoding, e.g. "Kolkata, West Bengal".
  city text check (char_length(city) between 1 and 120),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  default_occasion text not null default 'college'
    check (char_length(default_occasion) between 1 and 40),
  style_prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(style_prefs) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- City and coordinates always come together from geocoding; never half-filled.
  constraint profiles_location_complete
    check ((city is null) = (lat is null) and (lat is null) = (lon is null))
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Runs as the table owner (security definer) because sign-up happens inside the Auth service,
-- whose database role can't write to public.profiles. search_path is pinned so the function
-- can't be tricked into resolving a malicious object.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(
      left(
        btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')),
        60
      ),
      ''
    )
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill: anyone who signed in to this project before the trigger existed (e.g. a test sign-in
-- on the hosted project) also gets a profile row.
insert into public.profiles (id, display_name)
select
  u.id,
  nullif(
    left(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), 60),
    ''
  )
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------------------------
-- items: one row per piece of clothing
-- ---------------------------------------------------------------------------------------------

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text check (char_length(name) between 1 and 80),
  -- Engine slot. Subcategory (kurta, jeans, saree, …) is validated in src/domain/.
  category text not null
    check (category in ('top', 'bottom', 'one_piece', 'layer', 'footwear', 'accessory')),
  subcategory text not null check (char_length(subcategory) between 1 and 40),
  colors text[] not null default '{}' check (cardinality(colors) <= 5),
  color_hex text[] not null default '{}' check (cardinality(color_hex) <= 5),
  pattern text check (char_length(pattern) between 1 and 30),
  fabric text check (char_length(fabric) between 1 and 30),
  style_family text not null default 'western'
    check (style_family in ('western', 'ethnic', 'fusion', 'activewear')),
  formality smallint not null default 2 check (formality between 1 and 5),
  warmth smallint not null default 1 check (warmth between 1 and 3),
  occasion_tags text[] not null default '{}' check (cardinality(occasion_tags) <= 20),
  status text not null default 'clean'
    check (status in ('clean', 'in_laundry', 'at_ironing', 'lent', 'stored')),
  -- Free text for now ("Riya"); becomes a friend link in Phase 4.
  lent_to text check (char_length(lent_to) between 1 and 60),
  wears_before_wash smallint not null default 1 check (wears_before_wash between 1 and 50),
  wears_since_wash smallint not null default 0 check (wears_since_wash >= 0),
  wear_count integer not null default 0 check (wear_count >= 0),
  last_worn_on date,
  favorite boolean not null default false,
  photo_path text,
  thumb_path text,
  is_demo boolean not null default false,
  -- "Delete" archives the row (keeps wear history and suggestion logs consistent).
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_id_user_unique unique (id, user_id),
  -- Photo paths must live in the owner's storage folder: "{user_id}/…".
  constraint items_photo_path_owned
    check (photo_path is null or photo_path like user_id::text || '/%'),
  constraint items_thumb_path_owned
    check (thumb_path is null or thumb_path like user_id::text || '/%')
);

create index items_user_active_idx on public.items (user_id, status) where archived_at is null;

create trigger items_set_updated_at
before update on public.items
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- outfits + outfit_items
-- ---------------------------------------------------------------------------------------------

create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('suggested', 'manual', 'planned')),
  occasion text check (char_length(occasion) between 1 and 40),
  name text check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  constraint outfits_id_user_unique unique (id, user_id)
);

create index outfits_user_created_idx on public.outfits (user_id, created_at desc);

create table public.outfit_items (
  outfit_id uuid not null,
  item_id uuid not null,
  user_id uuid not null default auth.uid(),
  role text not null
    check (role in ('top', 'bottom', 'one_piece', 'layer', 'footwear', 'accessory')),
  primary key (outfit_id, item_id),
  constraint outfit_items_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete cascade,
  constraint outfit_items_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

create index outfit_items_item_idx on public.outfit_items (item_id);

-- ---------------------------------------------------------------------------------------------
-- wear_logs + wear_log_items: what was worn on which day (written via log_wear())
-- ---------------------------------------------------------------------------------------------

create table public.wear_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid,
  worn_on date not null,
  occasion text check (char_length(occasion) between 1 and 40),
  note text check (char_length(note) between 1 and 280),
  created_at timestamptz not null default now(),
  constraint wear_logs_id_user_unique unique (id, user_id),
  -- `set null (outfit_id)` clears only outfit_id; a plain `set null` would also null user_id.
  constraint wear_logs_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete set null (outfit_id)
);

create index wear_logs_user_worn_idx on public.wear_logs (user_id, worn_on desc);
create index wear_logs_outfit_idx on public.wear_logs (outfit_id) where outfit_id is not null;

create table public.wear_log_items (
  wear_log_id uuid not null,
  item_id uuid not null,
  user_id uuid not null default auth.uid(),
  primary key (wear_log_id, item_id),
  constraint wear_log_items_log_fk foreign key (wear_log_id, user_id)
    references public.wear_logs (id, user_id) on delete cascade,
  constraint wear_log_items_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

create index wear_log_items_item_idx on public.wear_log_items (item_id);

-- ---------------------------------------------------------------------------------------------
-- planned_events
-- ---------------------------------------------------------------------------------------------

create table public.planned_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_date date not null,
  occasion text not null check (char_length(occasion) between 1 and 40),
  title text check (char_length(title) between 1 and 80),
  outfit_id uuid,
  note text check (char_length(note) between 1 and 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planned_events_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete set null (outfit_id)
);

create index planned_events_user_date_idx on public.planned_events (user_id, event_date);
create index planned_events_outfit_idx on public.planned_events (outfit_id)
  where outfit_id is not null;

create trigger planned_events_set_updated_at
before update on public.planned_events
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- suggestion_events: training data for the Phase 5 ranking model
-- ---------------------------------------------------------------------------------------------

create table public.suggestion_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- All outfits shown together share a request_id: the query group ("qid") for learning to rank.
  request_id uuid not null,
  source text not null check (source in ('today', 'plan')),
  engine_version text not null check (char_length(engine_version) between 1 and 20),
  occasion text not null check (char_length(occasion) between 1 and 40),
  target_date date not null,
  weather jsonb,
  item_ids uuid[] not null check (cardinality(item_ids) between 1 and 8),
  features jsonb not null default '{}'::jsonb,
  score real not null,
  rank smallint not null check (rank between 1 and 50),
  action text not null default 'shown' check (action in ('shown', 'worn', 'liked', 'skipped')),
  acted_at timestamptz,
  constraint suggestion_events_request_rank_unique unique (user_id, request_id, rank)
);

create index suggestion_events_user_created_idx
  on public.suggestion_events (user_id, created_at desc);
