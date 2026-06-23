# SentiGuard

AI-powered scam and phishing detection for email — Gmail, Outlook, and IMAP, with bilingual (English + Bahasa Malaysia) ML scam detection, multi-account management, an admin dashboard, and an automated, safety-gated model retraining pipeline.

See `CHANGELOG.md` for the full version history. This README covers architecture, setup, and deployment.

---

## Architecture

| Layer | Where | Why |
|---|---|---|
| Frontend | React (CRA), deployed on **Vercel** | Static SPA, fast CDN delivery |
| Backend | Flask, deployed on **Render** (or Railway) | Long-running process — needed for background threads (parallel Gmail/IMAP/VirusTotal fetching), which doesn't fit Vercel's short-lived serverless model |
| Database | **Supabase** (Postgres) | Replaces the original local file storage (`data/users/*.dat`) |
| ML model | scikit-learn ensemble, bundled with the backend | TF-IDF + Logistic Regression + Complement Naive Bayes + LinearSVC; see `ml/README.md` |

The backend is intentionally **not** rewritten as Vercel serverless functions — it relies on `ThreadPoolExecutor` for parallel network calls (Gmail API, Microsoft Graph, IMAP, VirusTotal), which needs a persistent process, not short-lived functions. Keep frontend and backend on separate platforms as designed.

---

## Major architectural changes (read before deploying an update)

These are changes big enough that they need explicit setup steps, not just a `git push`. Smaller fixes and features are in `CHANGELOG.md` — this section only covers things that **require action** when upgrading.

### Database migration to Supabase
Original app stored everything in local files (`data/users/*.dat`). Now uses Supabase Postgres exclusively. **Required:** run `supabase/schema.sql` once on a fresh project (see Setup below).

### Multi-account support
One person can link multiple Gmail/Outlook/IMAP accounts and switch between them without logging out. **Required if upgrading an existing deployment:** run `supabase/migration_add_multi_account.sql` (adds the `linked_accounts` table).

### Account blocking (admin moderation)
Admins can temporarily block an account instead of deleting it. Enforced server-side on every request via a Flask `before_request` hook — not just a UI flag. **Required if upgrading:** run `supabase/migration_add_blocking.sql` (adds `is_blocked`/`blocked_at`/`blocked_reason` columns).

### Microsoft/Outlook OAuth support
Microsoft retired plain-password IMAP login for consumer accounts, so Outlook/Hotmail/Live needed a real OAuth flow. **Required if upgrading:** run `supabase/migration_add_microsoft.sql`, and set up an Azure App Registration (see Setup below). Without it, the app still works for Gmail/IMAP/Guest — Outlook just shows a clear "not configured" message.

### Admin dashboard
Site-wide usage stats, user search, blocking/deletion, CSV export, and on-demand model retraining — visible only to emails listed in `ADMIN_EMAILS`. **No schema change**, but requires setting that env var (and optionally `GITHUB_REPO`/`GITHUB_TOKEN` for the retrain-trigger feature). Access is enforced server-side on every `/admin/*` request, not just hidden client-side.

### Encryption upgrade (XOR → AES-128-CBC)
Stored OAuth tokens and IMAP passwords were originally "encrypted" with XOR (trivially reversible), now use real AES-128-CBC with a fresh random IV per value. **No migration needed**, but tokens encrypted under the old scheme can't be decrypted under the new one — anyone logged in at the time of this upgrade just needs to log in again, which re-encrypts automatically.

### ML model bias fix + Malay-language support + automated retraining
The original model was trained almost entirely on 2001 Enron corporate email as the "legitimate" class (a real, diagnosed bias — see `ml/README.md` for the full writeup and before/after test results), and had zero Bahasa Malaysia training data. Both are fixed. A GitHub Actions workflow (`.github/workflows/retrain-model.yml`) now retrains weekly and **only deploys a new model if it passes a hard bias/accuracy safety gate** — a bad retrain never reaches production. **No action needed** unless you want the admin dashboard's manual retrain trigger, which needs `GITHUB_REPO`/`GITHUB_TOKEN`.

### CSRF protection
Added a double-submit-cookie CSRF scheme (session-bound token, mirrored in a JS-readable cookie, echoed back as a header on state-changing requests). **No migration needed**, but if you're running a custom frontend against this API (not the provided React app), it now needs to send the `X-CSRF-Token` header on POST/PUT/DELETE requests, matching the `csrf_token` cookie value.

---

## Setup

### 1. Supabase

1. Create a project at supabase.com.
2. SQL Editor → New Query → paste `supabase/schema.sql` → Run. This creates everything needed for a fresh install (users, scan_history, linked_accounts, blocking columns — all included already).
3. Project Settings → API → copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role** key (not the anon/publishable key) → `SUPABASE_SERVICE_ROLE_KEY`

The service role key bypasses Row Level Security and must only ever live in backend environment variables — never in the frontend.

*(If you're upgrading an existing project instead of starting fresh, run the individual `migration_add_*.sql` files listed above instead of `schema.sql`.)*

### 2. Microsoft OAuth (optional — needed for Outlook/Hotmail/Live)

1. portal.azure.com → **Azure Active Directory** (Microsoft Entra ID) → **App registrations** → **New registration**
2. Choose **Accounts in any organizational directory and personal Microsoft accounts**
3. Add a Web redirect URI: `https://your-backend.onrender.com/oauth/microsoft/callback`
4. **Certificates & secrets** → New client secret → copy the value immediately (hidden after you leave the page)
5. Copy the **Application (client) ID** from the Overview page
6. Set env vars: `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT=common`
7. Under **API permissions**, ensure `Mail.Read`, `User.Read`, `offline_access` (Microsoft Graph, Delegated) are present

### 3. Deploy the backend (Render)

1. Push this repo to GitHub.
2. render.com → New → Web Service → connect the repo, root directory `backend/`
3. Build command: `pip install -r requirements.txt`
4. Start command: `gunicorn --bind 0.0.0.0:$PORT app:app`
5. Add environment variables — see the full list below
6. Deploy. Note the generated URL.

### 4. Deploy the frontend (Vercel)

1. vercel.com → New Project → import the same repo → root directory `frontend/`
2. Framework preset: Create React App (auto-detected)
3. Environment variable: `REACT_APP_API_URL` = your Render backend URL (no trailing slash)
4. Deploy.

### 5. Wire them together

1. Back in Render, set `FRONTEND_URL` to your real Vercel URL, redeploy
2. Google Cloud Console → Credentials → your OAuth client → Authorized redirect URIs → add `https://your-backend.onrender.com/oauth/callback`
3. If using Microsoft login, confirm the Azure redirect URI matches exactly

### Environment variables (backend)

| Variable | Required? | Purpose |
|---|---|---|
| `SECRET_KEY` | Yes | Flask session signing + encryption key derivation |
| `FLASK_ENV` | Yes | Set to `production` |
| `FRONTEND_URL` | Yes | Your Vercel URL, for CORS + OAuth redirects |
| `EXTRA_CORS_ORIGINS` | No | Comma-separated extra allowed origins (e.g. preview deployments) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Yes | Gmail OAuth |
| `VIRUSTOTAL_API_KEY` | Yes | URL threat scanning |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Yes | Database |
| `MS_CLIENT_ID` / `MS_CLIENT_SECRET` / `MS_TENANT` | No | Microsoft/Outlook OAuth — app works without it, Outlook just won't be available |
| `ADMIN_EMAILS` | No | Comma-separated emails granted admin dashboard access |
| `GITHUB_REPO` / `GITHUB_TOKEN` | No | Lets the admin dashboard trigger model retraining on demand |

### Environment variables (frontend)

| Variable | Required? | Purpose |
|---|---|---|
| `REACT_APP_API_URL` | Yes | Your backend's URL |

---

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

---

## Testing end to end after a deploy

- Visit your Vercel URL → "Sign in with Google" should redirect to Google, then land back on `/dashboard`
- Try IMAP login with a non-Gmail account
- Run a scan → check Supabase Table Editor → `scan_history` for the new row
- Check the `users` table — credentials should appear as long encrypted strings, never plaintext
- If you set `ADMIN_EMAILS`, confirm the Admin tab appears for that account and disappears for others

---

## Known limitations / things to watch

- **Cross-site cookies**: Render and Vercel are different domains, so login relies on third-party cookies (`SameSite=None; Secure`). Most browsers allow this for direct user-initiated flows, but browser policy here continues to tighten. If login issues appear, the longer-term fix is a token-based session model instead of cookies.
- **Render free tier sleeps** after ~15 minutes idle — first request after that takes 30-60 seconds.
- **`.pkl` model size** is ~20MB, bundled with the backend deploy — fine for Render, just not nothing.
- **VirusTotal cache is in-memory** and resets on every backend restart/sleep — not yet persisted to the database.
- See `ml/README.md` for ML-specific limitations (the "click here" false-positive tendency, synthetic vs. real Malay scam data, etc.)
