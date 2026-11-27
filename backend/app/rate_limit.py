"""A small in-memory rate limiter for sign-in, to stop password guessing.

Each IP address gets LOGIN_RATE_LIMIT_PER_MINUTE attempts in any 60 seconds (default 10).
In-memory is fine for one API process (our setup). With several servers, move this to Redis.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from .config import get_settings

WINDOW_SECONDS = 60


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, limit: int) -> None:
        if limit <= 0:  # 0 turns the limit off
            return
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] >= WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= limit:
                retry = int(WINDOW_SECONDS - (now - hits[0])) + 1
                raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                                    "Too many sign-in attempts. Please wait a minute and try again.",
                                    headers={"Retry-After": str(retry)})
            hits.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter()


def limit_login(request: Request) -> None:
    """FastAPI dependency for /auth/login and /auth/register."""
    ip = request.client.host if request.client else "unknown"
    login_limiter.check(f"login:{ip}", get_settings().login_rate_limit_per_minute)
