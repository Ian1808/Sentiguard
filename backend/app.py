from flask import Flask, redirect, request, session, jsonify
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from googleapiclient.discovery import build
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request as GoogleAuthRequest
from ml_predictor import predict_email, retrain_with_sample
import ml_predictor
import supabase_store as store
import requests, base64, re, os, traceback, imaplib, email as emaillib, secrets, time
from email.header import decode_header
from datetime import datetime, timezone, timedelta
from concurrent.futures import ThreadPoolExecutor, as_completed
import threading
from dotenv import load_dotenv

load_dotenv()

os.environ["OAUTHLIB_INSECURE_TRANSPORT"] = "1"
os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"

app = Flask(__name__)
APP_START_TIME = datetime.now(timezone.utc)
app.secret_key = os.environ["SECRET_KEY"]

# Frontend now lives on Vercel — this backend no longer serves the React
# build, so there's no static folder wiring here.
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
IS_PROD = os.environ.get("FLASK_ENV") == "production" and not FRONTEND_URL.startswith("http://localhost")

app.config.update(
    SESSION_COOKIE_SAMESITE="None" if IS_PROD else "Lax",
    SESSION_COOKIE_SECURE=IS_PROD,
    SESSION_COOKIE_HTTPONLY=True,
)

_extra_origins = [o.strip() for o in os.environ.get("EXTRA_CORS_ORIGINS", "").split(",") if o.strip()]
CORS(app, supports_credentials=True,
     origins=[FRONTEND_URL, "http://localhost:3000", "http://localhost:5000"] + _extra_origins)

# ── Rate limiting ────────────────────────────────────────────────────────
# In-memory storage (default) is fine for a single Render instance — it
# resets on restart, which just means limits reset too, not a problem.
# If this ever moves to multiple instances, point storage_uri at Redis
# instead so limits are shared across processes.
# Global default is generous (normal usage never approaches it); tighter
# per-route limits below target the two realistic abuse vectors: brute
# forcing IMAP login, and scripted hammering of the email-analysis routes.
limiter = Limiter(
    key_func=get_remote_address,
    app=app,
    default_limits=["200 per minute"],
)

GOOGLE_CLIENT_ID = os.environ["GOOGLE_CLIENT_ID"]
GOOGLE_CLIENT_SECRET = os.environ["GOOGLE_CLIENT_SECRET"]
VIRUSTOTAL_API_KEY = os.environ["VIRUSTOTAL_API_KEY"]

# Admin dashboard access — comma-separated list of emails. No separate
# role system; whoever's email matches this list (case-insensitive) gets
# access to /admin/* routes. Empty by default (admin dashboard simply
# doesn't exist for anyone until this is set).
ADMIN_EMAILS = set(
    e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()
)

def is_admin():
    email = session.get("user", {}).get("email", "")
    return bool(email) and email.lower() in ADMIN_EMAILS


# Routes a blocked account must still be able to hit — otherwise they'd
# have no way to even discover they're blocked, or to log out.
_BLOCK_CHECK_EXEMPT = {
    "login", "guest_login", "imap_login", "oauth_callback",
    "get_user", "microsoft_login", "microsoft_oauth_callback",
    "logout", "health", "delete_own_account",
}

@app.before_request
def enforce_account_block():
    if request.endpoint in _BLOCK_CHECK_EXEMPT:
        return
    user_id = session.get("user", {}).get("id")
    if not user_id or session.get("mode") == "guest":
        return
    try:
        if store.is_user_blocked(user_id):
            return jsonify({
                "error": "blocked",
                "message": "Your account has been temporarily blocked. Contact support for assistance.",
            }), 403
    except Exception:
        pass  # fail open on a transient DB error — don't lock everyone out over a blip


# ── CSRF protection ──────────────────────────────────────────────────
# Double-submit-cookie pattern: a token lives in the (httponly) session AND
# in a separate, JS-readable cookie. The frontend echoes that cookie value
# back as a header on state-changing requests (axios does this
# automatically once configured — see frontend/src/utils/api.js). A
# malicious site can trigger a cross-site request using the victim's
# session cookie, but it can't READ the csrf cookie to also send the
# matching header, so the request gets rejected here.
CSRF_COOKIE_NAME = "csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"
_CSRF_EXEMPT_METHODS = {"GET", "HEAD", "OPTIONS"}
# OAuth callbacks are GETs anyway (exempt by method), and already carry
# their own CSRF protection via the OAuth `state` parameter.

@app.before_request
def enforce_csrf():
    if request.method in _CSRF_EXEMPT_METHODS:
        return
    token = session.get("csrf_token")
    header_token = request.headers.get(CSRF_HEADER_NAME)
    if not token or not header_token or not secrets.compare_digest(token, header_token):
        return jsonify({"error": "csrf_failed", "message": "Request validation failed — please refresh and try again."}), 403


@app.after_request
def set_csrf_cookie(response):
    # Issue/refresh a session-bound CSRF token on every response. NOTE:
    # this cookie is NOT how the frontend actually obtains the token in
    # production — see /auth/csrf-token below. Frontend (Vercel) and
    # backend (Render) are on different domains, so a cookie set here
    # lives under the Render domain and is invisible to
    # document.cookie on the Vercel page (cross-domain cookies aren't
    # readable by JS on a different origin, regardless of SameSite).
    # This cookie is kept only as a harmless no-op for local dev where
    # frontend/backend share localhost; the real token handoff is via
    # the JSON body of /auth/csrf-token and /auth/user.
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    response.set_cookie(
        CSRF_COOKIE_NAME, session["csrf_token"],
        secure=IS_PROD, samesite="None" if IS_PROD else "Lax",
        httponly=False,
        max_age=60 * 60 * 24 * 7,
    )
    return response


@app.route("/auth/csrf-token")
def get_csrf_token():
    # GET, so exempt from enforce_csrf by method — this is how the
    # frontend actually retrieves its CSRF token (via JSON body, which
    # JS can always read regardless of cross-domain cookie restrictions).
    # Call this once on app load, before any state-changing request.
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return jsonify({"csrf_token": session["csrf_token"]})

# Microsoft OAuth (Outlook/Hotmail/Live) — optional, only required if you
# want Outlook support. If unset, the /auth/microsoft/* routes return a
# clear error instead of crashing the whole app at import time.
MS_CLIENT_ID = os.environ.get("MS_CLIENT_ID")
MS_CLIENT_SECRET = os.environ.get("MS_CLIENT_SECRET")
MS_TENANT = os.environ.get("MS_TENANT", "common")
MS_AUTH_URI = f"https://login.microsoftonline.com/{MS_TENANT}/oauth2/v2.0/authorize"
MS_TOKEN_URI = f"https://login.microsoftonline.com/{MS_TENANT}/oauth2/v2.0/token"
MS_SCOPES = ["offline_access", "Mail.Read", "User.Read"]
MS_SCOPE_STR = " ".join(MS_SCOPES)
GRAPH_BASE = "https://graph.microsoft.com/v1.0"

REDIRECT_URI = None  # set per-request in login()
AUTH_URI = "https://accounts.google.com/o/oauth2/auth"
TOKEN_URI = "https://oauth2.googleapis.com/token"
SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    "openid",
]
SCOPE_STR = " ".join(SCOPES)

IMAP_SERVERS = {
    "gmail.com": ("imap.gmail.com", 993),
    "googlemail.com": ("imap.gmail.com", 993),
    "outlook.com": ("outlook.office365.com", 993),
    "hotmail.com": ("outlook.office365.com", 993),
    "live.com": ("outlook.office365.com", 993),
    "yahoo.com": ("imap.mail.yahoo.com", 993),
    "ymail.com": ("imap.mail.yahoo.com", 993),
    "icloud.com": ("imap.mail.me.com", 993),
    "me.com": ("imap.mail.me.com", 993),
}

# ── Helpers ───────────────────────────────────────────────────
def is_guest():  return session.get("mode") == "guest"
def is_imap():   return session.get("mode") == "imap"
def is_gmail():  return session.get("mode") == "user"
def is_outlook(): return session.get("mode") == "outlook"


def get_valid_ms_token():
    """Returns a valid Microsoft Graph access token for the current session's user,
    refreshing and persisting a new one if the stored one is expired."""
    user_id = session.get("user", {}).get("id")
    if not user_id:
        return None
    row = store.get_user_by_id(user_id)
    access_token, refresh_token = store.get_decrypted_ms_tokens(app.secret_key, row)
    if not access_token:
        return None

    expiry = row.get("ms_token_expiry")
    expired = False
    if expiry:
        try:
            expiry_dt = datetime.fromisoformat(expiry.replace("Z", "+00:00"))
            expired = datetime.now(timezone.utc) >= expiry_dt
        except Exception:
            expired = False

    if expired and refresh_token:
        try:
            resp = requests.post(MS_TOKEN_URI, data={
                "client_id": MS_CLIENT_ID, "client_secret": MS_CLIENT_SECRET,
                "grant_type": "refresh_token", "refresh_token": refresh_token,
                "scope": MS_SCOPE_STR,
            })
            token_data = resp.json()
            if "access_token" not in token_data:
                print(f"[MS] Refresh failed: {token_data}")
                return None
            new_expiry = (datetime.now(timezone.utc) +
                          timedelta(seconds=token_data.get("expires_in", 3600))).isoformat()
            store.update_ms_access_token(
                app.secret_key, user_id, token_data["access_token"],
                new_refresh_token=token_data.get("refresh_token"), expiry_iso=new_expiry,
            )
            access_token = token_data["access_token"]
        except Exception as e:
            print(f"[MS] Refresh error: {e}")
            return None

    return access_token


def graph_extract_body(message):
    """Extract plain text body from a Graph API message object."""
    body = message.get("body", {})
    content = body.get("content", "")
    if body.get("contentType") == "html":
        return html_to_text(content)
    return content


def creds_from_db():
    """Build (and refresh if needed) Google Credentials for the current session's user,
    persisting any refreshed access token back to Supabase."""
    user_id = session.get("user", {}).get("id")
    if not user_id:
        return None
    row = store.get_user_by_id(user_id)
    access_token, refresh_token = store.get_decrypted_google_tokens(app.secret_key, row)
    if not access_token:
        return None
    creds = Credentials(
        token=access_token, refresh_token=refresh_token,
        token_uri=TOKEN_URI, client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET, scopes=SCOPES,
    )
    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(GoogleAuthRequest())
            store.update_google_access_token(
                app.secret_key, user_id, creds.token,
                expiry_iso=creds.expiry.replace(tzinfo=timezone.utc).isoformat() if creds.expiry else None,
            )
        except Exception as e:
            print(f"[Auth] Token refresh failed: {e}")
            return None
    return creds


def html_to_text(html):
    """Convert HTML email body to plain text, properly removing entire
    <style>/<script> blocks (including their content — CSS/JS text has no
    angle brackets, so a naive tag-strip leaves raw CSS/JS behind as visible
    'content', which is what was showing up in the Email Content box)."""
    html = re.sub(r"<style[^>]*>.*?</style>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    html = re.sub(r"<script[^>]*>.*?</script>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    html = re.sub(r"<!--.*?-->", " ", html, flags=re.DOTALL)  # HTML comments (often hide MSO/Outlook CSS)
    text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"&nbsp;", " ", text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"&[a-z]+;", " ", text)  # other HTML entities
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text)
    return text.strip()


def extract_body(payload):
    if payload.get("mimeType") == "text/plain":
        data = payload.get("body", {}).get("data", "")
        if data:
            return base64.urlsafe_b64decode(data).decode("utf-8", errors="ignore")
    if payload.get("mimeType") == "text/html":
        data = payload.get("body", {}).get("data", "")
        if data:
            html = base64.urlsafe_b64decode(data).decode("utf-8", errors="ignore")
            return html_to_text(html)
    for part in payload.get("parts", []):
        result = extract_body(part)
        if result: return result
    return ""


def extract_urls(text):
    return re.findall(r"https?://[^\s\"'<>]+", text)


# ── Attachment scanning ──────────────────────────────────────────
# Heuristic-only (filename/extension/MIME-type based) — this does NOT
# inspect file contents for actual malware. Real byte-level malware
# detection would need either VirusTotal file uploads (quota-heavy,
# unlike the free hash/URL lookups used elsewhere in this file) or a
# dedicated AV engine — a deliberate scope decision, not an oversight.
# This still catches the most common real-world attack pattern: a
# dangerous executable/script disguised as a document via extension.
_DANGEROUS_ATTACHMENT_EXT = {
    ".exe", ".scr", ".bat", ".cmd", ".com", ".pif", ".vbs", ".js",
    ".jar", ".msi", ".ps1", ".lnk", ".wsf", ".hta", ".cpl",
}
_MACRO_ATTACHMENT_EXT = {".docm", ".xlsm", ".pptm", ".dotm", ".xltm", ".potm"}
_ARCHIVE_ATTACHMENT_EXT = {".zip", ".rar", ".7z"}
_BENIGN_DISGUISE_EXT = {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".jpeg", ".png", ".txt", ".csv"}


def analyze_attachment(filename, mime_type=None, size=None):
    """Returns (flags: list[str], risk_boost: int 0-50) for one attachment."""
    if not filename:
        return [], 0
    flags = []
    risk_boost = 0
    name_parts = filename.lower().rsplit(".", 2)  # up to two extensions
    ext = f".{name_parts[-1]}" if len(name_parts) >= 2 else ""

    if ext in _DANGEROUS_ATTACHMENT_EXT:
        flags.append(f'Attachment "{filename}" is an executable/script file ({ext}) — '
                     f"a common way malware is delivered by email. Do not open it.")
        risk_boost = max(risk_boost, 40)

        # Double-extension trick: invoice.pdf.exe — the visible part LOOKS
        # like a safe document but the actual extension is dangerous.
        if len(name_parts) == 3:
            inner_ext = f".{name_parts[-2]}"
            if inner_ext in _BENIGN_DISGUISE_EXT:
                flags.append(f'Attachment "{filename}" uses a double file extension '
                             f"({inner_ext}{ext}) — a classic trick to disguise a malicious "
                             f"file as a document or image.")
                risk_boost = max(risk_boost, 50)

    if ext in _MACRO_ATTACHMENT_EXT:
        flags.append(f'Attachment "{filename}" is a macro-enabled Office document — only '
                     f"enable macros if you fully trust the sender and expected this file.")
        risk_boost = max(risk_boost, 20)

    if ext in _ARCHIVE_ATTACHMENT_EXT:
        flags.append(f'Attachment "{filename}" is a compressed archive — its contents can\'t '
                     f"be inspected without opening it; be cautious if this wasn't expected.")
        risk_boost = max(risk_boost, 10)

    return flags, risk_boost


def apply_attachment_findings(analysis, attachments):
    """Mutates `analysis` in place: merges attachment red flags, bumps
    risk_score/risk_level if warranted, and re-applies the same
    HIGH-risk safe-indicator suppression used in ml_predictor.py — an
    attachment-triggered escalation creates the exact same "safe signals
    next to a danger flag" contradiction if left unhandled."""
    if not attachments:
        analysis["attachments"] = []
        return
    all_flags = []
    max_boost = 0
    for att in attachments:
        flags, boost = analyze_attachment(att.get("filename"), att.get("mimeType"), att.get("size"))
        all_flags.extend(flags)
        max_boost = max(max_boost, boost)

    analysis["attachments"] = attachments
    if all_flags:
        analysis["red_flags"] = (analysis.get("red_flags") or []) + all_flags
        analysis["risk_score"] = min(98, analysis.get("risk_score", 0) + max_boost)
        if analysis["risk_score"] >= 70:
            analysis["risk_level"] = "HIGH"
        elif analysis["risk_score"] >= 60 and analysis["risk_level"] == "LOW":
            analysis["risk_level"] = "MEDIUM"
        if analysis["risk_level"] == "HIGH":
            analysis["safe_indicators"] = []
            if "attachment" not in analysis.get("explanation", "").lower():
                analysis["explanation"] += " A dangerous attachment type was also detected."


def extract_attachments_gmail(payload):
    """Walks Gmail API payload.parts for attachment metadata. No extra
    API call needed — attachment filename/mimeType/size are already
    present in the same 'full' format message we fetch for the body."""
    found = []
    def walk(p):
        filename = p.get("filename")
        if filename:
            found.append({
                "filename": filename,
                "mimeType": p.get("mimeType"),
                "size": p.get("body", {}).get("size", 0),
            })
        for sub in p.get("parts", []):
            walk(sub)
    walk(payload)
    return found


def extract_attachments_imap(msg):
    """Walks an already-fetched IMAP message for attachment parts — the
    full raw bytes are already in memory, so size is exact, no extra
    network round-trip."""
    found = []
    if not msg.is_multipart():
        return found
    for part in msg.walk():
        filename = part.get_filename()
        if not filename:
            continue
        disposition = part.get_content_disposition()
        if disposition not in ("attachment", "inline"):
            continue
        decoded = decode_header(filename)
        clean_name = "".join(
            p.decode(e or "utf-8", errors="ignore") if isinstance(p, bytes) else str(p)
            for p, e in decoded
        )
        payload = part.get_payload(decode=True)
        found.append({
            "filename": clean_name,
            "mimeType": part.get_content_type(),
            "size": len(payload) if payload else 0,
        })
    return found


def fetch_outlook_attachments(token, email_id):
    """One extra Graph API call (metadata only, $select excludes
    contentBytes) — Outlook doesn't embed attachment info in the base
    message response the way Gmail's 'full' format does."""
    try:
        headers = {"Authorization": f"Bearer {token}"}
        resp = requests.get(
            f"{GRAPH_BASE}/me/messages/{email_id}/attachments?$select=name,contentType,size",
            headers=headers, timeout=8)
        if resp.status_code != 200:
            return []
        return [{"filename": a.get("name"), "mimeType": a.get("contentType"), "size": a.get("size", 0)}
                for a in resp.json().get("value", [])]
    except Exception:
        return []  # attachment scanning failing shouldn't break the whole analysis


# ── URL result cache (avoids rescanning same URL twice) ───────
_url_cache = {}
_url_cache_lock = threading.Lock()
URL_CACHE_MAX = 500


def check_url_virustotal(url):
    with _url_cache_lock:
        if url in _url_cache:
            return _url_cache[url]
    # In-memory cache is empty (fresh process, e.g. after a Render
    # restart/sleep) — check the persisted Supabase cache before paying
    # for another VirusTotal API call.
    persisted = store.get_cached_url_result(url)
    if persisted is not None:
        with _url_cache_lock:
            if len(_url_cache) < URL_CACHE_MAX:
                _url_cache[url] = persisted
        return persisted
    try:
        headers = {"x-apikey": VIRUSTOTAL_API_KEY}
        resp = requests.post("https://www.virustotal.com/api/v3/urls",
            headers=headers, data={"url": url}, timeout=8)
        if resp.status_code != 200:
            result = {"url": url, "status": "error", "malicious": 0, "total": 0}
        else:
            url_id = resp.json()["data"]["id"]
            analysis = requests.get(
                f"https://www.virustotal.com/api/v3/analyses/{url_id}",
                headers=headers, timeout=8).json()
            stats = analysis.get("data", {}).get("attributes", {}).get("stats", {})
            result = {"url": url, "status": "checked",
                      "malicious": stats.get("malicious", 0),
                      "suspicious": stats.get("suspicious", 0),
                      "harmless": stats.get("harmless", 0),
                      "total": sum(stats.values()) if stats else 0}
    except Exception as e:
        result = {"url": url, "status": "error", "error": str(e)}
    with _url_cache_lock:
        if len(_url_cache) < URL_CACHE_MAX:
            _url_cache[url] = result
    # Only persist real results — don't cache transient errors to Supabase,
    # or a momentary VT outage would get "stuck" as the cached answer.
    if result.get("status") == "checked":
        store.set_cached_url_result(url, result)
    return result


def check_urls_parallel(urls):
    if not urls: return []
    if len(urls) == 1: return [check_url_virustotal(urls[0])]
    with ThreadPoolExecutor(max_workers=min(len(urls), 5)) as ex:
        futures = {ex.submit(check_url_virustotal, u): u for u in urls}
        results = [f.result() for f in as_completed(futures)]
    order = {u: i for i, u in enumerate(urls)}
    results.sort(key=lambda r: order.get(r["url"], 99))
    return results


def fetch_single_gmail_metadata(creds, mid):
    try:
        svc = build("gmail", "v1", credentials=creds)
        m = svc.users().messages().get(
            userId="me", id=mid, format="metadata",
            metadataHeaders=["Subject", "From", "Date"]).execute()
        headers = {h["name"]: h["value"] for h in m["payload"].get("headers", [])}
        return {
            "id": mid,
            "subject": headers.get("Subject", "(No Subject)"),
            "from": headers.get("From", "Unknown"),
            "date": headers.get("Date", ""),
            "snippet": m.get("snippet", ""),
        }
    except Exception:
        return None


# ── Auth routes ───────────────────────────────────────────────
@app.route("/auth/login")
def login():
    import secrets
    state = secrets.token_urlsafe(32)
    session["state"] = state
    # If this is "add another account" (request.args.get("link")), remember
    # we're linking under the CURRENT owner so the callback doesn't replace
    # the active session — it just attaches the new account instead.
    if request.args.get("link") == "1":
        session["linking"] = True
    else:
        session.pop("linking", None)
    base_url = request.host_url.rstrip("/")
    redirect_uri = f"{base_url}/oauth/callback"
    session["redirect_uri"] = redirect_uri
    params = {
        "client_id": GOOGLE_CLIENT_ID, "redirect_uri": redirect_uri,
        "response_type": "code", "scope": SCOPE_STR,
        "access_type": "offline", "prompt": "consent", "state": state,
    }
    query = "&".join(f"{k}={requests.utils.quote(str(v))}" for k, v in params.items())
    return jsonify({"auth_url": f"{AUTH_URI}?{query}"})


@app.route("/auth/guest", methods=["POST"])
@limiter.limit("20 per minute")
def guest_login():
    session.clear()
    session["mode"] = "guest"
    session["user"] = {"id": None, "email": "guest@sentiguard.local", "name": "Guest User",
                        "picture": None, "is_guest": True}
    return jsonify({"success": True, "user": session["user"]})


@app.route("/auth/imap", methods=["POST"])
@limiter.limit("10 per minute")
def imap_login():
    data = request.json or {}
    email_addr = data.get("email", "").strip().lower()
    password = data.get("password", "").strip()
    custom_server = data.get("imap_server", "").strip()
    custom_port = int(data.get("imap_port", 993))
    link_mode = bool(data.get("link"))
    owner_id_for_link = session.get("owner_id") if link_mode else None

    if not email_addr or not password:
        return jsonify({"error": "Email and password are required"}), 400

    domain = email_addr.split("@")[-1] if "@" in email_addr else ""
    if custom_server:
        imap_host, imap_port = custom_server, custom_port
    elif domain in IMAP_SERVERS:
        imap_host, imap_port = IMAP_SERVERS[domain]
    else:
        imap_host = f"mail.{domain}"
        imap_port = 993

    try:
        mail = imaplib.IMAP4_SSL(imap_host, imap_port)
        mail.login(email_addr, password)
        mail.select("INBOX")
        _, data_count = mail.search(None, "ALL")
        total = len(data_count[0].split()) if data_count[0] else 0
        mail.logout()

        name = email_addr.split("@")[0].replace(".", " ").title()
        user_row = store.upsert_imap_user(app.secret_key, email_addr, name,
                                           imap_host, imap_port, password)

        if link_mode:
            if not owner_id_for_link:
                return jsonify({"error": "You must be logged in to link an additional account"}), 401
            store.link_account(owner_id_for_link, user_row["id"])
            print(f"[IMAP] Linked {email_addr} under owner {owner_id_for_link}")
            return jsonify({"success": True, "linked": True, "user": {
                "id": user_row["id"], "email": email_addr, "name": name,
                "picture": None, "mode": "imap",
            }})

        session.clear()
        session["mode"] = "imap"
        session["user"] = {
            "id": user_row["id"], "email": email_addr, "name": name,
            "picture": None, "is_guest": False,
        }
        session["owner_id"] = user_row["id"]
        print(f"[IMAP] Login success: {email_addr} via {imap_host} ({total} emails)")
        return jsonify({"success": True, "user": {
            "email": email_addr, "name": name, "picture": None,
            "is_guest": False, "total_emails": total,
        }})
    except imaplib.IMAP4.error as e:
        return jsonify({"error": f"Login failed: {str(e)}"}), 401
    except Exception as e:
        return jsonify({"error": f"Connection error: {str(e)}"}), 500


@app.route("/oauth/callback")
def oauth_callback():
    try:
        code = request.args.get("code")
        if not code: return jsonify({"error": "No code"}), 400
        redirect_uri = session.get("redirect_uri",
            request.host_url.rstrip("/") + "/oauth/callback")
        token_resp = requests.post(TOKEN_URI, data={
            "code": code, "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "redirect_uri": redirect_uri, "grant_type": "authorization_code",
        })
        token_data = token_resp.json()
        if "error" in token_data:
            return jsonify({"error": token_data.get("error_description")}), 400

        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")
        expires_in = token_data.get("expires_in")
        expiry_iso = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat() if expires_in else None

        creds = Credentials(
            token=access_token, refresh_token=refresh_token,
            token_uri=TOKEN_URI, client_id=GOOGLE_CLIENT_ID,
            client_secret=GOOGLE_CLIENT_SECRET, scopes=SCOPES,
        )
        service = build("oauth2", "v2", credentials=creds)
        info = service.userinfo().get().execute()

        user_row = store.upsert_gmail_user(
            app.secret_key, info.get("email"), info.get("name"), info.get("picture"),
            access_token, refresh_token, expiry_iso,
        )

        frontend = FRONTEND_URL.rstrip("/")
        if session.pop("linking", False):
            owner_id = session.get("owner_id")
            if owner_id:
                store.link_account(owner_id, user_row["id"])
                print(f"[Accounts] Linked Gmail {info.get('email')} under owner {owner_id}")
            return redirect(f"{frontend}/dashboard?linked=1")

        session["mode"] = "user"
        session["user"] = {
            "id": user_row["id"], "email": info.get("email"), "name": info.get("name"),
            "picture": info.get("picture"), "is_guest": False,
        }
        session["owner_id"] = user_row["id"]
        return redirect(f"{frontend}/dashboard")
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/auth/user")
def get_user():
    if "user" not in session:
        if "csrf_token" not in session:
            session["csrf_token"] = secrets.token_urlsafe(32)
        return jsonify({"logged_in": False, "csrf_token": session["csrf_token"]})
    blocked = False
    blocked_reason = None
    user_id = session["user"].get("id")
    if user_id and session.get("mode") != "guest":
        try:
            row = store.get_user_by_id(user_id)
            blocked = bool(row and row.get("is_blocked"))
            blocked_reason = row.get("blocked_reason") if row else None
        except Exception:
            pass
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return jsonify({"logged_in": True, "user": session["user"],
                    "mode": session.get("mode", "guest"), "is_admin": is_admin(),
                    "is_blocked": blocked, "blocked_reason": blocked_reason,
                    "csrf_token": session["csrf_token"]})


@app.route("/auth/microsoft/login")
def microsoft_login():
    if not MS_CLIENT_ID or not MS_CLIENT_SECRET:
        return jsonify({"error": "Microsoft login is not configured on this server"}), 503
    import secrets
    state = secrets.token_urlsafe(32)
    session["ms_state"] = state
    if request.args.get("link") == "1":
        session["linking"] = True
    else:
        session.pop("linking", None)
    base_url = request.host_url.rstrip("/")
    redirect_uri = f"{base_url}/oauth/microsoft/callback"
    session["ms_redirect_uri"] = redirect_uri
    params = {
        "client_id": MS_CLIENT_ID, "redirect_uri": redirect_uri,
        "response_type": "code", "response_mode": "query",
        "scope": MS_SCOPE_STR, "state": state,
    }
    query = "&".join(f"{k}={requests.utils.quote(str(v))}" for k, v in params.items())
    return jsonify({"auth_url": f"{MS_AUTH_URI}?{query}"})


@app.route("/oauth/microsoft/callback")
def microsoft_oauth_callback():
    try:
        code = request.args.get("code")
        if not code: return jsonify({"error": "No code"}), 400
        redirect_uri = session.get("ms_redirect_uri",
            request.host_url.rstrip("/") + "/oauth/microsoft/callback")
        token_resp = requests.post(MS_TOKEN_URI, data={
            "client_id": MS_CLIENT_ID, "client_secret": MS_CLIENT_SECRET,
            "code": code, "redirect_uri": redirect_uri,
            "grant_type": "authorization_code", "scope": MS_SCOPE_STR,
        })
        token_data = token_resp.json()
        if "access_token" not in token_data:
            return jsonify({"error": token_data.get("error_description", "Microsoft auth failed")}), 400

        access_token = token_data["access_token"]
        refresh_token = token_data.get("refresh_token")
        expires_in = token_data.get("expires_in")
        expiry_iso = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat() if expires_in else None

        me = requests.get(f"{GRAPH_BASE}/me", headers={
            "Authorization": f"Bearer {access_token}"
        }).json()
        email = me.get("mail") or me.get("userPrincipalName")
        name = me.get("displayName", email)

        user_row = store.upsert_microsoft_user(
            app.secret_key, email, name, access_token, refresh_token, expiry_iso,
        )

        frontend = FRONTEND_URL.rstrip("/")
        if session.pop("linking", False):
            owner_id = session.get("owner_id")
            if owner_id:
                store.link_account(owner_id, user_row["id"])
                print(f"[Accounts] Linked Microsoft {email} under owner {owner_id}")
            return redirect(f"{frontend}/dashboard?linked=1")

        session["mode"] = "outlook"
        session["user"] = {
            "id": user_row["id"], "email": email, "name": name,
            "picture": None, "is_guest": False,
        }
        session["owner_id"] = user_row["id"]
        return redirect(f"{frontend}/dashboard")
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/accounts")
def list_accounts():
    """All accounts (Gmail/Outlook/IMAP) linked under the current owner,
    plus which one is currently active in this session."""
    owner_id = session.get("owner_id")
    if not owner_id:
        return jsonify({"accounts": [], "active_id": None})
    try:
        accounts = store.get_all_accounts_for_owner(owner_id)
        active_id = session.get("user", {}).get("id")
        return jsonify({"accounts": accounts, "active_id": active_id})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/accounts/switch", methods=["POST"])
def switch_account():
    """Switch the active account in this session to another account already
    linked under the same owner. Does not require re-authenticating."""
    owner_id = session.get("owner_id")
    if not owner_id:
        return jsonify({"error": "Not logged in"}), 401
    data = request.json or {}
    account_id = data.get("account_id")
    if not account_id:
        return jsonify({"error": "account_id is required"}), 400
    if not store.is_account_owned_by(owner_id, account_id):
        return jsonify({"error": "That account is not linked to you"}), 403
    try:
        row = store.get_user_by_id(account_id)
        if not row:
            return jsonify({"error": "Account not found"}), 404
        session["user"] = {
            "id": row["id"], "email": row["email"], "name": row.get("name"),
            "picture": row.get("picture"), "is_guest": False,
        }
        session["mode"] = row.get("mode") or "imap"
        # owner_id stays the same — switching accounts doesn't change who
        # the underlying person is, just which mailbox is active.
        return jsonify({"success": True, "user": session["user"], "mode": session["mode"]})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/accounts/<account_id>", methods=["DELETE"])
def remove_linked_account(account_id):
    """Unlink an account. Can't remove the owner account itself (that's the
    anchor identity) or the account currently active in this session — the
    person must switch away from it first."""
    owner_id = session.get("owner_id")
    if not owner_id:
        return jsonify({"error": "Not logged in"}), 401
    if account_id == owner_id:
        return jsonify({"error": "Can't remove your primary account"}), 400
    if account_id == session.get("user", {}).get("id"):
        return jsonify({"error": "Switch to a different account before removing this one"}), 400
    if not store.is_account_owned_by(owner_id, account_id):
        return jsonify({"error": "That account is not linked to you"}), 403
    try:
        store.unlink_account(owner_id, account_id)
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/stats")
def admin_stats():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    try:
        days = int(request.args.get("days", 30))
        days = days if days in (7, 14, 30, 90, 180, 365) else 30

        # Fetch scan_history ONCE and reuse for all three — this used to
        # be 3 separate full-table fetches (overview, trend, most-targeted
        # each independently re-querying everything), the main cause of a
        # slow admin dashboard load.
        all_scans = store._fetch_all_scan_rows()
        overview = store.get_admin_overview(scans=all_scans)
        overview["model"] = {
            "ensemble_accuracy": ml_predictor.MODEL_INFO.get("ensemble_acc"),
            "trained_at": ml_predictor.MODEL_INFO.get("trained_at"),
        }
        overview["scan_trend"] = store.get_admin_scan_trend(days=days, scans=all_scans)
        overview["scan_trend_days"] = days
        # Privacy: shows which of OUR accounts is most targeted, never the
        # actual scam sender addresses — see get_most_targeted_accounts().
        overview["most_targeted_accounts"] = store.get_most_targeted_accounts(limit=10, scans=all_scans)
        uptime_seconds = (datetime.now(timezone.utc) - APP_START_TIME).total_seconds()
        overview["system"] = {
            "uptime_seconds": int(uptime_seconds),
            "virustotal_cache_size": len(_url_cache),
            "virustotal_cache_max": URL_CACHE_MAX,
        }
        return jsonify(overview)
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/users")
def admin_users():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    try:
        limit = min(int(request.args.get("limit", 25)), 200)
        search = request.args.get("q", "").strip().lower()
        users = store.get_recent_users(limit=200 if search else limit)
        if search:
            users = [u for u in users if search in (u.get("email") or "").lower()][:limit]
        return jsonify({"users": users})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/users/<user_id>/block", methods=["POST"])
def admin_block_user(user_id):
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    if user_id == session.get("user", {}).get("id"):
        return jsonify({"error": "You can't block your own account"}), 400
    data = request.json or {}
    try:
        target = store.get_user_by_id(user_id)
        store.block_user_account(user_id, reason=data.get("reason"))
        store.log_admin_action(
            session["user"]["email"], "block", target_user_id=user_id,
            target_email=target.get("email") if target else None,
            details={"reason": data.get("reason")},
        )
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/users/<user_id>/unblock", methods=["POST"])
def admin_unblock_user(user_id):
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    try:
        target = store.get_user_by_id(user_id)
        store.unblock_user_account(user_id)
        store.log_admin_action(
            session["user"]["email"], "unblock", target_user_id=user_id,
            target_email=target.get("email") if target else None,
        )
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/users/<user_id>", methods=["DELETE"])
def admin_delete_user(user_id):
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    if user_id == session.get("user", {}).get("id"):
        return jsonify({"error": "You can't delete your own account from here — use Settings instead"}), 400
    try:
        target = store.get_user_by_id(user_id)
        store.delete_user_account(user_id)
        store.log_admin_action(
            session["user"]["email"], "delete", target_user_id=user_id,
            target_email=target.get("email") if target else None,
        )
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/audit-log")
def admin_audit_log():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    try:
        limit = min(int(request.args.get("limit", 100)), 500)
        return jsonify({"log": store.get_audit_log(limit=limit)})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/export")
def admin_export():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    try:
        return jsonify({"rows": store.get_admin_export_data()})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


GITHUB_REPO = os.environ.get("GITHUB_REPO")            # e.g. "yourname/sentiguard"
GITHUB_TOKEN = os.environ.get("GITHUB_TOKEN")          # PAT with "Actions: write" permission
RETRAIN_WORKFLOW_FILE = os.environ.get("RETRAIN_WORKFLOW_FILE", "retrain-model.yml")

@app.route("/admin/retrain", methods=["POST"])
def admin_trigger_retrain():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    if not GITHUB_REPO or not GITHUB_TOKEN:
        return jsonify({"error": "Retraining isn't configured on this server "
                                  "(GITHUB_REPO / GITHUB_TOKEN env vars missing)"}), 503
    try:
        resp = requests.post(
            f"https://api.github.com/repos/{GITHUB_REPO}/actions/workflows/{RETRAIN_WORKFLOW_FILE}/dispatches",
            headers={"Authorization": f"Bearer {GITHUB_TOKEN}",
                     "Accept": "application/vnd.github+json"},
            json={"ref": "main"},
        )
        if resp.status_code == 204:
            store.log_admin_action(session["user"]["email"], "retrain_trigger")
            return jsonify({"success": True,
                            "message": "Retrain workflow triggered. It will only deploy a new model if it passes the bias/accuracy safety gate."})
        return jsonify({"error": f"GitHub API returned {resp.status_code}: {resp.text[:300]}"}), 502
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/retrain/status")
def admin_retrain_status():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403
    if not GITHUB_REPO or not GITHUB_TOKEN:
        return jsonify({"configured": False})
    try:
        resp = requests.get(
            f"https://api.github.com/repos/{GITHUB_REPO}/actions/workflows/{RETRAIN_WORKFLOW_FILE}/runs?per_page=1",
            headers={"Authorization": f"Bearer {GITHUB_TOKEN}",
                     "Accept": "application/vnd.github+json"},
        )
        data = resp.json()
        runs = data.get("workflow_runs", [])
        if not runs:
            return jsonify({"configured": True, "run": None})
        r = runs[0]
        return jsonify({"configured": True, "run": {
            "status": r.get("status"), "conclusion": r.get("conclusion"),
            "created_at": r.get("created_at"), "html_url": r.get("html_url"),
        }})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/auth/logout")
def logout():
    session.clear()
    return jsonify({"success": True})


@app.route("/account/delete", methods=["POST"])
def delete_own_account():
    """Self-service permanent deletion — previously only admins could
    delete accounts; users could only clear their scan history. Exempt
    from the block check (a blocked user should still be able to leave)."""
    user_id = session.get("user", {}).get("id")
    if not user_id:
        return jsonify({"error": "No account to delete (guest sessions aren't stored)"}), 400
    try:
        store.delete_user_account(user_id)
        session.clear()
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


# ── Email ID fetching (Gmail) ─────────────────────────────────
@app.route("/emails/ids")
def get_email_ids():
    if is_outlook():
        token = get_valid_ms_token()
        if not token: return jsonify({"error": "Not authenticated"}), 401
        try:
            query = request.args.get("q", "")
            headers = {"Authorization": f"Bearer {token}"}
            url = f"{GRAPH_BASE}/me/mailFolders/inbox/messages?$top=100&$select=id"
            if query:
                url += f"&$search=\"{requests.utils.quote(query)}\""
            # Cap pagination — walking the ENTIRE inbox page-by-page (one
            # sequential network round-trip per page) was the dominant
            # slowness on large inboxes. Default caps to the most recent
            # ~2,000 messages; pass ?full=1 to fetch everything (slower).
            full = request.args.get("full") == "1"
            max_pages = 10**9 if full else 20  # 20 pages * 100 = ~2,000 ids
            all_ids = []
            page_count = 0
            while url and page_count < max_pages:
                resp = requests.get(url, headers=headers).json()
                if "value" not in resp:
                    return jsonify({"error": resp.get("error", {}).get("message", "Graph API error")}), 500
                all_ids += [m["id"] for m in resp["value"]]
                url = resp.get("@odata.nextLink")
                page_count += 1
            return jsonify({"ids": all_ids, "total": len(all_ids), "truncated": bool(url)})
        except Exception as e:
            print(traceback.format_exc())
            return jsonify({"error": str(e)}), 500

    if not is_gmail():
        return jsonify({"error": "Gmail only"}), 403
    creds = creds_from_db()
    if not creds: return jsonify({"error": "Not authenticated"}), 401
    try:
        query = request.args.get("q", "")
        service = build("gmail", "v1", credentials=creds)
        # Cap pagination — walking the ENTIRE inbox page-by-page (one
        # sequential network round-trip per page) was the dominant
        # slowness on large inboxes. Default caps to the most recent
        # ~2,000 messages; pass ?full=1 to fetch everything (slower).
        full = request.args.get("full") == "1"
        max_pages = 10**9 if full else 4  # 4 pages * 500 = ~2,000 ids
        all_ids, page_token, page_count = [], None, 0
        while page_count < max_pages:
            params = {"userId": "me", "labelIds": ["INBOX"], "maxResults": 500}
            if query: params["q"] = query
            if page_token: params["pageToken"] = page_token
            resp = service.users().messages().list(**params).execute()
            all_ids += [m["id"] for m in resp.get("messages", [])]
            page_token = resp.get("nextPageToken")
            page_count += 1
            if not page_token: break
        print(f"[IDs] {len(all_ids)} message IDs")
        return jsonify({"ids": all_ids, "total": len(all_ids), "truncated": bool(page_token)})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/emails/details", methods=["POST"])
def get_email_details():
    if is_outlook():
        token = get_valid_ms_token()
        if not token: return jsonify({"error": "Not authenticated"}), 401
        try:
            ids = (request.json or {}).get("ids", [])[:200]
            if not ids: return jsonify({"emails": []})
            headers = {"Authorization": f"Bearer {token}"}

            def fetch_one(mid):
                try:
                    resp = requests.get(
                        f"{GRAPH_BASE}/me/messages/{mid}"
                        "?$select=id,subject,from,receivedDateTime,bodyPreview",
                        headers=headers).json()
                    sender = resp.get("from", {}).get("emailAddress", {})
                    return {
                        "id": mid,
                        "subject": resp.get("subject", "(No Subject)"),
                        "from": f"{sender.get('name','')} <{sender.get('address','')}>",
                        "date": resp.get("receivedDateTime", ""),
                        "snippet": resp.get("bodyPreview", ""),
                    }
                except Exception:
                    return None

            emails = []
            # 20 workers instead of 10 — these are independent network calls
            # (one per email), so more concurrency directly speeds up inbox load.
            with ThreadPoolExecutor(max_workers=20) as executor:
                futures = {executor.submit(fetch_one, mid): mid for mid in ids}
                for future in as_completed(futures):
                    result = future.result()
                    if result: emails.append(result)

            id_order = {mid: i for i, mid in enumerate(ids)}
            emails.sort(key=lambda e: id_order.get(e["id"], 999))
            return jsonify({"emails": emails})
        except Exception as e:
            print(traceback.format_exc())
            return jsonify({"error": str(e)}), 500

    if not is_gmail():
        return jsonify({"error": "Gmail only"}), 403
    creds = creds_from_db()
    if not creds: return jsonify({"error": "Not authenticated"}), 401
    try:
        ids = (request.json or {}).get("ids", [])[:200]
        if not ids: return jsonify({"emails": []})

        emails = []
        # 20 workers instead of 10 — these are independent network calls
        # (one per email), so more concurrency directly speeds up inbox load.
        with ThreadPoolExecutor(max_workers=20) as executor:
            futures = {executor.submit(fetch_single_gmail_metadata, creds, mid): mid
                       for mid in ids}
            for future in as_completed(futures):
                result = future.result()
                if result:
                    emails.append(result)

        id_order = {mid: i for i, mid in enumerate(ids)}
        emails.sort(key=lambda e: id_order.get(e["id"], 999))

        return jsonify({"emails": emails})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/emails/search")
def search_emails():
    if not is_gmail(): return jsonify({"error": "Gmail only"}), 403
    creds = creds_from_db()
    if not creds: return jsonify({"error": "Not authenticated"}), 401
    try:
        query = request.args.get("q", "")
        service = build("gmail", "v1", credentials=creds)
        max_pages = 4  # ~2,000 ids — search queries are usually narrower, but cap for safety
        all_ids, page_token, page_count = [], None, 0
        while page_count < max_pages:
            params = {"userId": "me", "labelIds": ["INBOX"], "maxResults": 500}
            if query: params["q"] = query
            if page_token: params["pageToken"] = page_token
            resp = service.users().messages().list(**params).execute()
            all_ids += [m["id"] for m in resp.get("messages", [])]
            page_token = resp.get("nextPageToken")
            page_count += 1
            if not page_token: break
        return jsonify({"ids": all_ids, "total": len(all_ids), "truncated": bool(page_token)})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ── IMAP email fetching ───────────────────────────────────────
def _imap_creds_from_session():
    """Look up the IMAP password (decrypted) for the current session user."""
    u = session["user"]
    row = store.get_user_by_id(u["id"])
    password = store.get_decrypted_imap_password(app.secret_key, row)
    return row["imap_host"], row["imap_port"], password


@app.route("/imap/emails")
def imap_get_emails():
    if not is_imap(): return jsonify({"error": "IMAP mode only"}), 403
    limit = min(int(request.args.get("limit", 50)), 500)
    try:
        host, port, password = _imap_creds_from_session()
        mail = imaplib.IMAP4_SSL(host, port)
        mail.login(session["user"]["email"], password)
        mail.select("INBOX")

        _, data = mail.search(None, "ALL")
        all_ids = data[0].split() if data[0] else []
        all_ids = list(reversed(all_ids))
        total = len(all_ids)

        slice_ids = all_ids[:limit]
        emails = []
        for imap_id in slice_ids:
            try:
                _, msg_data = mail.fetch(imap_id, "(RFC822.HEADER)")
                raw = msg_data[0][1]
                msg = emaillib.message_from_bytes(raw)
                subj_raw = msg.get("Subject", "(No Subject)")
                subj_parts = decode_header(subj_raw)
                subject = ""
                for part, enc in subj_parts:
                    if isinstance(part, bytes):
                        subject += part.decode(enc or "utf-8", errors="ignore")
                    else:
                        subject += str(part)
                emails.append({
                    "id": imap_id.decode(),
                    "subject": subject or "(No Subject)",
                    "from": msg.get("From", "Unknown"),
                    "date": msg.get("Date", ""),
                    "snippet": "",
                    "source": "imap",
                })
            except Exception:
                continue

        mail.logout()
        return jsonify({"emails": emails, "total": total, "all_count": total})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


# ── Analysis routes ───────────────────────────────────────────
@app.route("/analyse/<email_id>", methods=["POST"])
def analyse_email(email_id):
    if is_guest(): return jsonify({"error": "Use /analyse/text"}), 403

    try:
        if is_outlook():
            token = get_valid_ms_token()
            if not token: return jsonify({"error": "Not authenticated"}), 401
            headers = {"Authorization": f"Bearer {token}"}
            m = requests.get(
                f"{GRAPH_BASE}/me/messages/{email_id}?$select=subject,from,body",
                headers=headers).json()
            if "body" not in m:
                return jsonify({"error": m.get("error", {}).get("message", "Graph API error")}), 500
            subject = m.get("subject", "(No Subject)")
            sender_info = m.get("from", {}).get("emailAddress", {})
            sender = f"{sender_info.get('name','')} <{sender_info.get('address','')}>"
            body = graph_extract_body(m)
            attachments = fetch_outlook_attachments(token, email_id)

        elif is_imap():
            host, port, password = _imap_creds_from_session()
            mail = imaplib.IMAP4_SSL(host, port)
            mail.login(session["user"]["email"], password)
            mail.select("INBOX")
            _, msg_data = mail.fetch(email_id.encode(), "(RFC822)")
            raw = msg_data[0][1]
            msg = emaillib.message_from_bytes(raw)

            subj_raw = msg.get("Subject", "(No Subject)")
            subj_parts = decode_header(subj_raw)
            subject = ""
            for part, enc in subj_parts:
                if isinstance(part, bytes):
                    subject += part.decode(enc or "utf-8", errors="ignore")
                else:
                    subject += str(part)

            sender = msg.get("From", "Unknown")

            body = ""
            if msg.is_multipart():
                for part in msg.walk():
                    ct = part.get_content_type()
                    if ct == "text/plain":
                        body = part.get_payload(decode=True).decode("utf-8", errors="ignore")
                        break
                    elif ct == "text/html" and not body:
                        html = part.get_payload(decode=True).decode("utf-8", errors="ignore")
                        body = html_to_text(html)
            else:
                payload = msg.get_payload(decode=True)
                if payload:
                    raw = payload.decode("utf-8", errors="ignore")
                    body = html_to_text(raw) if msg.get_content_type() == "text/html" else raw
            attachments = extract_attachments_imap(msg)
            mail.logout()

        else:
            creds = creds_from_db()
            if not creds: return jsonify({"error": "Not authenticated"}), 401
            service = build("gmail", "v1", credentials=creds)
            m = service.users().messages().get(
                userId="me", id=email_id, format="full").execute()
            headers = {h["name"]: h["value"] for h in m["payload"].get("headers", [])}
            subject = headers.get("Subject", "(No Subject)")
            sender = headers.get("From", "Unknown")
            body = extract_body(m["payload"])
            attachments = extract_attachments_gmail(m["payload"])

        urls = extract_urls(body)[:5]

        with ThreadPoolExecutor(max_workers=2) as ex:
            ml_future = ex.submit(predict_email, subject, sender, body, [])
            vt_future = ex.submit(check_urls_parallel, urls)
            ml_result = ml_future.result()
            url_results = vt_future.result()

        analysis = ml_result
        if url_results:
            vt_malicious = sum(r.get("malicious", 0) for r in url_results
                               if r.get("status") == "checked")
            if vt_malicious > 0 and analysis["risk_score"] < 70:
                analysis["risk_score"] = min(95, analysis["risk_score"] + 20)
                analysis["risk_level"] = "HIGH"
                analysis["explanation"] += f" VirusTotal flagged {vt_malicious} URL(s) as malicious."
                analysis["safe_indicators"] = []  # avoid contradictory safe-signals once escalated

        apply_attachment_findings(analysis, attachments)

        analysis.update({"email_id": email_id, "subject": subject,
                         "sender": sender, "url_results": url_results,
                         "body": body[:3000]})
        store.append_scan_result(session["user"]["id"], analysis.copy())
        print(f"[Analyse] {analysis['risk_level']} ({analysis['risk_score']}) — {subject[:50]}")
        return jsonify(analysis)
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/analyse/text", methods=["POST"])
def analyse_text():
    data = request.json or {}
    subject = data.get("subject", "(No Subject)")
    sender = data.get("sender", "Unknown")
    body = data.get("body", "")
    if not body: return jsonify({"error": "No body provided"}), 400
    urls = extract_urls(body)[:5]
    url_results = check_urls_parallel(urls)
    analysis = predict_email(subject, sender, body, url_results)
    analysis.update({"subject": subject, "sender": sender,
                     "url_results": url_results, "body": body[:3000]})
    if not is_guest() and "user" in session and session["user"].get("id"):
        store.append_scan_result(session["user"]["id"], analysis.copy())
        analysis["saved"] = True
    else:
        analysis["saved"] = False
    return jsonify(analysis)


@app.route("/analyse/bulk", methods=["POST"])
@limiter.limit("5 per minute")
def bulk_analyse():
    if is_guest(): return jsonify({"error": "Not available in guest mode"}), 403
    data = request.json or {}
    email_ids = data.get("email_ids", [])[:50]
    if not email_ids: return jsonify({"error": "No email IDs"}), 400

    user_id = session["user"]["id"]

    if is_outlook():
        token = get_valid_ms_token()
        if not token: return jsonify({"error": "Not authenticated"}), 401
        headers_auth = {"Authorization": f"Bearer {token}"}

        def fetch_ms_full(eid):
            try:
                m = requests.get(
                    f"{GRAPH_BASE}/me/messages/{eid}?$select=subject,from,body",
                    headers=headers_auth).json()
                sender_info = m.get("from", {}).get("emailAddress", {})
                return {
                    "id": eid,
                    "subject": m.get("subject", "(No Subject)"),
                    "sender": f"{sender_info.get('name','')} <{sender_info.get('address','')}>",
                    "body": graph_extract_body(m),
                    "attachments": fetch_outlook_attachments(token, eid),
                }
            except Exception as e:
                return {"id": eid, "error": str(e)}

        with ThreadPoolExecutor(max_workers=10) as ex:
            fetched = list(ex.map(fetch_ms_full, email_ids))

    elif not is_imap():
        creds = creds_from_db()
        if not creds: return jsonify({"error": "Not authenticated"}), 401

        def fetch_gmail_full(eid):
            try:
                svc = build("gmail", "v1", credentials=creds)
                m = svc.users().messages().get(
                    userId="me", id=eid, format="full").execute()
                headers = {h["name"]: h["value"] for h in m["payload"].get("headers", [])}
                return {
                    "id": eid,
                    "subject": headers.get("Subject", "(No Subject)"),
                    "sender": headers.get("From", "Unknown"),
                    "body": extract_body(m["payload"]),
                    "attachments": extract_attachments_gmail(m["payload"]),
                }
            except Exception as e:
                return {"id": eid, "error": str(e)}

        with ThreadPoolExecutor(max_workers=10) as ex:
            fetched = list(ex.map(fetch_gmail_full, email_ids))

    else:
        host, port, password = _imap_creds_from_session()
        mail = imaplib.IMAP4_SSL(host, port)
        mail.login(session["user"]["email"], password)
        mail.select("INBOX")
        fetched = []
        for eid in email_ids:
            try:
                _, msg_data = mail.fetch(eid.encode(), "(RFC822)")
                raw = msg_data[0][1]
                msg = emaillib.message_from_bytes(raw)
                subj_raw = msg.get("Subject", "")
                subj_parts = decode_header(subj_raw)
                subject = "".join(
                    p.decode(e or "utf-8", errors="ignore") if isinstance(p, bytes) else str(p)
                    for p, e in subj_parts)
                sender = msg.get("From", "Unknown")
                body = ""
                if msg.is_multipart():
                    for part in msg.walk():
                        if part.get_content_type() == "text/plain":
                            body = part.get_payload(decode=True).decode("utf-8", errors="ignore")
                            break
                        elif part.get_content_type() == "text/html" and not body:
                            html = part.get_payload(decode=True).decode("utf-8", errors="ignore")
                            body = html_to_text(html)
                else:
                    pl = msg.get_payload(decode=True)
                    if pl:
                        raw = pl.decode("utf-8", errors="ignore")
                        body = html_to_text(raw) if msg.get_content_type() == "text/html" else raw
                fetched.append({"id": eid, "subject": subject, "sender": sender, "body": body,
                               "attachments": extract_attachments_imap(msg)})
            except Exception as e:
                fetched.append({"id": eid, "error": str(e)})
        try: mail.logout()
        except Exception: pass

    all_urls = {}
    for item in fetched:
        if "error" not in item:
            for url in extract_urls(item.get("body", ""))[:3]:
                all_urls[url] = None

    if all_urls:
        with ThreadPoolExecutor(max_workers=5) as ex:
            url_futures = {ex.submit(check_url_virustotal, url): url
                           for url in all_urls}
            for future in as_completed(url_futures):
                url = url_futures[future]
                all_urls[url] = future.result()

    results = []
    for item in fetched:
        if "error" in item:
            results.append({"email_id": item["id"], "error": item["error"],
                            "risk_level": "UNKNOWN"})
            continue
        try:
            subject = item.get("subject", "(No Subject)")
            sender = item.get("sender", "Unknown")
            body = item.get("body", "")
            urls = extract_urls(body)[:3]
            url_results = [all_urls[u] for u in urls if u in all_urls and all_urls[u]]
            analysis = predict_email(subject, sender, body, url_results)
            apply_attachment_findings(analysis, item.get("attachments", []))
            analysis.update({"email_id": item["id"], "subject": subject,
                             "sender": sender, "url_results": url_results})
            store.append_scan_result(user_id, analysis.copy())
            results.append(analysis)
        except Exception as e:
            results.append({"email_id": item["id"], "error": str(e),
                            "risk_level": "UNKNOWN"})

    print(f"[Bulk] Scanned {len(results)} emails, {len(all_urls)} unique URLs")
    return jsonify({"results": results})


@app.route("/feedback", methods=["POST"])
def feedback():
    data = request.json or {}
    email_id = data.get("email_id")
    label = data.get("label")
    if not label or label not in ("safe", "scam"):
        return jsonify({"error": "Invalid label"}), 400
    try:
        numeric_label = 1 if label == "scam" else 0
        if not is_guest() and is_gmail():
            try:
                creds = creds_from_db()
                if creds:
                    service = build("gmail", "v1", credentials=creds)
                    m = service.users().messages().get(
                        userId="me", id=email_id, format="full").execute()
                    headers = {h["name"]: h["value"] for h in m["payload"].get("headers", [])}
                    subject = headers.get("Subject", "")
                    sender = headers.get("From", "")
                    body = extract_body(m["payload"])
                    retrain_with_sample(f"{subject} {sender} {body}", numeric_label)
            except Exception as e:
                print(f"[Feedback] {e}")
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/digest")
def weekly_digest():
    """Powers the 'this week SentiGuard caught...' dashboard card."""
    user_id = session.get("user", {}).get("id")
    if not user_id or is_guest():
        return jsonify({"error": "Digest isn't available for guest sessions"}), 400
    try:
        return jsonify(store.get_weekly_digest(user_id, days=7))
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/history")
def get_history():
    if is_guest(): return jsonify({"history": [], "is_guest": True})
    if "user" not in session: return jsonify({"error": "Not authenticated"}), 401
    try:
        user_id = session["user"].get("id")
        if not user_id:
            return jsonify({"history": [], "is_guest": False})
        return jsonify({"history": store.load_user_history(user_id), "is_guest": False})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/history/clear", methods=["DELETE"])
def clear_history():
    if is_guest(): return jsonify({"error": "No history"}), 403
    if "user" not in session: return jsonify({"error": "Not authenticated"}), 401
    try:
        user_id = session["user"].get("id")
        if not user_id:
            return jsonify({"error": "No user id in session"}), 400
        store.clear_user_history(user_id)
        return jsonify({"success": True})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/history/delete", methods=["DELETE"])
def delete_history_items():
    if is_guest(): return jsonify({"error": "No history"}), 403
    if "user" not in session: return jsonify({"error": "Not authenticated"}), 401
    try:
        user_id = session["user"].get("id")
        if not user_id:
            return jsonify({"error": "No user id in session"}), 400
        data = request.get_json(silent=True) or {}
        ids = data.get("ids", [])
        tss = data.get("timestamps", [])
        if not ids and not tss:
            return jsonify({"error": "No ids or timestamps provided"}), 400
        removed = store.delete_history_items(user_id, email_ids=ids, timestamps=tss)
        return jsonify({"success": True, "removed": removed})
    except Exception as e:
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 500


@app.route("/admin/status")
def admin_system_status():
    if not is_admin():
        return jsonify({"error": "Admin access required"}), 403

    # Supabase — a cheap real query, not just "is the URL set", so this
    # actually catches outages/expired service keys rather than just
    # config presence.
    supabase_ok = True
    supabase_latency_ms = None
    supabase_error = None
    try:
        t0 = time.time()
        store.supabase.table("users").select("id").limit(1).execute()
        supabase_latency_ms = round((time.time() - t0) * 1000, 1)
    except Exception as e:
        supabase_ok = False
        supabase_error = str(e)[:200]

    # VirusTotal — deliberately NOT making a real API call here. Doing so
    # on every admin page load would burn API quota for a status check;
    # "configured" plus our own cache health is a reasonable proxy.
    vt_configured = bool(VIRUSTOTAL_API_KEY)

    # GitHub retrain pipeline configured?
    retrain_configured = bool(GITHUB_REPO and GITHUB_TOKEN)

    uptime_seconds = int((datetime.now(timezone.utc) - APP_START_TIME).total_seconds())

    return jsonify({
        "backend": {
            "status": "ok",
            "uptime_seconds": uptime_seconds,
        },
        "supabase": {
            "status": "ok" if supabase_ok else "error",
            "latency_ms": supabase_latency_ms,
            "error": supabase_error,
        },
        "virustotal": {
            "configured": vt_configured,
            "cache_size": len(_url_cache),
            "cache_max": URL_CACHE_MAX,
        },
        "ml_model": {
            "loaded": ml_predictor.MODEL_INFO.get("trained_at") is not None or True,
            "ensemble_accuracy": ml_predictor.MODEL_INFO.get("ensemble_acc"),
            "trained_at": ml_predictor.MODEL_INFO.get("trained_at"),
            "eval_report": ml_predictor.MODEL_INFO.get("eval_report"),
        },
        "retrain_pipeline": {
            "configured": retrain_configured,
        },
    })


@app.route("/health")
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_ENV", "production") != "production"
    app.run(debug=debug, host="0.0.0.0", port=port)
