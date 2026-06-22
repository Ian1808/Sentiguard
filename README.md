# SentiGuard — Vercel + Supabase migration

This is your SentiGuard app restructured for:
- **Frontend** → Vercel (static React build)
- **Backend** → Railway or Render (Flask, unchanged in shape — still long-running, still uses threads for IMAP/Gmail/VirusTotal)
- **Database** → Supabase Postgres (replaces the old `data/users/*.dat` files)

The Flask app itself is **not** rewritten as Vercel serverless functions. It still uses background threads (`ThreadPoolExecutor`) for parallel Gmail/IMAP/VirusTotal fetching, which doesn't fit Vercel's short-lived function model well. Railway/Render run it exactly like before, just talking to Supabase instead of local disk.

## What changed vs your original code

| Before | Now |
|---|---|
| `data/users/<hash>.dat` files | `users` + `scan_history` tables in Supabase |
| `session["credentials"]` holds raw Google tokens | Tokens stored encrypted in Supabase `users` table, looked up by `user_id` in session |
| IMAP password stored in session only | Stored encrypted in Supabase, looked up by `user_id` |
| Flask serves the React build (`serve_react`) | Removed — Vercel serves the frontend independently |
| Frontend calls same-origin API | Frontend calls `REACT_APP_API_URL` (your Railway/Render URL), with `axios.defaults.withCredentials = true` for cross-origin cookies |

`ml_predictor.py` and the `.pkl` models are untouched — same ML logic, same files, just travel with the backend deploy.

## 1. Set up Supabase

1. Create a project at supabase.com.
2. Open SQL Editor → New Query → paste the contents of `supabase/schema.sql` → Run.
3. Go to Project Settings → API and copy:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` key (NOT the anon key) → `SUPABASE_SERVICE_ROLE_KEY`

The service role key bypasses Row Level Security and must only ever live in your backend's environment variables — never in the frontend.

## 1.5 (Optional but recommended) Set up Microsoft OAuth for Outlook/Hotmail/Live

Microsoft retired plain password IMAP login for consumer Outlook accounts. To support Outlook/Hotmail/Live users, you need a Microsoft OAuth app:

1. Go to portal.azure.com → **Azure Active Directory** (or "Microsoft Entra ID") → **App registrations** → **New registration**
2. Name it (e.g. "SentiGuard"), choose **Accounts in any organizational directory and personal Microsoft accounts**
3. Under **Redirect URI**, add a Web platform redirect:
   ```
   https://your-backend.onrender.com/oauth/microsoft/callback
   ```
4. After creation, go to **Certificates & secrets** → **New client secret** → copy the value immediately (it's hidden after you leave the page)
5. Copy the **Application (client) ID** from the Overview page
6. Add to your backend env vars:
   - `MS_CLIENT_ID` = the Application (client) ID
   - `MS_CLIENT_SECRET` = the client secret value
   - `MS_TENANT` = `common` (allows both personal and work/school accounts)
7. Under **API permissions**, make sure `Mail.Read`, `User.Read`, and `offline_access` (Microsoft Graph, Delegated) are present — they're usually added by default for `offline_access`/`User.Read`; add `Mail.Read` manually if missing

If you're updating an **already-deployed** Supabase database, also run `supabase/migration_add_microsoft.sql` in the SQL Editor (adds the new token columns without touching existing data).

Without these env vars set, the app still works fine for Gmail/IMAP/Guest — Outlook just shows a clear "not configured" message instead of crashing.

## 2. Deploy the backend (Railway example)

1. Push this repo to GitHub.
2. railway.app → New Project → Deploy from GitHub → select the repo, set the root directory to `backend/`.
3. Railway auto-detects Python. Set the start command:
   ```
   gunicorn --bind 0.0.0.0:$PORT app:app
   ```
4. Add environment variables (copy from `backend/.env.example`):
   - `SECRET_KEY` (generate one: `python -c "import secrets; print(secrets.token_hex(32))"`)
   - `FLASK_ENV=production`
   - `FRONTEND_URL` (you'll fill this in after step 3, once you have the Vercel URL)
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `VIRUSTOTAL_API_KEY`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
5. Deploy. Note the generated URL, e.g. `https://sentiguard-backend.up.railway.app`.

(Render works the same way — "Web Service" instead of a Railway project, same start command and env vars.)

## 3. Deploy the frontend (Vercel)

1. vercel.com → New Project → import the same GitHub repo → set root directory to `frontend/`.
2. Framework preset: Create React App (auto-detected).
3. Add environment variable:
   - `REACT_APP_API_URL` = your Railway/Render backend URL from step 2 (no trailing slash)
4. Deploy. Note the generated URL, e.g. `https://sentiguard.vercel.app`.

## 4. Wire the two together

1. Back in Railway/Render, set `FRONTEND_URL` to your Vercel URL and redeploy (or just restart — Flask reads it at startup for CORS).
2. If you'll use Vercel preview deployments too, add their pattern to `EXTRA_CORS_ORIGINS` (comma-separated, no trailing slash), e.g.:
   ```
   EXTRA_CORS_ORIGINS=https://sentiguard-git-feature-branch.vercel.app
   ```
3. In Google Cloud Console → Credentials → your OAuth client → Authorized redirect URIs, add:
   ```
   https://your-backend.up.railway.app/oauth/callback
   ```
   (Remove the old localhost one once you're done testing, or keep both.)
4. If using Microsoft login, double check the Azure App registration's redirect URI matches your actual deployed backend URL exactly (`/oauth/microsoft/callback`).

## 5. Test end to end

- Visit your Vercel URL → "Sign in with Google" should redirect to Google, then back to `/dashboard` on your Vercel domain, with the session cookie set for the Railway domain.
- Try IMAP login with a non-Gmail account.
- Run a scan, then check Supabase → Table Editor → `scan_history` to confirm rows are landing there.
- Check `users` table — Google/IMAP credentials should appear as long encrypted strings, not plaintext.

## Local development

Backend:
```bash
cd backend
cp .env.example .env   # fill in real values
pip install -r requirements.txt
python app.py
```

Frontend:
```bash
cd frontend
cp .env.example .env.local   # REACT_APP_API_URL=http://localhost:5000
npm install
npm start
```

## Notes / things to double check before going live

- **Cookie domain**: Railway/Render and Vercel are different domains, so this relies on third-party cookies (`SameSite=None; Secure`) working in the browser. Most browsers still allow this for a direct user-initiated flow, but Safari/Firefox are tightening third-party cookie rules over time. If you hit login issues, the longer-term fix is switching to a JWT-in-localStorage or Supabase Auth session model instead of Flask cookies — happy to do that next if it becomes a problem.
## Admin dashboard

Set `ADMIN_EMAILS` (comma-separated, case-insensitive) in your Render backend env vars to grant access to site-wide usage stats: total users, total scans, risk distribution across everyone, login-method breakdown, current model accuracy, and recent signups.

- Leave it empty/unset and the admin dashboard simply doesn't exist for anyone — no tab appears, and `/admin/*` routes return 403 regardless.
- Access is checked server-side on every admin request (matching the logged-in session's email against the list), not just hidden client-side — so this is a real access control, not just a UI toggle.
- No schema change needed; it aggregates your existing `users` and `scan_history` tables directly.

## v2.1: Multi-account support

This version adds the ability to link multiple Gmail/Outlook/IMAP accounts under one person and switch between them from Settings, without logging out.

**If you're upgrading an already-deployed database**, run `supabase/migration_add_multi_account.sql` in the SQL Editor — adds the `linked_accounts` table without touching existing data. No new env vars or other deploy steps needed; this is otherwise a normal frontend+backend push.

## Security notes

- **Encryption:** Google/Microsoft/IMAP credentials are encrypted at rest using AES-128-CBC (see `backend/supabase_store.py`) before being stored in Supabase. Each value gets a fresh random IV. If you're upgrading from an earlier version of this codebase that used the old XOR scheme, existing stored tokens won't decrypt under the new scheme — affected users just need to log in again, which re-encrypts automatically. No data migration needed.
- **`.pkl` model size**: your `ml/models` folder is ~20MB. That's fine for Railway/Render (no hard limit), just flagging it's not nothing.
- **Old `data/` folder**: no longer used. Once you've confirmed Supabase has your data, you can delete it from this deploy (kept out of this restructured copy already).
