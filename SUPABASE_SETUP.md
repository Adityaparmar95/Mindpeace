# Supabase cloud database setup

1. Create a Supabase project at https://supabase.com/dashboard.
2. Open SQL Editor -> New query.
3. Paste the complete contents of `supabase/schema.sql` and click Run.
4. Open Project Settings -> API / API Keys.
5. Copy the Project URL and the server-side Secret API key. The legacy `service_role` key is also supported.
6. Add those values in Vercel Project Settings -> Environment Variables as `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`).

The app uses an anonymous signed browser session, not a user account. Each browser gets a signed HttpOnly cookie. Progress and attempt counts for that session are stored in Supabase Postgres, so they are not tied to Vercel's temporary filesystem. Progress is cloud-persistent for that browser; cross-device sync would require adding sign-in/authentication.

Do not expose the Secret API key or service_role key in frontend code, public GitHub files, screenshots, or any `VITE_` variable.
