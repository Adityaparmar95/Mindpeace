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
- Optional Gmail verification: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`

No Supabase key belongs in a `VITE_` variable. Never commit secret values.

## App features integrated
- My Mindbridge workspace is available from the existing left navigation.
- Username/password sign-up and sign-in work without requiring an email address.
- Profile overview, study-time logging, custom topics, notes CRUD, mock tests, and feedback form are integrated into the existing app.
- Mock test questions are served without answer keys; grading happens on the server and results are stored per account.
- Reze responses expose **Save to My Notes** for signed-in users.
- Existing guest progress is imported automatically the first time an authenticated account loads `/api/progress` on the same browser. After that, progress reads and writes use the account record, enabling sync on other devices.

## API endpoints added
- POST `/api/auth/signup`
- POST `/api/auth/login`
- GET `/api/auth/me`
- POST `/api/auth/logout`
- POST `/api/auth/gmail-start` and `/api/auth/gmail-verify` (optional verified Gmail linking)
- GET/POST `/api/chat` (streaming Reze chat; authenticated conversations are saved and restored across devices)
- GET/POST/PATCH/DELETE `/api/account/notes`
- GET/POST/PATCH/DELETE `/api/account/topics`
- GET/POST `/api/account/study-logs`
- GET `/api/account/mock-questions?topic=Python&count=5|10|15`
- GET/POST `/api/account/mock-tests`
- POST `/api/account/feedback`

Passwords are hashed with Node.js scrypt (memory-hard, salted and timing-safe verified). The browser receives an HS256-signed JWT in a Secure (in production), HttpOnly, SameSite=Lax cookie; its SHA-256 token hash is stored in PostgreSQL so sessions can be revoked server-side. Existing users will need to sign in again once after this session-token upgrade. Auth mutations are same-origin checked and signup/login/logout are rate-limited by an HMAC of the request IP. Account data APIs enforce ownership using the authenticated user ID.

## Optional verified Gmail linking
Gmail linking is optional and does not change username/password sign-in. To enable it:
1. Run `supabase/gmail-linking.sql` once after `account-platform.sql`.\n2. Run `supabase/hackathon-awards.sql` after `account-platform.sql` to enable idempotent, server-authoritative Bug Hunt XP awards.
3. In Vercel Project -> Settings -> Environment Variables, add `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
4. Verify the sender domain in Resend and set `RESEND_FROM_EMAIL` to an address on that verified domain.
5. Redeploy the existing Vercel project.

The Profile tab sends a six-digit, ten-minute verification code and marks Gmail as linked only after the code is checked server-side. This is verified email linking, not Google OAuth access to a Gmail mailbox. If the Resend variables are absent, the username/password account remains usable and the UI reports that email verification is not configured.

## Before production release
- Run the SQL migration in the existing Supabase project after the existing `supabase/schema.sql`.
- Confirm the Vercel production project has the existing Supabase URL, service-role/secret key, and `SESSION_SECRET` variables.
- Deploy the PR branch to a Vercel Preview and test account creation, sign-in, sign-out, notes, server-graded mock tests, feedback, and guest-progress import before merging.
- Existing production remains unchanged until the PR is merged and the deployment is promoted. Automated CI success does not replace a live Supabase/Vercel end-to-end test.
