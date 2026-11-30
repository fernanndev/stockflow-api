"""The public demonstration (DEMO_MODE=true): anyone can try the system with made-up data.

The demo server wipes everything every night (deploy/demo-reset.sh). While it is up, a few
actions are blocked so nobody can lock others out, fill the disk or create real stores there.
"""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.config import settings

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def is_blocked_in_demo(method: str, path: str) -> bool:
    """True for the changes the demo does not allow."""
    method = method.upper()

    if method in SAFE_METHODS:
        return False

    path = path.rstrip("/")

    return (
        # a visitor must not be able to change the password of the shared demo user
        path == "/auth/change-password"
        # photos and logos: they would stay visible for everybody until the next wipe
        or path.endswith("/image")
        or path == "/store/logo"
        # the demo has a single store, and there is no user management
        or (path == "/stores" and method == "POST")
        or path.startswith("/users")
    )


def add_demo_guard(app: FastAPI) -> None:
    @app.middleware("http")
    async def demo_guard(request: Request, call_next):
        # read on every request, so it only does something while DEMO_MODE is on
        if settings.demo_mode and is_blocked_in_demo(request.method, request.url.path):
            return JSONResponse(
                status_code=403,
                content={"detail": "This action is not available in the demo."},
            )

        return await call_next(request)
