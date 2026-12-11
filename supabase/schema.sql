-- JSChile Trivia Live — esquema de base de datos
--
-- Pensado para un evento público, corto y sin login: cualquiera con el link
-- puede leer y escribir en estas tablas con la clave "anon". No reutilices
-- este esquema para algo que maneje datos sensibles sin revisar las políticas
-- de RLS primero.
--
-- Cómo aplicarlo: pega todo este archivo en Supabase → SQL Editor → Run.

create extension if not exists pgcrypto;

create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'podium')),
  question_index integer not null default -1,
  question_deadline timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  nickname text not null,
  score integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  question_index integer not null,
  choice integer not null,
  answered_at timestamptz not null default now(),
  unique (player_id, question_index)
);

alter table games enable row level security;
alter table players enable row level security;
alter table answers enable row level security;

drop policy if exists "games_select" on games;
drop policy if exists "games_insert" on games;
drop policy if exists "games_update" on games;
create policy "games_select" on games for select using (true);
create policy "games_insert" on games for insert with check (true);
create policy "games_update" on games for update using (true);

drop policy if exists "players_select" on players;
drop policy if exists "players_insert" on players;
drop policy if exists "players_update" on players;
create policy "players_select" on players for select using (true);
create policy "players_insert" on players for insert with check (true);
create policy "players_update" on players for update using (true);

drop policy if exists "answers_select" on answers;
drop policy if exists "answers_insert" on answers;
create policy "answers_select" on answers for select using (true);
create policy "answers_insert" on answers for insert with check (true);

-- Habilita Realtime (Postgres Changes) para que el host y los jugadores
-- se sincronicen en vivo.
alter publication supabase_realtime add table games;
alter publication supabase_realtime add table players;
alter publication supabase_realtime add table answers;
