"""
Shared pytest fixtures. Sets dummy env vars BEFORE any test module
imports app.py — app.py reads several os.environ[...] (no .get
fallback) at import time and will raise KeyError otherwise. These are
fake values; no test in this suite should make a real call to Google,
VirusTotal, or Supabase.
"""
import os

os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest")
os.environ.setdefault("GOOGLE_CLIENT_ID", "dummy-client-id")
os.environ.setdefault("GOOGLE_CLIENT_SECRET", "dummy-client-secret")
os.environ.setdefault("VIRUSTOTAL_API_KEY", "dummy-vt-key")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "dummy-service-role-key")
os.environ.setdefault("FRONTEND_URL", "http://localhost:3000")
