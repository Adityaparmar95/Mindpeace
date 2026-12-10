-- Mindbridge cloud storage schema (Supabase Postgres)
-- Run once in Supabase Dashboard -> SQL Editor -> New query.

create table if not exists public.mindbridge_sessions (
  session_id text primary key,
  progress jsonb not null default '{}'::jsonb,
  attempts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.mindbridge_rate_limits (
  session_id text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

alter table public.mindbridge_sessions enable row level security;
alter table public.mindbridge_rate_limits enable row level security;

-- Only the server-side Supabase secret/service-role key accesses these tables.
revoke all on table public.mindbridge_sessions from anon, authenticated;
revoke all on table public.mindbridge_rate_limits from anon, authenticated;
grant all on table public.mindbridge_sessions to service_role;
grant all on table public.mindbridge_rate_limits to service_role;

create or replace function public.mindbridge_increment_attempt(
  p_session_id text,
  p_question_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  next_attempt integer;
begin
  insert into public.mindbridge_sessions as existing (session_id, attempts, updated_at)
  values (p_session_id, jsonb_build_object(p_question_id, 1), now())
  on conflict (session_id) do update
    set attempts = jsonb_set(
      coalesce(existing.attempts, '{}'::jsonb),
      array[p_question_id],
      to_jsonb(least(5, coalesce((existing.attempts ->> p_question_id)::integer, 0) + 1)),
      true
    ),
    updated_at = now()
  returning (attempts ->> p_question_id)::integer into next_attempt;

  return next_attempt;
end;
$$;

create or replace function public.mindbridge_allow_request(
  p_session_id text,
  p_limit integer default 35
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  insert into public.mindbridge_rate_limits as existing (session_id, window_started_at, request_count)
  values (p_session_id, now(), 1)
  on conflict (session_id) do update
    set request_count = case
      when existing.window_started_at < now() - interval '1 minute' then 1
      else existing.request_count + 1
    end,
    window_started_at = case
      when existing.window_started_at < now() - interval '1 minute' then now()
      else existing.window_started_at
    end
  returning request_count into current_count;

  return current_count <= greatest(1, least(120, p_limit));
end;
$$;

revoke all on function public.mindbridge_increment_attempt(text, text) from public, anon, authenticated;
revoke all on function public.mindbridge_allow_request(text, integer) from public, anon, authenticated;
grant execute on function public.mindbridge_increment_attempt(text, text) to service_role;
grant execute on function public.mindbridge_allow_request(text, integer) to service_role;
