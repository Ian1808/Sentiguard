"""
supabase_store.py
──────────────────
Replaces the old file-based storage (data/users/*.dat) with Supabase Postgres.

All functions use the SERVICE ROLE key, so this module must only ever be
imported and called from the backend — never expose the service role key
to the frontend.
"""
import os
import base64
import hashlib
from datetime import datetime, timezone, timedelta

from supabase import create_client, Client
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives import padding
import secrets as _secrets

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

# ── Encryption: AES-128-CBC ─────────────────────────────────────────────
# Replaces the old XOR cipher, which was trivially reversible (XOR with a
# fixed-length repeating key leaks structure and is not real encryption —
# fine as a placeholder, not for production credential storage).
#
# Key derivation: SHA-256(SECRET_KEY) truncated to 16 bytes (AES-128 key size).
# Each encryption uses a fresh random 16-byte IV (required for CBC security —
# reusing an IV across messages leaks information). Output format is
# base64(IV || ciphertext), so the IV travels with the ciphertext and doesn't
# need separate storage.
#
# NOTE: this changes the ciphertext format. Any tokens/passwords already
# stored under the old XOR scheme will fail to decrypt after this upgrade —
# affected users (Google/Microsoft/IMAP logins) will simply need to log in
# again, which re-encrypts their tokens under the new scheme automatically.
def _get_enc_key(secret_key: str) -> bytes:
    return hashlib.sha256(secret_key.encode()).digest()[:16]  # AES-128 = 16-byte key


def encrypt(secret_key: str, data: str) -> str:
    if data is None:
        return None
    key = _get_enc_key(secret_key)
    iv = _secrets.token_bytes(16)
    padder = padding.PKCS7(128).padder()
    padded = padder.update(data.encode("utf-8")) + padder.finalize()
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(padded) + encryptor.finalize()
    return base64.b64encode(iv + ciphertext).decode()


def decrypt(secret_key: str, data: str) -> str:
    if data is None:
        return None
    key = _get_enc_key(secret_key)
    raw = base64.b64decode(data.encode())
    iv, ciphertext = raw[:16], raw[16:]
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
    decryptor = cipher.decryptor()
    padded = decryptor.update(ciphertext) + decryptor.finalize()
    unpadder = padding.PKCS7(128).unpadder()
    plain = unpadder.update(padded) + unpadder.finalize()
    return plain.decode("utf-8")


# ── User upsert / lookup ───────────────────────────────────────────────
def upsert_gmail_user(secret_key, email, name, picture,
                       access_token, refresh_token, expiry_iso):
    """Create or update a user row after a Google OAuth login."""
    payload = {
        "email": email.lower(),
        "name": name,
        "picture": picture,
        "mode": "user",
        "is_guest": False,
        "google_access_token": encrypt(secret_key, access_token),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if refresh_token:
        # Only overwrite refresh_token if Google actually sent a new one —
        # Google only sends it on first consent, so don't blank it out
        # on subsequent logins.
        payload["google_refresh_token"] = encrypt(secret_key, refresh_token)
    if expiry_iso:
        payload["google_token_expiry"] = expiry_iso

    existing = supabase.table("users").select("id").eq("email", email.lower()).execute()
    if existing.data:
        user_id = existing.data[0]["id"]
        supabase.table("users").update(payload).eq("id", user_id).execute()
    else:
        payload["created_at"] = datetime.now(timezone.utc).isoformat()
        res = supabase.table("users").insert(payload).execute()
        user_id = res.data[0]["id"]
    return get_user_by_id(user_id)


def upsert_imap_user(secret_key, email, name, imap_host, imap_port, imap_password):
    payload = {
        "email": email.lower(),
        "name": name,
        "mode": "imap",
        "is_guest": False,
        "imap_host": imap_host,
        "imap_port": imap_port,
        "imap_password_enc": encrypt(secret_key, imap_password),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    existing = supabase.table("users").select("id").eq("email", email.lower()).execute()
    if existing.data:
        user_id = existing.data[0]["id"]
        supabase.table("users").update(payload).eq("id", user_id).execute()
    else:
        payload["created_at"] = datetime.now(timezone.utc).isoformat()
        res = supabase.table("users").insert(payload).execute()
        user_id = res.data[0]["id"]
    return get_user_by_id(user_id)


def get_user_by_id(user_id):
    res = supabase.table("users").select("*").eq("id", user_id).single().execute()
    return res.data


def get_user_by_email(email):
    res = supabase.table("users").select("*").eq("email", email.lower()).execute()
    return res.data[0] if res.data else None


def get_decrypted_google_tokens(secret_key, user_row):
    """Returns (access_token, refresh_token) decrypted, or (None, None)."""
    if not user_row:
        return None, None
    access = decrypt(secret_key, user_row.get("google_access_token"))
    refresh = decrypt(secret_key, user_row.get("google_refresh_token"))
    return access, refresh


def get_decrypted_imap_password(secret_key, user_row):
    if not user_row:
        return None
    return decrypt(secret_key, user_row.get("imap_password_enc"))


def update_google_access_token(secret_key, user_id, new_access_token, expiry_iso=None):
    """Call this after refreshing an expired Google access token."""
    payload = {
        "google_access_token": encrypt(secret_key, new_access_token),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if expiry_iso:
        payload["google_token_expiry"] = expiry_iso
    supabase.table("users").update(payload).eq("id", user_id).execute()


def upsert_microsoft_user(secret_key, email, name, access_token, refresh_token, expiry_iso):
    """Create or update a user row after a Microsoft OAuth login (Outlook/Hotmail/Live)."""
    payload = {
        "email": email.lower(),
        "name": name,
        "mode": "outlook",
        "is_guest": False,
        "ms_access_token": encrypt(secret_key, access_token),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if refresh_token:
        payload["ms_refresh_token"] = encrypt(secret_key, refresh_token)
    if expiry_iso:
        payload["ms_token_expiry"] = expiry_iso

    existing = supabase.table("users").select("id").eq("email", email.lower()).execute()
    if existing.data:
        user_id = existing.data[0]["id"]
        supabase.table("users").update(payload).eq("id", user_id).execute()
    else:
        payload["created_at"] = datetime.now(timezone.utc).isoformat()
        res = supabase.table("users").insert(payload).execute()
        user_id = res.data[0]["id"]
    return get_user_by_id(user_id)


def get_decrypted_ms_tokens(secret_key, user_row):
    """Returns (access_token, refresh_token) decrypted, or (None, None)."""
    if not user_row:
        return None, None
    access = decrypt(secret_key, user_row.get("ms_access_token"))
    refresh = decrypt(secret_key, user_row.get("ms_refresh_token"))
    return access, refresh


def update_ms_access_token(secret_key, user_id, new_access_token, new_refresh_token=None, expiry_iso=None):
    payload = {
        "ms_access_token": encrypt(secret_key, new_access_token),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if new_refresh_token:
        payload["ms_refresh_token"] = encrypt(secret_key, new_refresh_token)
    if expiry_iso:
        payload["ms_token_expiry"] = expiry_iso
    supabase.table("users").update(payload).eq("id", user_id).execute()


# ── Multi-account linking ───────────────────────────────────────────────
def link_account(owner_id, linked_user_id):
    """Link an additional account (linked_user_id) under the given owner.
    No-op (via unique constraint) if already linked."""
    if owner_id == linked_user_id:
        return  # an account can't be linked to itself
    try:
        supabase.table("linked_accounts").insert({
            "owner_id": owner_id,
            "linked_user_id": linked_user_id,
        }).execute()
    except Exception as e:
        # Unique constraint violation just means it's already linked — fine.
        print(f"[Accounts] link_account: {e}")


def unlink_account(owner_id, linked_user_id):
    supabase.table("linked_accounts").delete() \
        .eq("owner_id", owner_id).eq("linked_user_id", linked_user_id).execute()


def get_linked_account_ids(owner_id):
    """Returns the list of user ids linked under this owner (not including
    the owner itself)."""
    res = supabase.table("linked_accounts").select("linked_user_id").eq("owner_id", owner_id).execute()
    return [row["linked_user_id"] for row in res.data]


def get_all_accounts_for_owner(owner_id):
    """Returns full user rows for the owner account plus everything linked
    under it — i.e. every account this person can switch between."""
    ids = [owner_id] + get_linked_account_ids(owner_id)
    res = supabase.table("users").select(
        "id, email, name, picture, mode"
    ).in_("id", ids).execute()
    return res.data


def is_account_owned_by(owner_id, account_id):
    """True if account_id IS the owner, or is linked under that owner."""
    if account_id == owner_id:
        return True
    return account_id in get_linked_account_ids(owner_id)


# ── Admin dashboard aggregates ──────────────────────────────────────────
# These fetch raw rows and aggregate in Python rather than relying on
# Postgres-side GROUP BY (which PostgREST/supabase-py doesn't expose
# simply) — fine at FYP/small-deployment scale; revisit with a real SQL
# view or RPC function if the row counts ever get large.
def _fetch_all_scan_rows():
    """Single full fetch of scan_history, shared across get_admin_overview,
    get_admin_scan_trend, and get_most_targeted_accounts — these used to
    each independently fetch the ENTIRE table (3x the same full table
    scan on every /admin/stats load). This is what was actually making
    the admin dashboard slow to load; fetching once and passing the
    rows around cuts that to 1 fetch.

    Still a flat full-table fetch (not yet pushed into SQL aggregation),
    which is fine at current scale but won't scale indefinitely — a
    proper fix down the line would move this into a Postgres view/RPC
    that aggregates server-side instead of pulling every row over the
    network. Noting this as a known ceiling, not solving it from scratch
    here."""
    res = supabase.table("scan_history").select("user_id, result, created_at").execute()
    return res.data or []


def get_admin_overview(scans=None):
    users_res = supabase.table("users").select("id, email, mode, is_guest, created_at").execute()
    users = users_res.data or []

    if scans is None:
        scans = _fetch_all_scan_rows()

    mode_counts = {}
    for u in users:
        m = "guest" if u.get("is_guest") else (u.get("mode") or "unknown")
        mode_counts[m] = mode_counts.get(m, 0) + 1

    risk_counts = {"HIGH": 0, "MEDIUM": 0, "LOW": 0, "UNKNOWN": 0}
    category_counts = {}
    for s in scans:
        result = s.get("result") or {}
        level = result.get("risk_level", "UNKNOWN")
        risk_counts[level] = risk_counts.get(level, 0) + 1
        cat = result.get("category", "Unknown")
        category_counts[cat] = category_counts.get(cat, 0) + 1

    now = datetime.now(timezone.utc)
    signups_7d = sum(1 for u in users if u.get("created_at") and _within_days(u["created_at"], now, 7))
    signups_30d = sum(1 for u in users if u.get("created_at") and _within_days(u["created_at"], now, 30))
    scans_7d = sum(1 for s in scans if s.get("created_at") and _within_days(s["created_at"], now, 7))
    scans_30d = sum(1 for s in scans if s.get("created_at") and _within_days(s["created_at"], now, 30))

    return {
        "total_users": len(users),
        "mode_counts": mode_counts,
        "total_scans": len(scans),
        "risk_counts": risk_counts,
        "category_counts": category_counts,
        "signups_7d": signups_7d,
        "signups_30d": signups_30d,
        "scans_7d": scans_7d,
        "scans_30d": scans_30d,
    }


def _within_days(iso_ts, now, days):
    try:
        ts = datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        return (now - ts).days < days
    except Exception:
        return False


def get_recent_users(limit=25):
    res = supabase.table("users").select(
        "id, email, name, mode, is_guest, created_at, is_blocked, blocked_at, blocked_reason"
    ).order("created_at", desc=True).limit(limit).execute()
    users = res.data or []

    # Previously: one separate scan_history query PER user (up to 200
    # round-trips when searching) — the single biggest contributor to a
    # slow admin dashboard load. Now: one query for all their scan rows,
    # counted in Python.
    if users:
        ids = [u["id"] for u in users]
        try:
            counts_res = supabase.table("scan_history").select("user_id").in_("user_id", ids).execute()
            counts = {}
            for row in (counts_res.data or []):
                uid = row.get("user_id")
                counts[uid] = counts.get(uid, 0) + 1
            for u in users:
                u["scan_count"] = counts.get(u["id"], 0)
        except Exception:
            for u in users:
                u["scan_count"] = None
    return users


def get_admin_export_data():
    """Full user list + scan counts + risk breakdown per user, for the
    admin CSV export — not capped at 25 like the dashboard table."""
    users_res = supabase.table("users").select(
        "id, email, name, mode, is_guest, created_at, is_blocked"
    ).order("created_at", desc=True).execute()
    users = users_res.data or []

    scans_res = supabase.table("scan_history").select("user_id, result").execute()
    scans = scans_res.data or []

    per_user = {}
    for s in scans:
        uid = s.get("user_id")
        if not uid:
            continue
        level = (s.get("result") or {}).get("risk_level", "UNKNOWN")
        bucket = per_user.setdefault(uid, {"total": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0})
        bucket["total"] += 1
        if level in bucket:
            bucket[level] += 1

    rows = []
    for u in users:
        b = per_user.get(u["id"], {"total": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0})
        rows.append({
            "email": u["email"], "name": u.get("name"),
            "mode": "guest" if u.get("is_guest") else u.get("mode"),
            "is_blocked": u.get("is_blocked", False),
            "created_at": u.get("created_at"),
            "total_scans": b["total"], "high_risk": b["HIGH"],
            "medium_risk": b["MEDIUM"], "low_risk": b["LOW"],
        })
    return rows


def get_admin_scan_trend(days=30, scans=None):
    """Daily scan counts across ALL users for the last N days — for an
    admin-wide trend chart, distinct from the per-user one already on the
    regular dashboard."""
    rows = scans if scans is not None else _fetch_all_scan_rows()
    now = datetime.now(timezone.utc)
    buckets = {}
    for i in range(days):
        day = (now - timedelta(days=days - 1 - i)).date().isoformat()
        buckets[day] = {"date": day, "total": 0, "high": 0}
    for r in rows:
        ts = r.get("created_at")
        if not ts:
            continue
        try:
            day = datetime.fromisoformat(ts.replace("Z", "+00:00")).date().isoformat()
        except Exception:
            continue
        if day in buckets:
            buckets[day]["total"] += 1
            if (r.get("result") or {}).get("risk_level") == "HIGH":
                buckets[day]["high"] += 1
    return list(buckets.values())


def get_most_targeted_accounts(limit=10, scans=None):
    """How many HIGH-risk emails each of OUR accounts has received —
    NOT the external sender addresses. Showing raw scam-sender addresses
    in an admin view would leak metadata about what's actually arriving
    in a specific user's inbox; this stays at 'which of our accounts is
    most targeted', which the admin can already see in the users list
    anyway, without exposing the content/correspondents of anyone's mail."""
    scans = scans if scans is not None else _fetch_all_scan_rows()
    counts = {}
    for s in scans:
        result = s.get("result") or {}
        if result.get("risk_level") != "HIGH":
            continue
        uid = s.get("user_id")
        if not uid:
            continue
        counts[uid] = counts.get(uid, 0) + 1
    ranked = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:limit]
    if not ranked:
        return []
    ids = [uid for uid, _ in ranked]
    users_res = supabase.table("users").select("id, email").in_("id", ids).execute()
    email_by_id = {u["id"]: u["email"] for u in (users_res.data or [])}
    return [{"email": email_by_id.get(uid, "Unknown account"), "count": c} for uid, c in ranked]


def block_user_account(user_id, reason=None):
    supabase.table("users").update({
        "is_blocked": True,
        "blocked_at": datetime.now(timezone.utc).isoformat(),
        "blocked_reason": reason,
    }).eq("id", user_id).execute()


def unblock_user_account(user_id):
    supabase.table("users").update({
        "is_blocked": False,
        "blocked_at": None,
        "blocked_reason": None,
    }).eq("id", user_id).execute()


def is_user_blocked(user_id):
    res = supabase.table("users").select("is_blocked").eq("id", user_id).execute()
    if not res.data:
        return False
    return bool(res.data[0].get("is_blocked"))


def delete_user_account(user_id):
    """Permanently deletes a user row. scan_history and linked_accounts
    rows referencing this id cascade-delete via their FK constraints."""
    supabase.table("users").delete().eq("id", user_id).execute()


# ── Admin audit log ─────────────────────────────────────────────────────
def log_admin_action(admin_email, action, target_user_id=None, target_email=None, details=None):
    """Fire-and-forget audit entry. Never let a logging failure break the
    admin action itself — swallow errors here, same pattern as
    append_scan_result."""
    try:
        supabase.table("admin_audit_log").insert({
            "admin_email": admin_email,
            "action": action,
            "target_user_id": target_user_id,
            "target_email": target_email,
            "details": details or {},
        }).execute()
    except Exception as e:
        print(f"[AuditLog] Insert error: {e}")


def get_audit_log(limit=100):
    res = supabase.table("admin_audit_log").select("*") \
        .order("created_at", desc=True).limit(limit).execute()
    return res.data or []


# ── Persisted VirusTotal URL cache ──────────────────────────────────────
# Backs up app.py's in-memory _url_cache so results survive Render
# restarts/sleep on the free tier. Keyed by sha256(url) rather than the
# raw URL since URLs are unbounded length and Postgres b-tree primary
# keys want a bounded key.
def get_cached_url_result(url, max_age_hours=24):
    url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()
    try:
        res = supabase.table("url_reputation_cache").select("result, checked_at") \
            .eq("url_hash", url_hash).execute()
        if not res.data:
            return None
        row = res.data[0]
        checked_at = datetime.fromisoformat(row["checked_at"].replace("Z", "+00:00"))
        if (datetime.now(timezone.utc) - checked_at) > timedelta(hours=max_age_hours):
            return None  # stale — let the caller re-check and overwrite
        return row["result"]
    except Exception as e:
        print(f"[VTCache] Read error: {e}")
        return None


def set_cached_url_result(url, result):
    url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()
    try:
        supabase.table("url_reputation_cache").upsert({
            "url_hash": url_hash,
            "url": url,
            "result": result,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception as e:
        print(f"[VTCache] Write error: {e}")


# ── Weekly digest ────────────────────────────────────────────────────────
def get_weekly_digest(user_id, days=7):
    """Summary stats for 'what SentiGuard caught this week', used by the
    dashboard digest card."""
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    res = supabase.table("scan_history").select("result, created_at") \
        .eq("user_id", user_id).gte("created_at", since).execute()
    rows = res.data or []
    counts = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    categories = {}
    for r in rows:
        result = r.get("result") or {}
        level = result.get("risk_level")
        if level in counts:
            counts[level] += 1
        cat = result.get("category")
        if cat:
            categories[cat] = categories.get(cat, 0) + 1
    top_category = max(categories, key=categories.get) if categories else None
    return {
        "period_days": days,
        "total_scanned": len(rows),
        "high_risk": counts["HIGH"],
        "medium_risk": counts["MEDIUM"],
        "low_risk": counts["LOW"],
        "top_category": top_category,
    }


# ── Scan history (replaces load_user_history / save_user_history) ─────
def append_scan_result(user_id, result: dict):
    """Insert one scan result. Mirrors old append_scan_result's de-dupe-by-email_id
    behaviour by deleting any prior row with the same email_id for this user first."""
    email_id = result.get("email_id")
    try:
        if email_id:
            supabase.table("scan_history").delete() \
                .eq("user_id", user_id).eq("email_id", email_id).execute()
        supabase.table("scan_history").insert({
            "user_id": user_id,
            "email_id": email_id,
            "result": result,
        }).execute()
    except Exception as e:
        print(f"[History] Append error: {e}")


def load_user_history(user_id, limit=500):
    try:
        res = supabase.table("scan_history") \
            .select("result, created_at") \
            .eq("user_id", user_id) \
            .order("created_at", desc=True) \
            .limit(limit) \
            .execute()
        history = []
        for row in res.data:
            item = row["result"]
            item.setdefault("ts", row["created_at"])
            history.append(item)
        return history
    except Exception as e:
        print(f"[History] Load error: {e}")
        return []


def clear_user_history(user_id):
    supabase.table("scan_history").delete().eq("user_id", user_id).execute()


def delete_history_items(user_id, email_ids=None, timestamps=None):
    email_ids = email_ids or []
    timestamps = timestamps or []
    removed = 0
    if email_ids:
        res = supabase.table("scan_history").delete() \
            .eq("user_id", user_id).in_("email_id", email_ids).execute()
        removed += len(res.data or [])
    # Timestamps map to created_at on individual rows — fall back lookup if needed
    if timestamps:
        res = supabase.table("scan_history").select("id, created_at") \
            .eq("user_id", user_id).execute()
        ids_to_delete = [r["id"] for r in res.data if r["created_at"] in timestamps]
        if ids_to_delete:
            res2 = supabase.table("scan_history").delete().in_("id", ids_to_delete).execute()
            removed += len(res2.data or [])
    return removed
