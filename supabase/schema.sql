-- ============================================================================
-- MC Mod Creator — schéma Supabase
-- À exécuter une fois dans Supabase > SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Mods publiés (bibliothèque + store)
create table if not exists public.mods (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  owner_name      text,
  name            text not null,
  mod_id          text not null,
  description     text default '',
  mc_version      text not null,
  loader          text not null check (loader in ('forge', 'neoforge', 'fabric')),
  version         text not null,
  tags            text[] default '{}',
  icon            text,
  visibility      text not null default 'public' check (visibility in ('public', 'private')),
  downloads       integer not null default 0,
  github_url      text,
  jar_path        text,
  element_counts  jsonb default '{}'::jsonb,
  project         jsonb not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists mods_visibility_idx on public.mods (visibility, updated_at desc);
create index if not exists mods_owner_idx on public.mods (owner_id);

-- Historique des versions publiées
create table if not exists public.mod_versions (
  id          uuid primary key default gen_random_uuid(),
  mod_id      uuid not null references public.mods (id) on delete cascade,
  version     text not null,
  changelog   text default '',
  mc_version  text not null,
  loader      text not null,
  jar_path    text,
  project     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists mod_versions_mod_idx on public.mod_versions (mod_id, created_at desc);

-- Préréglages partagés
create table if not exists public.presets (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  owner_name    text,
  name          text not null,
  description   text default '',
  element_type  text not null,
  data          jsonb not null,
  is_public     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- Sécurité (RLS)
alter table public.mods enable row level security;
alter table public.mod_versions enable row level security;
alter table public.presets enable row level security;

drop policy if exists "mods lisibles" on public.mods;
create policy "mods lisibles" on public.mods for select using (visibility = 'public' or owner_id = auth.uid());
drop policy if exists "mods insert" on public.mods;
create policy "mods insert" on public.mods for insert with check (owner_id = auth.uid());
drop policy if exists "mods update" on public.mods;
create policy "mods update" on public.mods for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "mods delete" on public.mods;
create policy "mods delete" on public.mods for delete using (owner_id = auth.uid());

drop policy if exists "versions lisibles" on public.mod_versions;
create policy "versions lisibles" on public.mod_versions for select using (
  exists (select 1 from public.mods m where m.id = mod_versions.mod_id and (m.visibility = 'public' or m.owner_id = auth.uid()))
);
drop policy if exists "versions insert" on public.mod_versions;
create policy "versions insert" on public.mod_versions for insert with check (
  exists (select 1 from public.mods m where m.id = mod_versions.mod_id and m.owner_id = auth.uid())
);

drop policy if exists "presets lisibles" on public.presets;
create policy "presets lisibles" on public.presets for select using (is_public or owner_id = auth.uid());
drop policy if exists "presets insert" on public.presets;
create policy "presets insert" on public.presets for insert with check (owner_id = auth.uid());
drop policy if exists "presets delete" on public.presets;
create policy "presets delete" on public.presets for delete using (owner_id = auth.uid());

-- Compteur de téléchargements (appelable par tout le monde, ne touche qu'à ce compteur)
create or replace function public.increment_downloads(mod uuid)
returns void language sql security definer set search_path = public as $$
  update public.mods set downloads = downloads + 1 where id = mod and visibility = 'public';
$$;
grant execute on function public.increment_downloads(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- Stockage des .jar
insert into storage.buckets (id, name, public) values ('mod-files', 'mod-files', true)
on conflict (id) do nothing;

drop policy if exists "jar lecture" on storage.objects;
create policy "jar lecture" on storage.objects for select using (bucket_id = 'mod-files');
drop policy if exists "jar upload" on storage.objects;
create policy "jar upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'mod-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "jar update" on storage.objects;
create policy "jar update" on storage.objects for update to authenticated
  using (bucket_id = 'mod-files' and (storage.foldername(name))[1] = auth.uid()::text);
