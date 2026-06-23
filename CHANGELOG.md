# Changelog

All notable changes to SentiGuard, newest first.

---

## v2.2

- **Fixed a false claim on the login screen** — it said "No emails stored on our server," which wasn't true (scan results, including subject/sender/body excerpts, are stored in `scan_history`). Replaced with an accurate description.
- **CSRF protection** — double-submit-cookie scheme; state-changing requests now require a matching `X-CSRF-Token` header, verified server-side against the session.
- **Dark/light theme toggle** — new Appearance section in Settings; persists per-account, resets to dark on logout.

## v2.1

- **Multi-account management** — link multiple Gmail/Outlook/IMAP accounts under one identity and switch between them from Settings without logging out. New `linked_accounts` table.
- **Admin dashboard** — site-wide stats (users, scans, risk distribution, login methods), recent signups, model accuracy/training date, backend uptime, VirusTotal cache usage. Access gated by `ADMIN_EMAILS`, enforced server-side.
- **Admin dashboard, round 2:**
  - Privacy fix: replaced a "Most Flagged Senders" view (which leaked which external addresses were emailing specific users) with "Most Targeted Accounts" — account-level only, never exposes sender addresses.
  - Account blocking — temporary suspension instead of deletion, enforced via a global `before_request` check, with a dedicated "Account Blocked" screen shown to the affected user (including mid-session, via a global axios interceptor).
  - Selectable activity time range (7/14/30/90/180/365 days) for trend charts.
  - CSV export of all users with per-user scan/risk breakdown.
  - On-demand model retraining trigger via the GitHub Actions API, with last-run status display.
- **Login page revamp** — added a direct Microsoft/Outlook sign-in path (previously only discoverable by typing an Outlook address into the IMAP form), new logo, updated stale accuracy stat, hover polish.
- **Export modal rebuilt** — replaced a confusing two-layer selection model (risk filter + separate exclusion list) with a single selection set; risk-tier buttons are now bulk-select shortcuts on that same set. Fixed a key-collision bug where two scans sharing a timestamp could interfere with each other's selection state.
- **PDF export chart selection** — Risk Distribution (pie), Risk Level Breakdown (bar), Category Breakdown (bar), all rendered as plain SVG in the generated report. PDF-only (CSV stays tabular).
- **Bug fixes:**
  - Account-removal confirmation now uses a proper modal instead of `window.confirm`.
  - IMAP account linking moved from an inline expanding form to a real modal.
  - Mobile: bottom navigation randomly disappearing — root cause was `height: 100vh` not accounting for mobile browsers dynamically resizing their address bar; switched to `100dvh` with a fallback.
  - Mobile: search bar placeholder text overflow — shortened text and fixed a missing `min-width: 0` flexbox issue.
  - Mobile: back button redesigned to fully replace the hamburger menu (rather than sitting awkwardly next to it) when viewing an analyzed email.
  - Mobile: sign-out made directly accessible from the header instead of requiring the sidebar drawer.
  - Bulk scan "Stop" button now actually aborts the in-flight request immediately via `AbortController`, instead of waiting for the current scan to finish first.

## v2.0

- **Branding cleanup** — removed all FYP/student/course references from the About page and PDF exports; redesigned the logo (shield + checkmark) consistently across the app; renamed the browser tab to "SentiGuard"; About page rewritten to read as a real product page rather than an academic writeup.
- **Dashboard now opens to the stats view first**, not the inbox.
- **Settings page added** — poll interval, new-email notification toggle, default inbox page size, clear cached inbox, clear scan history (moved here from the sidebar).
- **Found and fixed a real IMAP bug**: the inbox's initial-load effect had empty `[]` dependencies, but `mode` could still be `null` on the very first render after an IMAP login (set asynchronously, slightly after `user`) — causing the wrong code path to run once and never retry. Fixed by depending on `[mode]` properly.
- **Scan history pagination** — Show 20/50/100/All selector, previously hardcoded to 30 in several places at once.
- **Risk distribution charts enhanced** — quick-read High/Medium/Low summary row, donut center total count, entrance animation.
- **Select/Scan buttons moved** to a dedicated, larger toolbar row instead of being cramped into the page header.
- **Inbox UI overhaul**: risk-based sorting (riskiest/unscanned first), inline quick actions (mark safe/report phishing without opening the full panel), clear "Not scanned" labeling, plain-language risk explanations, live "last checked" sync indicator, a signature radar-sweep scanning animation replacing the generic spinner.
- **Consolidated two redundant search bars** into one (instant local filter + Enter-to-search-server).
- **Selectable bulk scan** — a "Select" mode lets you choose specific emails to scan instead of always scanning everything visible.
- **Bug fix**: a missing icon import (`Square`/`CheckSquare`) caused a full blank-page crash on click — `npm run build` doesn't catch undefined-JSX-component errors, only real syntax errors; added a proper import-completeness check to the workflow going forward.
- **Major inbox performance fix**: the email-ID listing endpoints were paginating through a user's *entire* inbox history — one sequential network round-trip per page — before returning anything. Capped to the most recent ~2,000 messages by default, with an explicit "Load full inbox" option.
- **Inbox caching**: instant reopen via localStorage cache + silent background refresh, instead of a full reload every time.
- **New-email auto-refresh**: background polling merges newly-arrived emails into the list automatically, with a toast notification and brief highlight.

## v1.x — Core platform build

- **Migrated from local file storage to Supabase** (`data/users/*.dat` → `users` + `scan_history` tables), and from a single-process Flask+React app to a split deployment (Vercel frontend, Render backend).
- **Added Microsoft/Outlook OAuth login** — IMAP password login stopped working for consumer Outlook/Hotmail/Live accounts after Microsoft retired basic auth; built a full OAuth flow via Microsoft Graph API instead.
- **Diagnosed and fixed a significant ML model bias**: the original "legitimate" training class was drawn almost entirely from 2001 Enron corporate email, while "phishing" was mostly generic commercial spam rather than actual credential-theft attempts. Retrained on real phishing/fraud corpora (Nazario, Nigerian Fraud) plus newly-generated synthetic modern email data. Full before/after results in `ml/README.md`.
- **Added Bahasa Malaysia training data** — the model previously had zero Malay-language coverage.
- **Built an automated weekly retraining pipeline** (GitHub Actions) with a hard safety gate — a retrain that fails bias/accuracy checks never reaches production, and the gate was verified by intentionally feeding it a broken model to confirm it actually blocks bad deploys.
- **Found and fixed a serious preprocessing mismatch**: the live inference code's text preprocessing didn't match what the model was actually trained on (different placeholder tokens, missing Malay stopword handling) — meaning every analysis in production was silently weaker than what was validated during training.
- **Upgraded credential encryption** from XOR (trivially reversible) to real AES-128-CBC with per-value random IVs.
- **Fixed HTML email rendering** — emails with `<style>`/`<script>` blocks were showing raw CSS/JS as if it were message content, since naive tag-stripping removes the tags but not what's between them.
- **Added dynamic, context-aware "What To Do" advice** — built from the actual detected red flags, VirusTotal results, and category for that specific email, instead of three fixed lists per risk tier.
- **Added inline red-flag highlighting** directly inside the displayed email body.
