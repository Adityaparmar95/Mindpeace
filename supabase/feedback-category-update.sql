-- Extend feedback topics used by the redesigned Feedback page.
-- Run this once in the existing Supabase project's SQL Editor.
alter table public.mindbridge_feedback
  drop constraint if exists mindbridge_feedback_category_check;

alter table public.mindbridge_feedback
  add constraint mindbridge_feedback_category_check
  check (category in ('UI & Motion','Bug Report','Feature Idea','General Feedback','AI / Code Quality'));
