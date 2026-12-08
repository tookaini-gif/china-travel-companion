"""Independent account tests; no model key, map key, or travel API changes."""
import hashlib
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import auth


class AccountTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.database = str(Path(self.temp.name) / "accounts.sqlite3")
        self.environment = patch.dict(os.environ, {
            "TRIPSTEP_AUTH_DB": self.database,
            "TRIPSTEP_AUTH_COOKIE_SECURE": "false",
            "TRIPSTEP_AUTH_ORIGINS": "",
        })
        self.environment.start()
        auth._attempts.clear()
        app = FastAPI()
        # Match the existing app's CORS; account guards must still hold.
        app.add_middleware(CORSMiddleware, allow_origins=["*"],
                           allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
        app.include_router(auth.router)
        self.client = TestClient(app, base_url="http://localhost")
        self.credentials = {"email": "Traveler@Example.com", "password": "correct-password-123", "display_name": "旅行者"}

    def tearDown(self):
        self.client.close()
        self.environment.stop()
        self.temp.cleanup()
        auth._attempts.clear()

    def register(self, **changes):
        return self.client.post("/api/auth/register", json={**self.credentials, **changes})

    def test_register_login_logout_and_password_hash(self):
        self.assertEqual(self.client.get("/api/auth/me").json(), {"user": None})
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["user"]["email"], "traveler@example.com")
        self.assertNotIn("password", str(response.json()))
        self.assertIn("HttpOnly", response.headers["set-cookie"])
        self.assertIn("SameSite=lax", response.headers["set-cookie"])
        self.assertEqual(response.headers["cache-control"], "no-store")
        first_token = self.client.cookies.get(auth.COOKIE)
        with closing(sqlite3.connect(self.database)) as connection, connection:
            stored = connection.execute("SELECT password_hash FROM users").fetchone()[0]
            session = connection.execute("SELECT token_hash FROM sessions").fetchone()[0]
        self.assertTrue(stored.startswith("pbkdf2_sha256$600000$"))
        self.assertNotIn(self.credentials["password"], stored)
        self.assertNotEqual(first_token, session)
        self.assertEqual(hashlib.sha256(first_token.encode()).hexdigest(), session)
        self.assertTrue(auth._password_matches(self.credentials["password"], stored))
        self.assertEqual(self.client.get("/api/auth/me").json()["user"]["display_name"], "旅行者")
        # Signing in rotates the session and revokes its predecessor.
        response = self.client.post("/api/auth/login", json=self.credentials)
        self.assertEqual(response.status_code, 200)
        second_token = self.client.cookies.get(auth.COOKIE)
        self.assertNotEqual(first_token, second_token)
        with closing(sqlite3.connect(self.database)) as connection, connection:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 1)
        self.assertEqual(self.client.post("/api/auth/logout").json(), {"user": None})
        self.assertEqual(self.client.get("/api/auth/me").json(), {"user": None})
        self.client.cookies.set(auth.COOKIE, second_token)
        self.assertEqual(self.client.get("/api/auth/me").json(), {"user": None})

    def test_duplicate_email_is_normalized_and_invalid_login_is_generic(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.register(email=" traveler@example.com ").json()["detail"], "email_in_use")
        for email in ("traveler@example.com", "unknown@example.com"):
            response = self.client.post("/api/auth/login", json={"email": email, "password": "wrong-password"})
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json(), {"detail": "invalid_credentials"})

    def test_passwords_have_independent_salts(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.register(email="other@example.com").status_code, 201)
        with closing(sqlite3.connect(self.database)) as connection, connection:
            hashes = connection.execute("SELECT password_hash FROM users").fetchall()
        self.assertNotEqual(hashes[0][0], hashes[1][0])

    def test_registration_validation(self):
        for changes, expected in [({"email":"not-an-email"}, "invalid_email"),
                                  ({"password":"short"}, "password_too_short"),
                                  ({"password":"x"*129}, "password_too_long"),
                                  ({"display_name":"   "}, "invalid_display_name")]:
            with self.subTest(expected=expected):
                response = self.register(**changes)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["detail"], expected)
        self.assertEqual(self.client.post("/api/auth/register", content="[]", headers={"content-type":"application/json"}).json()["detail"], "invalid_request")
        self.assertEqual(self.client.post("/api/auth/register", content="x"*8200, headers={"content-type":"application/json"}).status_code, 413)
        self.assertEqual(self.client.post("/api/auth/register", content="email=a").status_code, 415)

    def test_expired_or_forged_session_is_anonymous(self):
        self.register()
        with closing(sqlite3.connect(self.database)) as connection, connection:
            connection.execute("UPDATE sessions SET expires_at = 0")
        self.assertEqual(self.client.get("/api/auth/me").json(), {"user": None})
        self.assertIn("Max-Age=0", self.client.get("/api/auth/me", headers={"cookie":auth.COOKIE+"=forged"}).headers["set-cookie"])

    def test_cross_origin_requests_cannot_read_or_mutate_accounts(self):
        self.register()
        for method, endpoint in [("GET","me"),("POST","logout"),("POST","login"),("POST","register")]:
            for headers in ({"origin":"https://evil.example"}, {"sec-fetch-site":"cross-site"}, {"origin":"null"}):
                with self.subTest(method=method, endpoint=endpoint, headers=headers):
                    response = self.client.request(method, "/api/auth/"+endpoint, headers=headers, json=self.credentials)
                    self.assertEqual(response.status_code, 403)
                    self.assertEqual(response.json()["detail"], "cross_origin_request")
        self.assertIsNotNone(self.client.get("/api/auth/me", headers={"origin":"http://localhost"}).json()["user"])

    def test_explicit_development_origin_and_secure_public_cookie(self):
        os.environ["TRIPSTEP_AUTH_ORIGINS"] = "http://localhost:5178"
        response = self.client.get("/api/auth/me", headers={"origin":"http://localhost:5178"})
        self.assertEqual(response.status_code, 200)
        os.environ.pop("TRIPSTEP_AUTH_COOKIE_SECURE")
        with TestClient(self.client.app, base_url="https://tripstep.example") as secure_client:
            response = secure_client.post("/api/auth/register", json=self.credentials)
            self.assertIn("Secure", response.headers["set-cookie"])
            self.assertIsNotNone(secure_client.get("/api/auth/me").json()["user"])

    def test_login_throttle_returns_retry_after(self):
        with patch.dict(auth._RATE_LIMITS, {"login":(1,60)}):
            for expected in (401,429):
                response = self.client.post("/api/auth/login", json=self.credentials)
                self.assertEqual(response.status_code, expected)
            self.assertEqual(response.json()["detail"], "rate_limited")
            self.assertGreater(int(response.headers["retry-after"]), 0)


if __name__ == "__main__":
    unittest.main()
