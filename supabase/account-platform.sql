-- Mindbridge account platform migration. Run AFTER the existing supabase/schema.sql.
-- Existing anonymous sessions remain untouched; guest progress can be imported after sign-in.
create extension if not exists pgcrypto;

create table if not exists public.mindbridge_users (
 id uuid primary key default gen_random_uuid(),
 username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
 display_name text not null check (char_length(display_name) between 2 and 60),
 password_hash text not null,
 gmail_email text,
 gmail_verified boolean not null default false,
 gmail_verification_hash text,
 gmail_verification_expires_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.mindbridge_auth_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 token_hash text not null unique,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now()
);
create index if not exists mindbridge_auth_sessions_user_idx on public.mindbridge_auth_sessions(user_id);
create index if not exists mindbridge_auth_sessions_expiry_idx on public.mindbridge_auth_sessions(expires_at);

create table if not exists public.mindbridge_notes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 title text not null,
 content text not null,
 subject text not null default '',
 topic_id uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists mindbridge_notes_user_updated_idx on public.mindbridge_notes(user_id,updated_at desc);

create table if not exists public.mindbridge_topics (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 name text not null,
 subject text not null default '',
 mastered boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,subject,name)
);
create index if not exists mindbridge_topics_user_idx on public.mindbridge_topics(user_id,created_at desc);

create table if not exists public.mindbridge_study_logs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 topic text not null,
 minutes integer not null check (minutes between 1 and 1440),
 studied_at timestamptz not null default now()
);
create index if not exists mindbridge_study_logs_user_idx on public.mindbridge_study_logs(user_id,studied_at desc);

create table if not exists public.mindbridge_mock_tests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 topic text not null,
 question_count integer not null check (question_count in (5,10,15)),
 correct_count integer not null check (correct_count between 0 and question_count),
 accuracy integer not null check (accuracy between 0 and 100),
 answers jsonb not null default '[]'::jsonb,
 completed_at timestamptz not null default now()
);
create index if not exists mindbridge_mock_tests_user_idx on public.mindbridge_mock_tests(user_id,completed_at desc);

create table if not exists public.mindbridge_feedback (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 category text not null check (category in ('Bug Report','Feature Idea','AI / Code Quality','General Feedback')),
 rating integer not null check (rating between 1 and 5),
 message text not null,
 created_at timestamptz not null default now()
);
create index if not exists mindbridge_feedback_user_idx on public.mindbridge_feedback(user_id,created_at desc);


create table if not exists public.mindbridge_user_progress (
 user_id uuid primary key references public.mindbridge_users(id) on delete cascade,
 progress jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);

create table if not exists public.mindbridge_chat_sessions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.mindbridge_users(id) on delete cascade,
 title text not null default 'Reze conversation',
 messages jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists mindbridge_chat_sessions_user_idx on public.mindbridge_chat_sessions(user_id,updated_at desc);

-- All access is server-mediated using SUPABASE_SECRET_KEY / service_role.
do $$
declare t text;
begin
 foreach t in array array['mindbridge_users','mindbridge_auth_sessions','mindbridge_notes','mindbridge_topics','mindbridge_study_logs','mindbridge_mock_tests','mindbridge_feedback','mindbridge_chat_sessions','mindbridge_user_progress']
 loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from anon, authenticated',t);
  execute format('grant all on table public.%I to service_role',t);
 end loop;
end $$;

-- Remove expired sessions safely during ordinary application activity / scheduled cleanup.
create or replace function public.mindbridge_cleanup_expired_auth_sessions()
returns integer language plpgsql security definer set search_path=public as $$
declare removed integer;
begin
 delete from public.mindbridge_auth_sessions where expires_at < now();
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.mindbridge_cleanup_expired_auth_sessions() from public,anon,authenticated;
grant execute on function public.mindbridge_cleanup_expired_auth_sessions() to service_role;
