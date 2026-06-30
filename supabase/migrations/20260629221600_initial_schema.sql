create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  privy_user_id text not null unique,
  wallet_address text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mission_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  current_step integer not null default 0 check (current_step between 0 and 7),
  completed_steps integer[] not null default '{}',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (profile_id)
);

create table if not exists public.faucet_claims (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  wallet_address text not null,
  eth_tx_hash text,
  learn_tx_hash text,
  status text not null check (status in ('pending', 'confirmed', 'failed')),
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  privy_user_id text,
  step integer not null check (step between 0 and 7),
  event_name text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists profiles_wallet_address_idx
  on public.profiles (wallet_address);

create index if not exists faucet_claims_profile_wallet_created_idx
  on public.faucet_claims (profile_id, wallet_address, created_at desc);

create index if not exists analytics_events_session_created_idx
  on public.analytics_events (session_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.mission_progress enable row level security;
alter table public.faucet_claims enable row level security;
alter table public.analytics_events enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.mission_progress from anon, authenticated;
revoke all on public.faucet_claims from anon, authenticated;
revoke all on public.analytics_events from anon, authenticated;

grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.mission_progress to service_role;
grant select, insert, update, delete on public.faucet_claims to service_role;
grant select, insert, update, delete on public.analytics_events to service_role;
