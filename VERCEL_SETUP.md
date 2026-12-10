# Vercel setup for Mindbridge

## Configure Project screen

- Project name: `mindbridge-ai-tutor` (lowercase; change it if Vercel says it is already taken)
- Root Directory: `./` (the package is intended to be placed at the repository root)
- Framework Preset: `Vite`
- Install Command: `npm install`
- Build Command: `npm run build`
- Output Directory: `dist`
- Node.js: `22.x`

Do not deploy the old GitHub `main` branch before the cloud-ready project files have been pushed to the repository. Otherwise Vercel may publish the previous app without these serverless API routes.

## Environment variables

In Project Settings -> Environment Variables, add these to Production, Preview and Development:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase server-side Secret API key |
| `GEMINI_API_KEY` | Gemini API key |
| `GEMINI_MODEL` | `gemini-3.8-flash` |
| `SESSION_SECRET` | Random secret from `openssl rand -hex 32` |
| `REVEAL_AFTER_ATTEMPTS` | `3` |

If the Supabase project only provides the legacy server-side `service_role` key, use `SUPABASE_SERVICE_ROLE_KEY` instead of `SUPABASE_SECRET_KEY`.

Never add either database secret or the Gemini key to a variable starting with `VITE_`.

## Verify after deployment

Open `https://<your-deployment-domain>/api/health`.

Expected when Supabase is set up correctly:

```json
{
  "ok": true,
  "service": "mindbridge-cloud-api",
  "cloudDatabaseConfigured": true,
  "aiConfigured": true,
  "model": "gemini-3.8-flash",
  "revealAfter": 3
}
```

`aiConfigured` is false when the Gemini key has not been added. Cloud progress and demo-mode deterministic checking still require the Supabase settings and SQL schema.
