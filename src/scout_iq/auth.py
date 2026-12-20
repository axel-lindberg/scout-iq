"""Supabase sign-in for the per-user endpoints, and the usage events behind the resume numbers.

The browser signs in with supabase-js and sends its access token (a JWT) as `Authorization: Bearer`.
The API checks the token's signature against the project's public keys (JWKS, cached), so it needs no
secret: only SUPABASE_URL and the anon key, both public by design.

Events are written with the user's own token through Supabase's REST API, and row-level security
only lets a user insert rows for themselves (supabase/migrations/). The service_role key is never used.
"""

from __future__ import annotations

import json
import logging
import urllib.request
from dataclasses import dataclass

import jwt

log = logging.getLogger("scout_iq.auth")


class AuthError(Exception):
    """A missing, expired or forged token."""


@dataclass
class User:
    id: str
    email: str | None
    token: str


class SupabaseAuth:
    def __init__(self, url: str, anon_key: str, jwks_client: object | None = None,
                 post: object | None = None):
        """jwks_client: anything with get_signing_key_from_jwt(token).key (tests pass a fake).
        post: (url, headers, body bytes) -> None, for events (default: urllib, 5 s timeout)."""
        self.url = url.rstrip("/")
        self.anon_key = anon_key
        self.issuer = f"{self.url}/auth/v1"
        self.jwks = jwks_client or jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json",
                                                   cache_keys=True, lifespan=3600)
        self.post = post or _post

    def verify(self, authorization: str | None) -> User:
        """The user behind an `Authorization: Bearer <token>` header, or AuthError."""
        if not authorization or not authorization.lower().startswith("bearer "):
            raise AuthError("Sign in to use this.")
        token = authorization.split(" ", 1)[1].strip()
        try:
            key = self.jwks.get_signing_key_from_jwt(token).key
            claims = jwt.decode(token, key, algorithms=["ES256", "RS256", "EdDSA"], audience="authenticated",
                                issuer=self.issuer, options={"require": ["exp", "sub"]})
        except jwt.ExpiredSignatureError as e:
            raise AuthError("Your sign-in has expired. Sign in again.") from e
        except Exception as e:   # bad signature, wrong issuer/audience, unknown key, JWKS unreachable...
            raise AuthError("Your sign-in isn't valid. Sign in again.") from e
        return User(id=claims["sub"], email=claims.get("email"), token=token)

    def log_event(self, user: User, kind: str, gameweek: int | None = None, source: str | None = None) -> None:
        """Insert one row into public.events as this user. Never raises: usage numbers aren't worth
        failing a request for."""
        body = json.dumps({"user_id": user.id, "kind": kind, "gameweek": gameweek, "source": source}).encode()
        headers = {"apikey": self.anon_key, "Authorization": f"Bearer {user.token}",
                   "Content-Type": "application/json", "Prefer": "return=minimal"}
        try:
            self.post(f"{self.url}/rest/v1/events", headers, body)
        except Exception as e:
            log.warning("couldn't log a %s event: %s", kind, e)


def _post(url: str, headers: dict, body: bytes) -> None:
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=5) as resp:
        resp.read()


def from_env() -> SupabaseAuth | None:
    """SupabaseAuth from SUPABASE_URL + SUPABASE_ANON_KEY, or None (sign-in off: local development)."""
    import os
    url, key = os.getenv("SUPABASE_URL", "").strip(), os.getenv("SUPABASE_ANON_KEY", "").strip()
    return SupabaseAuth(url, key) if url and key else None


class RateLimiter:
    """At most `limit` calls per `window` seconds per key (a sliding window, in memory).

    Per instance: with Cloud Run's 2 instances a user could get up to twice the limit, which is fine
    for its purpose (stopping a script from hammering team analysis and, through it, FPL's API).
    """

    def __init__(self, limit: int = 60, window: float = 60.0, clock=None):
        import threading
        import time
        from collections import deque
        self.limit, self.window = limit, window
        self.clock = clock or time.monotonic
        self.calls: dict[str, deque] = {}
        self.lock = threading.Lock()
        self._deque = deque

    def hit(self, key: str) -> float | None:
        """Record a call; None if allowed, else seconds until the next one would be."""
        now = self.clock()
        with self.lock:
            q = self.calls.setdefault(key, self._deque())
            while q and q[0] <= now - self.window:
                q.popleft()
            if len(q) >= self.limit:
                return q[0] + self.window - now
            q.append(now)
            if len(self.calls) > 10_000:          # forget idle users so memory stays bounded
                for k in [k for k, v in self.calls.items() if not v or v[-1] <= now - self.window]:
                    del self.calls[k]
            return None
