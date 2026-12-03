-- ============================================================================
-- Thanavuddho Digital Library — Supabase Cloud PostgreSQL Schema
-- วิธีใช้งาน: คัดลอกโค้ดทั้งหมดนี้ไปวางใน Supabase -> SQL Editor -> กด Run ครั้งเดียวจบ!
-- ============================================================================

-- 1. ตารางสมาชิก (ผูกคะแนน + การยืมหนังสือติดกับอีเมลสมาชิกถาวร)
create table if not exists public.library_users (
  email text primary key,
  id text not null,
  member_card_id text,
  name text not null default 'สมาชิกหอสมุด',
  phone text,
  age_range text,
  role text not null default 'member',
  picture text,
  email_verified boolean not null default false,
  password_hash text,
  bound_type text default 'email',
  points integer not null default 0,
  loans jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

create index if not exists idx_library_users_phone on public.library_users (phone);

-- 2. ตารางประวัติรายรับ-รายจ่ายแต้มสะสม & ล็อกเควสต์ที่ทำแล้วต่อบัญชี
create table if not exists public.points_history (
  id text primary key,
  user_id text not null,
  user_email text not null,
  type text not null,
  points integer not null default 0,
  title text not null,
  detail text,
  source_id text,
  timestamp timestamptz not null default now()
);

create index if not exists idx_points_history_email on public.points_history (user_email, timestamp desc);
create index if not exists idx_points_history_source on public.points_history (user_email, type, source_id);

-- 3. ตารางกิจกรรมเรียนรู้รายวัน (คุมโควตา 100 แต้ม/วัน)
create table if not exists public.user_daily_activity (
  activity_key text primary key,
  user_email text not null,
  date text not null,
  chapters_read jsonb not null default '[]'::jsonb,
  articles_read jsonb not null default '[]'::jsonb,
  video_seconds integer not null default 0,
  audio_seconds integer not null default 0,
  quizzes_completed jsonb not null default '[]'::jsonb,
  points_earned_today integer not null default 0,
  daily_learning_points integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 4. ตารางคำสั่งแลกของรางวัล
create table if not exists public.reward_redemptions (
  id text primary key,
  reward_id text not null,
  reward_title text not null,
  reward_image text,
  reward_category text,
  points_deducted integer not null,
  user_id text not null,
  user_email text not null,
  user_name text,
  recipient_name text not null,
  recipient_phone text not null,
  shipping_address text not null,
  note text,
  status text not null default 'pending',
  tracking_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reward_redemptions_email on public.reward_redemptions (user_email, created_at desc);

-- ปิด RLS เพื่อให้ Server API อ่านเขียนได้ทันที (ควบคุมสิทธิ์ทั้งหมดผ่าน Next.js API Routes)
alter table public.library_users disable row level security;
alter table public.points_history disable row level security;
alter table public.user_daily_activity disable row level security;
alter table public.reward_redemptions disable row level security;
