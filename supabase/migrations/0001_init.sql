-- ============================================================================
-- SmartEC IoT Portal - Supabase Initial Schema (Non-invasive API-only design)
-- ============================================================================
-- Zero changes required in ThingsBoard or Make.
-- Run this entire script once in Supabase SQL Editor.

-- 1. Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('admin', 'customer')),
  tariff_ils_per_kwh numeric(6,4) not null default 0.6400,
  notify_email boolean not null default true,
  notify_battery_threshold numeric(4,2) not null default 3.30,
  notify_offline_hours int not null default 30,
  quiet_hours_start time,
  quiet_hours_end time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Devices cache / mapping (synced read-only from ThingsBoard REST API)
-- owner_email matches ThingsBoard customer.email or device server attribute "email".
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  tb_device_id uuid not null unique,
  tb_device_name text not null,            -- MAC address, e.g. 7C:4F:AD:79:A5:D8
  owner_email text,                        -- lowercased email from TB customer / attribute
  display_name text not null,              -- friendly Hebrew label
  location_label text,
  last_total_kwh numeric(12,3),
  last_battery_voltage numeric(5,2),
  last_alert text,
  last_month_read numeric(12,3),
  last_ts timestamptz,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_devices_owner_email
  on public.devices (lower(owner_email));

-- 3. Alarm rules (configured by customer or admin per device)
create table if not exists public.alarm_rules (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  name text not null,
  rule_type text not null check (rule_type in ('low_battery', 'offline', 'power_loss', 'high_daily_kwh')),
  threshold numeric,                       -- e.g. 3.3 (V), 30 (hours), 50 (kWh/day)
  severity text not null default 'warning' check (severity in ('info', 'warning', 'critical')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_alarm_rules_device on public.alarm_rules(device_id);

-- 4. Alarms (opened by sync/cron check, acknowledged by user)
create table if not exists public.alarms (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  rule_id uuid references public.alarm_rules(id) on delete set null,
  alarm_type text not null,                -- 'low_battery' | 'offline' | 'power_loss' | 'high_daily_kwh'
  title_he text not null,
  details_he text,
  severity text not null check (severity in ('info', 'warning', 'critical')),
  status text not null default 'active' check (status in ('active', 'acked', 'cleared')),
  observed_value text,
  started_at timestamptz not null default now(),
  acked_at timestamptz,
  acked_by uuid references public.profiles(id),
  cleared_at timestamptz
);

create index if not exists idx_alarms_device_status on public.alarms(device_id, status);

-- ============================================================================
-- Helper functions & Row Level Security (RLS)
-- ============================================================================

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_user_email()
returns text language sql stable security definer set search_path = public as $$
  select lower(email) from public.profiles where id = auth.uid();
$$;

create or replace function public.has_device_access(p_device_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.devices d
    where d.id = p_device_id
      and d.owner_email is not null
      and lower(d.owner_email) = public.current_user_email()
  );
$$;

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.alarm_rules enable row level security;
alter table public.alarms enable row level security;

-- Profiles policies
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- Devices policies
drop policy if exists "devices_select" on public.devices;
create policy "devices_select" on public.devices
  for select using (public.has_device_access(id));

drop policy if exists "devices_update_owner" on public.devices;
create policy "devices_update_owner" on public.devices
  for update using (public.has_device_access(id));

drop policy if exists "devices_admin_all" on public.devices;
create policy "devices_admin_all" on public.devices
  for all using (public.is_admin());

-- Alarm rules policies
drop policy if exists "alarm_rules_access" on public.alarm_rules;
create policy "alarm_rules_access" on public.alarm_rules
  for all using (public.has_device_access(device_id));

-- Alarms policies
drop policy if exists "alarms_select" on public.alarms;
create policy "alarms_select" on public.alarms
  for select using (public.has_device_access(device_id));

drop policy if exists "alarms_update" on public.alarms;
create policy "alarms_update" on public.alarms
  for update using (public.has_device_access(device_id));

-- ============================================================================
-- Auto-create profile when a user signs up (requires email verification in prod)
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(trim(new.email)),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Explicit grants (required on newer Supabase projects with strict defaults)
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all sequences in schema public to service_role, authenticated;

-- ============================================================================
-- To promote your own account to admin after first sign-in, run:
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- ============================================================================
