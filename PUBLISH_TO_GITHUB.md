# Publish Mindbridge to Adityaparmar95/Mindpeace

This project is designed for Vercel + Supabase cloud hosting. Do not deploy the previous Express/JSON-file version.

## Repository layout

Copy the contents of `mindbridge-project/` to the root of the GitHub repository so that `package.json`, `index.html`, `src/`, `api/`, `server/`, `supabase/`, and `vercel.json` are all at the root.

## Recommended Git workflow

```bash
git clone https://github.com/Adityaparmar95/Mindpeace.git
cd Mindpeace
git switch -c mindbridge-cloud-rebuild
# Copy the project contents into this folder, preserving the .git directory.
git add .
git commit -m "Build Mindbridge cloud AI tutor with day and night themes"
git push -u origin mindbridge-cloud-rebuild
```

Review the branch before merging it to `main`. Do not overwrite other work without reviewing the diff.

## Vercel

Import `Adityaparmar95/Mindpeace`. Set Root Directory to `./`, Framework Preset to `Vite`, Build Command to `npm run build`, and Output Directory to `dist`.

Add cloud environment variables in Vercel (Production, Preview, Development):

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY` for legacy projects)
- `GEMINI_API_KEY`
- `GEMINI_MODEL` = `gemini-3.8-flash`
- `SESSION_SECRET` (generate with `openssl rand -hex 32`)
- `REVEAL_AFTER_ATTEMPTS` = `3`

Run `supabase/schema.sql` in Supabase SQL Editor before deployment.

After deploying, visit `/api/health`. Expected fields include `ok: true`, `cloudDatabaseConfigured: true`, and `aiConfigured: true` when the Gemini key is configured.
