"""Supabase sign-in on /api/team/analyze: tokens signed with a key made here, no network."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from scout_iq.api import create_app  # noqa: E402
from scout_iq.auth import AuthError, SupabaseAuth, from_env  # noqa: E402
from scout_iq.tools import ScoutTools  # noqa: E402
from team_data import upcoming  # noqa: E402

URL = "https://abc.supabase.co"
KEY = ec.generate_private_key(ec.SECP256R1())
OTHER = ec.generate_private_key(ec.SECP256R1())


class FakeJwks:
    def get_signing_key_from_jwt(self, token):
        return SimpleNamespace(key=KEY.public_key())


def token(key=KEY, **claims):
    base = {"sub": "user-1", "email": "a@example.com", "aud": "authenticated",
            "iss": f"{URL}/auth/v1", "exp": int(time.time()) + 3600}
    return jwt.encode({**base, **claims}, key, algorithm="ES256")


def _auth(posts=None):
    def post(url, headers, body):
        if posts is None:
            raise OSError("offline")
        posts.append((url, headers, json.loads(body)))
    return SupabaseAuth(URL, "anon-key", jwks_client=FakeJwks(), post=post)


def test_verify_accepts_a_good_token():
    u = _auth().verify(f"Bearer {token()}")
    assert (u.id, u.email) == ("user-1", "a@example.com")


@pytest.mark.parametrize("header, message", [
    (None, "Sign in"),
    ("Basic abc", "Sign in"),
    (f"Bearer {token(exp=int(time.time()) - 10)}", "expired"),
    (f"Bearer {token(key=OTHER)}", "isn't valid"),                  # forged
    (f"Bearer {token(aud='anon')}", "isn't valid"),
    (f"Bearer {token(iss='https://evil.supabase.co/auth/v1')}", "isn't valid"),
    ("Bearer not-a-jwt", "isn't valid"),
])
def test_verify_rejects(header, message):
    with pytest.raises(AuthError, match=message):
        _auth().verify(header)


def test_hs256_token_with_the_public_key_as_secret_is_rejected():
    """The classic algorithm-confusion attack: only asymmetric algorithms are accepted."""
    forged = jwt.encode({"sub": "x", "aud": "authenticated", "iss": f"{URL}/auth/v1",
                         "exp": int(time.time()) + 60}, "a-shared-secret-that-is-32-bytes!", algorithm="HS256")
    with pytest.raises(AuthError):
        _auth().verify(f"Bearer {forged}")


def _client(auth):
    up, ids = upcoming()
    return TestClient(create_app(up, ScoutTools(up), None, auth=auth)), ids


def test_team_analysis_needs_sign_in_and_logs_an_event():
    posts = []
    c, ids = _client(_auth(posts))
    body = {"player_ids": ids}
    r = c.post("/api/team/analyze", json=body)
    assert r.status_code == 401 and r.json()["detail"] == "Sign in to use this."
    assert r.headers["www-authenticate"] == "Bearer"
    assert c.post("/api/team/analyze", json=body, headers={"Authorization": f"Bearer {token(key=OTHER)}"}).status_code == 401
    assert posts == []
    r = c.post("/api/team/analyze", json=body, headers={"Authorization": f"Bearer {token()}"})
    assert r.status_code == 200
    url, headers, event = posts[0]
    assert url == f"{URL}/rest/v1/events"
    assert headers["apikey"] == "anon-key"
    assert headers["Authorization"].startswith("Bearer ey")       # the user's own token, not a secret key
    assert event == {"user_id": "user-1", "kind": "team_analysis", "gameweek": 11, "source": "manual"}


def test_other_endpoints_stay_open_and_a_failed_event_doesnt_fail_the_request():
    c, ids = _client(_auth(None))    # every event POST raises
    assert c.get("/api/predictions").status_code == 200
    assert c.get("/api/players").status_code == 200
    r = c.post("/api/team/analyze", json={"player_ids": ids}, headers={"Authorization": f"Bearer {token()}"})
    assert r.status_code == 200


def test_without_supabase_settings_sign_in_is_off(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    assert from_env() is None
    c, ids = _client(None)
    assert c.post("/api/team/analyze", json={"player_ids": ids}).status_code == 200
    monkeypatch.setenv("SUPABASE_URL", URL + "/")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "k")
    a = from_env()
    assert a is not None and a.issuer == f"{URL}/auth/v1"


def test_rate_limiter_sliding_window():
    from scout_iq.auth import RateLimiter
    t = [0.0]
    r = RateLimiter(limit=2, window=60, clock=lambda: t[0])
    assert r.hit("a") is None and r.hit("a") is None
    assert r.hit("a") == 60.0                     # third within the minute: wait for the first to expire
    assert r.hit("b") is None                     # per user
    t[0] = 30.0
    assert r.hit("a") == 30.0
    t[0] = 60.0
    assert r.hit("a") is None                     # the first call has left the window


def test_team_analysis_is_rate_limited_per_user():
    from scout_iq.auth import RateLimiter
    up, ids = upcoming()
    c = TestClient(create_app(up, ScoutTools(up), None, auth=_auth([]), team_limit=RateLimiter(limit=2, window=60)))
    h = {"Authorization": f"Bearer {token()}"}
    assert [c.post("/api/team/analyze", json={"player_ids": ids}, headers=h).status_code for _ in range(2)] == [200, 200]
    r = c.post("/api/team/analyze", json={"player_ids": ids}, headers=h)
    assert r.status_code == 429 and int(r.headers["retry-after"]) >= 1
    other = {"Authorization": f"Bearer {token(sub='user-2')}"}
    assert c.post("/api/team/analyze", json={"player_ids": ids}, headers=other).status_code == 200
