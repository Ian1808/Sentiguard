"""
Tests for the CSRF protection in app.py — this is the exact area that
broke in production (see conversation history: cross-domain cookie
couldn't be read by frontend JS). These tests exercise the real Flask
app + real before_request hooks, using /auth/guest as the POST target
since it's the one state-changing route that touches no external
service (no Supabase, no Google/MS API) — safe to call for real in CI.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as flask_app_module  # noqa: E402

app = flask_app_module.app
app.config["TESTING"] = True


def get_csrf_token(client):
    r = client.get("/auth/csrf-token")
    assert r.status_code == 200
    return r.get_json()["csrf_token"]


class TestCsrfProtection:
    def test_get_requests_are_exempt(self):
        client = app.test_client()
        r = client.get("/health")
        assert r.status_code != 403

    def test_post_without_token_is_rejected(self):
        client = app.test_client()
        r = client.post("/auth/guest")
        assert r.status_code == 403
        assert r.get_json()["error"] == "csrf_failed"

    def test_post_with_valid_token_succeeds(self):
        client = app.test_client()
        token = get_csrf_token(client)
        r = client.post("/auth/guest", headers={"X-CSRF-Token": token})
        assert r.status_code == 200
        assert r.get_json()["success"] is True

    def test_post_with_wrong_token_is_rejected(self):
        client = app.test_client()
        get_csrf_token(client)  # establishes a real session-bound token
        r = client.post("/auth/guest", headers={"X-CSRF-Token": "completely-wrong-token"})
        assert r.status_code == 403

    def test_token_is_session_bound_not_global(self):
        # Two separate clients (= two separate sessions/cookies) must not
        # be able to use each other's token — that would defeat the
        # entire point of double-submit.
        client_a = app.test_client()
        client_b = app.test_client()
        token_a = get_csrf_token(client_a)
        r = client_b.post("/auth/guest", headers={"X-CSRF-Token": token_a})
        assert r.status_code == 403

    def test_csrf_token_endpoint_returns_same_token_on_repeat_calls(self):
        # The token should be stable across requests within the same
        # session, not regenerated every time (that would make the
        # frontend's in-memory token go stale immediately after fetch).
        client = app.test_client()
        first = get_csrf_token(client)
        second = get_csrf_token(client)
        assert first == second
