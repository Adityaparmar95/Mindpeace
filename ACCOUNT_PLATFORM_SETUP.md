# Mindbridge account platform setup

This migration adds username/password accounts and user-owned learning records to the existing Mindbridge app. It does not create a second app or replace the existing anonymous guest session tables.

## Database
1. Open the existing Supabase project used by Mindpeace.
2. Open SQL Editor -> New query.
3. Paste and run the complete file `supabase/account-platform.sql` AFTER the existing `supabase/schema.sql`.
4. Do not delete or rename the existing `mindbridge_sessions` or `mindbridge_rate_limits` tables.

## Vercel
The current server-side variables are reused:
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (preferred) or `SUPABASE_SERVICE_ROLE_KEY`
- `SESSION_SECRET`

No Supabase key belongs in a `VITE_` variable. Never commit secret values.

## API endpoints added
- POST `/api/auth/signup`
- POST `/api/auth/login`
- GET `/api/auth/me`
- POST `/api/auth/logout`
- GET/POST/PATCH/DELETE `/api/account/notes`
- GET/POST/PATCH/DELETE `/api/account/topics`
- GET/POST `/api/account/study-logs`
- GET/POST `/api/account/mock-tests`
- POST `/api/account/feedback`

Passwords are hashed with Node.js scrypt; only a random opaque session token hash is stored in PostgreSQL. The browser receives only a Secure (in production), HttpOnly, SameSite=Lax cookie. Account data APIs enforce ownership using the authenticated user ID.

## Important release note
The account APIs and schema are the server/data foundation. The existing UI still needs the account screens and feature pages wired into the existing Mindbridge navigation, and guest progress import must be added before calling cross-device account sync complete. Gmail verification also requires an email delivery provider; do not mark an address verified just because it was typed into the profile.
