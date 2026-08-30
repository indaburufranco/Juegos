-- =========================================
-- Juegos de Franco Indaburu — cuentas y puntajes
-- =========================================
-- Correr una sola vez en el SQL Editor del proyecto de Supabase que se
-- vaya a usar para Juegos (puede ser un proyecto compartido con otro
-- sitio: las tablas están prefijadas "juegos_" a propósito para no
-- chocar con nada que ya exista ahí, por ejemplo la tabla "profiles"
-- de TecnoShop).
-- Project → SQL Editor → New query → pegar todo → Run.
-- Es seguro volver a correrlo: usa "if not exists" / "or replace".

-- ---------------------------------------------------
-- 1. Perfiles públicos (nickname que se ve en el ranking)
-- ---------------------------------------------------
create table if not exists public.juegos_profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    nickname text not null,
    created_at timestamptz not null default now()
);

alter table public.juegos_profiles enable row level security;

drop policy if exists "juegos_profiles_select_public" on public.juegos_profiles;
create policy "juegos_profiles_select_public"
    on public.juegos_profiles for select
    using (true);

drop policy if exists "juegos_profiles_insert_own" on public.juegos_profiles;
create policy "juegos_profiles_insert_own"
    on public.juegos_profiles for insert
    with check (auth.uid() = id);

drop policy if exists "juegos_profiles_update_own" on public.juegos_profiles;
create policy "juegos_profiles_update_own"
    on public.juegos_profiles for update
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- ---------------------------------------------------
-- 2. Puntajes: un mejor registro por usuario + juego + métrica
-- ---------------------------------------------------
create table if not exists public.juegos_scores (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    game text not null check (game in (
        'vivorita', '2048', 'buscaminas', 'memoria', 'solitario', 'sudoku', 'crucigrama'
    )),
    metric text not null check (metric in ('score', 'seconds', 'moves')),
    value integer not null check (value >= 0),
    updated_at timestamptz not null default now(),
    unique (user_id, game, metric)
);

alter table public.juegos_scores enable row level security;

-- El ranking es público: cualquiera puede leer los puntajes de todos.
drop policy if exists "juegos_scores_select_public" on public.juegos_scores;
create policy "juegos_scores_select_public"
    on public.juegos_scores for select
    using (true);

-- Cada usuario solo puede crear/editar SUS PROPIOS puntajes.
drop policy if exists "juegos_scores_insert_own" on public.juegos_scores;
create policy "juegos_scores_insert_own"
    on public.juegos_scores for insert
    with check (auth.uid() = user_id);

drop policy if exists "juegos_scores_update_own" on public.juegos_scores;
create policy "juegos_scores_update_own"
    on public.juegos_scores for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create index if not exists juegos_scores_ranking_idx
    on public.juegos_scores (game, metric, value);
