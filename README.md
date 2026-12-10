# Mindbridge — Teach, Don't Tell.

A React + Vite learning companion with a matching day/night visual system, Reze-inspired mascot assets, topic-based practice, progressive Socratic hints, and an AI tutor powered by Gemini.

## Cloud architecture

- **Frontend:** Vite static build served by Vercel.
- **Backend:** Vercel Serverless Functions in `api/`.
- **Database:** Supabase PostgreSQL for anonymous signed-session progress and attempt tracking.
- **AI:** Gemini API called only from server-side Vercel functions.
- **Security:** server-only Supabase and Gemini secrets; RLS enabled on cloud tables; correctness checked by server-side answer keys.

No local JSON database or always-on Express server is used by the deployed app.

## Setup

See [START_HERE.txt](./START_HERE.txt) for the full Supabase, GitHub, Vercel, environment-variable and local-testing steps.

1. Run `supabase/schema.sql` in your Supabase project's SQL Editor.
2. Push the project contents to the root of `Adityaparmar95/Mindpeace`.
3. Import the repository in Vercel with root `./`, framework `Vite`, build `npm run build`, and output `dist`.
4. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `SESSION_SECRET`, and `REVEAL_AFTER_ATTEMPTS` in Vercel.
5. Deploy and verify `/api/health`.

## Features

- Day and night modes with persistent theme preference.
- Six subject areas, twelve topics and 120 practice questions.
- Reze-inspired mascot mood assets.
- Progressive hints and solution reveal after the configured attempt limit.
- Independent solves are recorded separately from revealed solutions.
- Cloud progress and question-attempt storage.

## Creator

Aditya
