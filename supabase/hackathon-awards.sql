-- Server-authoritative, idempotent Bug Hunt XP awards.
-- Run once after supabase/account-platform.sql.
create table if not exists public.mindbridge_bug_hunt_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.mindbridge_users(id) on delete cascade,
  challenge_id text not null check (char_length(challenge_id) between 8 and 100),
  score integer not null check (score between 0 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, challenge_id)
);

alter table public.mindbridge_bug_hunt_awards enable row level security;
revoke all on table public.mindbridge_bug_hunt_awards from anon, authenticated;
grant all on table public.mindbridge_bug_hunt_awards to service_role;

create or replace function public.mindbridge_award_bug_hunt_xp(
  p_user_id uuid,
  p_challenge_id text,
  p_score integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
begin
  if p_challenge_id is null or char_length(p_challenge_id) < 8
     or char_length(p_challenge_id) > 100 or p_score < 0 or p_score > 100 then
    raise exception 'Invalid Bug Hunt award input';
  end if;

  insert into public.mindbridge_bug_hunt_awards(user_id, challenge_id, score)
  values (p_user_id, p_challenge_id, p_score)
  on conflict (user_id, challenge_id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return false;
  end if;

  insert into public.mindbridge_user_progress(user_id, progress, updated_at)
  values (p_user_id, jsonb_build_object('xp', 50), now())
  on conflict (user_id) do update
    set progress = jsonb_set(
      coalesce(public.mindbridge_user_progress.progress, '{}'::jsonb),
      '{xp}',
      to_jsonb(coalesce(nullif(public.mindbridge_user_progress.progress ->> 'xp', '')::integer, 0) + 50),
      true
    ),
    updated_at = now();

  return true;
end;
$$;

revoke all on function public.mindbridge_award_bug_hunt_xp(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.mindbridge_award_bug_hunt_xp(uuid, text, integer) to service_role;
