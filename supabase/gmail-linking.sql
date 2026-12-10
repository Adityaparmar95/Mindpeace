-- Verified Gmail linking for Mindbridge username/password accounts.
-- Run once in the existing Supabase project after account-platform.sql.
-- The account API stores only a SHA-256 hash of the one-time verification code.
alter table public.mindbridge_users add column if not exists gmail_pending_email text;
create unique index if not exists mindbridge_users_verified_gmail_unique
  on public.mindbridge_users (lower(gmail_email))
  where gmail_verified = true and gmail_email is not null;

comment on column public.mindbridge_users.gmail_verified
  is 'True only after the account owner proves control of the Gmail address using the emailed one-time code.';
