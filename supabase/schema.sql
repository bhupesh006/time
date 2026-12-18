-- Run this SQL in your Supabase project's SQL Editor to enable cross-device sync for WorkTime.

create table if not exists public.attendance_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  morning_in bigint,
  lunch_out bigint,
  lunch_in bigint,
  day_out bigint,
  note text,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.attendance_records enable row level security;
alter table public.user_settings enable row level security;

-- Attendance RLS policies
drop policy if exists "Users can view their own attendance" on public.attendance_records;
create policy "Users can view their own attendance"
  on public.attendance_records for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own attendance" on public.attendance_records;
create policy "Users can insert their own attendance"
  on public.attendance_records for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own attendance" on public.attendance_records;
create policy "Users can update their own attendance"
  on public.attendance_records for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own attendance" on public.attendance_records;
create policy "Users can delete their own attendance"
  on public.attendance_records for delete
  using (auth.uid() = user_id);

-- Settings RLS policies
drop policy if exists "Users can view their own settings" on public.user_settings;
create policy "Users can view their own settings"
  on public.user_settings for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own settings" on public.user_settings;
create policy "Users can insert their own settings"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own settings" on public.user_settings;
create policy "Users can update their own settings"
  on public.user_settings for update
  using (auth.uid() = user_id);
