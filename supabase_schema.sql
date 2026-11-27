-- Exécuter ce script dans Supabase -> SQL Editor -> New Query

-- 1. Table principale de synchronisation de l'espace de travail ProTrack ATS
create table if not exists public.protrack_state (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. Table des profils utilisateurs liés à Supabase Auth (Recruteurs & Candidats)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null default 'candidate' check (role in ('admin', 'rh', 'manager', 'candidate')),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Activation de Row Level Security (RLS)
alter table public.protrack_state enable row level security;
alter table public.profiles enable row level security;

-- Politiques de lecture/écriture pour les utilisateurs authentifiés et le portail candidat
create policy "Lecture espace ProTrack"
  on public.protrack_state for select
  using (true);

create policy "Mise a jour espace ProTrack"
  on public.protrack_state for all
  using (true)
  with check (true);

create policy "Lecture de son propre profil"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Insertion de son propre profil"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Modification de son propre profil"
  on public.profiles for update
  using (auth.uid() = id);

-- Activer la synchronisation temps réel (Realtime)
alter publication supabase_realtime add table public.protrack_state;