-- Reference PostgreSQL / Supabase migration (for optional cloud migration later)
create table games (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  team_size int not null default 5,
  map_pools_json jsonb not null default '{}'::jsonb
);

create table players (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  steam_id64 text unique,
  discord_id text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table player_ratings (
  player_id uuid references players(id) on delete cascade,
  game_id uuid references games(id) on delete cascade,
  mu double precision not null default 25.0,
  sigma double precision not null default 8.333,
  matches_played int not null default 0,
  primary key (player_id, game_id)
);

create table veto_rooms (
  code text primary key,
  game_id uuid references games(id) not null,
  mode text not null check (mode in ('classic', 'premier')),
  map_pool_json jsonb not null,
  state_json jsonb not null default '{}'::jsonb,
  captain_a_id uuid references players(id),
  captain_b_id uuid references players(id),
  decider_map text,
  created_at timestamptz not null default now()
);

create table matches (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references games(id) not null,
  veto_room_code text references veto_rooms(code),
  map_name text,
  team_a_score int not null default 0,
  team_b_score int not null default 0,
  source text not null check (source in ('manual', 'log_upload', 'watcher', 'http_stream', 'demo')),
  status text not null default 'live' check (status in ('live', 'pending_confirm', 'final')),
  ratings_applied boolean not null default false,
  raw_log_url text,
  unmatched_players_json jsonb not null default '[]'::jsonb,
  rating_deltas_json jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create table match_participants (
  match_id uuid references matches(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,
  team text not null check (team in ('A', 'B')),
  kills int not null default 0,
  deaths int not null default 0,
  assists int not null default 0,
  damage int not null default 0,
  play_weight double precision not null default 1.0,
  primary key (match_id, player_id)
);

create table cs2_ingest_tokens (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  owner_player_id uuid references players(id),
  token_hash text unique not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table ingest_chunks (
  idempotency_key text primary key,
  session_id text not null,
  source text not null check (source in ('logs', 'console')),
  file_name text not null,
  start_offset bigint not null,
  end_offset bigint not null,
  token_id uuid references cs2_ingest_tokens(id),
  received_at timestamptz not null default now()
);
