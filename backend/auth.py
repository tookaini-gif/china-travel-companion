"""Optional TripStep accounts, isolated from the existing travel endpoints.

Only password hashes and hashed session tokens are persisted. Configure
TRIPSTEP_AUTH_DB to a durable writable disk for production account storage.
"""
from collections import OrderedDict, deque
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

COOKIE = "tripstep_session"
SESSION_SECONDS = 7 * 24 * 60 * 60
PASSWORD_ITERATIONS = 600_000
MAX_BODY_BYTES = 8192
_DUMMY_HASH = "pbkdf2_sha256$600000$" + "00" * 16 + "$" + "00" * 32
_attempts = OrderedDict()
_attempt_lock = threading.Lock()
_RATE_LIMITS = {"login": (20, 900), "login_email": (8, 900), "register": (5, 900)}


def _secure_cookie(request):
    configured = os.getenv("TRIPSTEP_AUTH_COOKIE_SECURE")
    if configured is not None:
        return configured.strip().lower() not in {"0", "false", "no"}
    # Render may terminate TLS before the app; a public host still needs Secure.
    return request.url.scheme == "https" or request.url.hostname not in {
        "localhost", "127.0.0.1", "::1"
    }


def _guard_origin(request: Request):
    # The host app has permissive travel CORS; protect sensitive GET /me too.
    if request.headers.get("sec-fetch-site", "").lower() == "cross-site":
        raise HTTPException(403, detail="cross_origin_request")
    origin = request.headers.get("origin")
    if not origin:
        return
    try:
        parsed = urlsplit(origin)
        request_host = request.url.netloc.lower()
        same_host = parsed.netloc.lower() == request_host
        schemes = {request.url.scheme}
        if _secure_cookie(request):
            schemes.add("https")
        same_origin = (
            same_host and parsed.scheme in schemes
            and parsed.path in {"", "/"} and not parsed.query and not parsed.fragment
            and parsed.username is None and parsed.password is None
        )
    except ValueError:
        same_origin = False
    allowed = {item.strip().rstrip("/") for item in os.getenv("TRIPSTEP_AUTH_ORIGINS", "").split(",") if item.strip()}
    if not same_origin and origin.rstrip("/") not in allowed:
        raise HTTPException(403, detail="cross_origin_request")


router = APIRouter(prefix="/api/auth", tags=["accounts"], dependencies=[Depends(_guard_origin)])


def _rate_limit(kind, identifier):
    limit, window = _RATE_LIMITS[kind]
    key = (kind, identifier)
    now = time.monotonic()
    with _attempt_lock:
        attempts = _attempts.setdefault(key, deque())
        while attempts and attempts[0] <= now - window:
            attempts.popleft()
        _attempts.move_to_end(key)
        if len(attempts) >= limit:
            retry = max(1, int(window - (now - attempts[0])) + 1)
            raise HTTPException(429, detail="rate_limited", headers={"Retry-After": str(retry)})
        attempts.append(now)
        while len(_attempts) > 10_000:
            _attempts.popitem(last=False)


def _limit_request(request, kind, email=None):
    # Do not trust a client-supplied X-Forwarded-For header for the rate key.
    _rate_limit(kind, request.client.host if request.client else "unknown")
    if kind == "login" and email:
        _rate_limit("login_email", hashlib.sha256(email.encode()).hexdigest())


@contextmanager
def _database():
    database_path = Path(os.getenv("TRIPSTEP_AUTH_DB") or Path(__file__).resolve().parents[1] / "data" / "tripstep-auth.sqlite3")
    connection = None
    try:
        database_path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        with connection:
            connection.execute("""CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL, password_hash TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )""")
            connection.execute("""CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            )""")
            connection.execute("CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at)")
        yield connection
    except (sqlite3.Error, OSError):
        raise HTTPException(503, detail="auth_unavailable") from None
    finally:
        if connection is not None:
            connection.close()


def _password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS)
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt.hex()}${digest.hex()}"


def _password_matches(password, encoded):
    algorithm, iterations, salt, expected = encoded.split("$")
    if algorithm != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), int(iterations))
    return hmac.compare_digest(digest.hex(), expected)


def _token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _public_user(row):
    return {"id": row["id"], "email": row["email"], "display_name": row["display_name"]}


def _set_session(connection, request, response, user_id):
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    with connection:
        connection.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
        old_token = request.cookies.get(COOKIE)
        if old_token:
            connection.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(old_token),))
        connection.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                           (_token_hash(token), user_id, now + SESSION_SECONDS))
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                        secure=_secure_cookie(request), samesite="lax", path="/")
    response.headers["Cache-Control"] = "no-store"


def _clear_session_cookie(request, response):
    response.delete_cookie(COOKIE, path="/", httponly=True,
                           secure=_secure_cookie(request), samesite="lax")
    response.headers["Cache-Control"] = "no-store"


async def _json_body(request):
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise HTTPException(415, detail="invalid_request")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_BODY_BYTES:
            raise HTTPException(413, detail="invalid_request")
    try:
        value = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(400, detail="invalid_request") from None
    if not isinstance(value, dict):
        raise HTTPException(400, detail="invalid_request")
    return value


def _credentials(data, registering=False):
    email, password = data.get("email"), data.get("password")
    if not isinstance(email, str) or not isinstance(password, str):
        raise HTTPException(400, detail="invalid_request")
    email = email.strip().lower()
    if len(email) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", email):
        raise HTTPException(400, detail="invalid_email")
    if len(password) > 128:
        raise HTTPException(400, detail="password_too_long")
    if registering and len(password) < 10:
        raise HTTPException(400, detail="password_too_short")
    return email, password


def _register(data, request, response):
    email, password = _credentials(data, registering=True)
    _limit_request(request, "register")
    display_name = data.get("display_name")
    if not isinstance(display_name, str):
        raise HTTPException(400, detail="invalid_display_name")
    display_name = display_name.strip()
    if not 1 <= len(display_name) <= 60 or any(ord(char) < 32 for char in display_name):
        raise HTTPException(400, detail="invalid_display_name")
    encoded = _password_hash(password)
    user = {"id": secrets.token_hex(16), "email": email, "display_name": display_name}
    with _database() as connection:
        try:
            with connection:
                connection.execute("INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                                   (user["id"], email, display_name, encoded, int(time.time())))
        except sqlite3.IntegrityError:
            raise HTTPException(409, detail="email_in_use") from None
        _set_session(connection, request, response, user["id"])
    return {"user": user}


@router.post("/register", status_code=201)
async def register(request: Request, response: Response):
    return await run_in_threadpool(_register, await _json_body(request), request, response)


def _login(data, request, response):
    email, password = _credentials(data)
    _limit_request(request, "login", email)
    with _database() as connection:
        user = connection.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        matches = _password_matches(password, user["password_hash"] if user else _DUMMY_HASH)
        if not matches or user is None:
            raise HTTPException(401, detail="invalid_credentials")
        _set_session(connection, request, response, user["id"])
        return {"user": _public_user(user)}


@router.post("/login")
async def login(request: Request, response: Response):
    return await run_in_threadpool(_login, await _json_body(request), request, response)


@router.get("/me")
def me(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    token = request.cookies.get(COOKIE)
    if not token:
        return {"user": None}
    with _database() as connection:
        user = connection.execute("""SELECT users.id, users.email, users.display_name
            FROM sessions JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ? AND sessions.expires_at > ?""",
            (_token_hash(token), int(time.time()))).fetchone()
        if user is None:
            with connection:
                connection.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
            _clear_session_cookie(request, response)
            return {"user": None}
        return {"user": _public_user(user)}


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        with _database() as connection:
            with connection:
                connection.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
    _clear_session_cookie(request, response)
    return {"user": None}
