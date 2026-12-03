-- 思鋒教育 Mindficient Education — Paper 3A Daily Listening & GMP Master Schema
-- Paste and run this once inside Supabase SQL Editor

create extension if not exists "pgcrypto";

-- 1. 15-Year Master GMP Item Bank (252 items from 2012-2026)
create table if not exists public.gmp_bank (
  id text primary key,
  year int not null,
  theme text not null,
  q_num text not null,
  hit_rate text,
  min_hit_rate int,
  hkeaa_cp boolean default false,
  target_display text not null,
  primary_answer text not null,
  acceptable_answers jsonb not null default '[]'::jsonb,
  common_mistakes jsonb not null default '[]'::jsonb,
  tapescript_original text,
  gmp jsonb not null,
  times_assigned int not null default 0,
  last_assigned_date date
);

-- 2. Students (English Name + Class + 4-Digit PIN)
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  english_name text not null,
  class_name text not null,
  pin_code text not null check (char_length(pin_code) = 4),
  streak_days int not null default 0,
  last_completed_date date,
  total_score int not null default 0,
  quizzes_completed int not null default 0,
  created_at timestamptz not null default now(),
  unique (english_name, class_name)
);

-- 3. Daily Generated Quiz Sets (10 non-repeating items per day + cached audio URLs)
create table if not exists public.daily_sets (
  quiz_date date primary key,
  week_tag text,
  questions jsonb not null,
  created_at timestamptz not null default now()
);

-- 4. Student Quiz Attempts & Leaderboard Logs
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  quiz_date date not null,
  score int not null,
  max_score int not null default 10,
  duration_sec int default 0,
  details jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (student_id, quiz_date)
);

-- 5. Personal GMP Error Book (Spaced Repetition Tracking)
create table if not exists public.error_book (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  item_id text not null,
  target_display text not null,
  student_wrong_answer text not null,
  error_type text not null,
  gmp jsonb not null,
  miss_count int not null default 1,
  updated_at timestamptz not null default now(),
  unique (student_id, item_id)
);

-- 6. Public Audio Bucket for Zero-Lag Pre-Synthesized Chloe & Marcus WAVs
insert into storage.buckets (id, name, public)
values ('listening-audio', 'listening-audio', true)
on conflict (id) do nothing;

create index if not exists idx_gmp_bank_assigned on public.gmp_bank (times_assigned asc, min_hit_rate asc);
create index if not exists idx_attempts_date_score on public.attempts (quiz_date, score desc, duration_sec asc);
