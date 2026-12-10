# Mindbridge project notes

## Product direction

Mindbridge — Teach, Don't Tell. Preserve the learning flow documented in the supplied project conversations: subject/topic selection, question attempts, progressive hints, clear solution reveal, and honest distinction between independent solves and revealed solutions.

## Visual direction

The approved UI uses the provided light/day and dark/night dashboard concepts. The same layout and interactions are used in both modes. Reze-inspired mascot assets replace the owl/bird. The creator credit is Aditya.

## Cloud deployment architecture

- Frontend: React + Vite static build deployed on Vercel.
- Backend: Vercel Serverless Functions in `api/`.
- Database: Supabase Postgres; no local JSON database is used by the cloud app.
- AI: Gemini called server-side from Vercel Functions.
- Secrets: Supabase server secret/service role key, Gemini API key and session signing key are stored only in Vercel Environment Variables.
- Progress uses a signed, HttpOnly browser session cookie. Cloud progress follows that browser session; account-based cross-device sync would require adding user authentication.

## Required cloud setup

1. Run `supabase/schema.sql` in the Supabase SQL Editor.
2. Push the contents of this folder to the root of `Adityaparmar95/Mindpeace`.
3. Import that repository into Vercel using root directory `./`, Vite framework preset, `npm run build`, and output `dist`.
4. Configure the environment variables documented in `START_HERE.txt`.
5. Verify `/api/health` after deployment.

## Verification

- JavaScript syntax checks passed for the Vercel handlers and server modules.
- Curriculum verified: 6 subjects, 12 topics, 10 questions per topic (120 questions total).
- A full npm install / production Vite build could not be completed in the current environment because dependency installation timed out. Verify the build on Vercel after pushing the source.
