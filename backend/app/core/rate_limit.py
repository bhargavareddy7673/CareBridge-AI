import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter for single-node abuse protection."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please wait before retrying.",
                )
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=40, window_seconds=60)
upload_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
live_analyzer_limiter = SlidingWindowRateLimiter(max_requests=20, window_seconds=60)


def rate_limit_auth(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    auth_rate_limiter.check(f"auth:{client_ip}")


def rate_limit_upload(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    upload_rate_limiter.check(f"upload:{client_ip}")


def rate_limit_live_analyzer(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    live_analyzer_limiter.check(f"live_analyzer:{client_ip}")
