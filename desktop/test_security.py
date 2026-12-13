"""
Security & Backend Regression Test Suite for desktop/app.py and desktop/compendium_updater.py.
Tests: session token auth, Host/Origin DNS-rebinding & CSRF defenses, SSRF URL allowlist,
zip-bomb cap, Discord webhook validation, Windows reserved filename sanitization,
oversized request rejection (413), corrupt actor JSON resilience, and security headers.
"""

from __future__ import annotations

import http.client
import json
import sys
import tempfile
import threading
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import app as desktop_app
import compendium_updater as updater_mod


class DesktopSecurityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.data_dir = Path(self.tmp.name) / "data"
        self.store = desktop_app.FoundryDataStore(self.data_dir)
        self.updater = updater_mod.CompendiumUpdater(self.data_dir)
        self.token = "test_secret_token_256bit_abc123"
        self.port = desktop_app.find_free_port()
        self.expected_host = f"127.0.0.1:{self.port}"
        raw_html = b"<html><head><title>Test</title></head><body>OK</body></html>"
        self.html = desktop_app.inject_session_token(raw_html, self.token)
        self.server = desktop_app.ThreadingHTTPServer(
            ("127.0.0.1", self.port),
            desktop_app.make_handler(self.html, self.store, self.updater, self.expected_host, self.token),
        )
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def _req(self, method: str, path: str, headers: dict | None = None, body: bytes | None = None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        hdrs = {"Host": self.expected_host}
        if headers:
            hdrs.update(headers)
        conn.request(method, path, body=body, headers=hdrs)
        resp = conn.getresponse()
        data = resp.read()
        resp_headers = dict(resp.getheaders())
        conn.close()
        return resp.status, resp_headers, data

    def test_root_injects_token_and_security_headers(self) -> None:
        status, hdrs, data = self._req("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(self.token.encode(), data)
        lower_hdrs = {k.lower(): v for k, v in hdrs.items()}
        self.assertEqual(lower_hdrs.get("x-content-type-options"), "nosniff")
        self.assertEqual(lower_hdrs.get("x-frame-options"), "DENY")
        self.assertIn("default-src 'self'", lower_hdrs.get("content-security-policy", ""))

    def test_api_requires_valid_session_token(self) -> None:
        status_no_tok, _, _ = self._req("GET", "/api/status")
        self.assertEqual(status_no_tok, 401)
        status_bad_tok, _, _ = self._req("GET", "/api/status", {"X-Foundry-Token": "wrong"})
        self.assertEqual(status_bad_tok, 401)
        status_ok, _, data = self._req("GET", "/api/status", {"X-Foundry-Token": self.token})
        self.assertEqual(status_ok, 200)
        self.assertTrue(json.loads(data)["desktop"])

    def test_blocks_dns_rebinding_and_cross_origin_csrf(self) -> None:
        status_host, _, _ = self._req("GET", "/api/status", {"Host": "evil.com", "X-Foundry-Token": self.token})
        self.assertEqual(status_host, 403)
        status_origin, _, _ = self._req(
            "POST",
            "/api/open-data-folder",
            {"Origin": "https://evil.example", "X-Foundry-Token": self.token},
        )
        self.assertEqual(status_origin, 403)

    def test_dead_get_update_route_removed(self) -> None:
        status, _, _ = self._req("GET", "/api/compendium/update", {"X-Foundry-Token": self.token})
        self.assertEqual(status, 404)

    def test_oversized_request_rejected_413(self) -> None:
        status, _, _ = self._req(
            "PUT",
            "/api/actors/test",
            {"X-Foundry-Token": self.token, "Content-Length": str(desktop_app.MAX_REQUEST_BYTES + 10)},
        )
        self.assertEqual(status, 413)

    def test_corrupt_actor_json_returns_404_not_500(self) -> None:
        (self.store.actors_dir / "broken.json").write_text("{not valid json", encoding="utf-8")
        status, _, _ = self._req("GET", "/api/actors/broken", {"X-Foundry-Token": self.token})
        self.assertEqual(status, 404)

    def test_github_url_allowlist_blocks_ssrf(self) -> None:
        # Valid official URLs pass
        updater_mod.validate_github_url("https://api.github.com/repos/5etools-mirror-3/5etools-src/releases/latest")
        updater_mod.validate_github_url("https://github.com/5etools-mirror-3/5etools-src/releases/download/v2.41.4/5etools-v2.41.4.zip")
        updater_mod.validate_github_url("https://objects.githubusercontent.com/github-production-release-asset-123/file.zip")

        # Malicious / SSRF URLs blocked
        for bad in [
            "file:///C:/Windows/win.ini",
            "http://127.0.0.1:8080/secret",
            "http://github.com/5etools-mirror-3/5etools-src/releases/latest",
            "https://evil.com/5etools.zip",
            "https://github.com/attacker/repo/releases/download/v1/bad.zip",
            "https://user:pass@github.com/5etools-mirror-3/5etools-src/releases/latest",
        ]:
            with self.assertRaises(ValueError, msg=f"Should block {bad}"):
                updater_mod.validate_github_url(bad)

    def test_discord_webhook_validation(self) -> None:
        valid = "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-"
        self.assertTrue(desktop_app.validate_discord_webhook(valid))
        for bad in [
            "http://discord.com/api/webhooks/123456789012345678/abc",
            "https://discord.com/api/webhooks/../../users/@me",
            "https://evil.com/api/webhooks/123456789012345678/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "https://discord.com/api/webhooks/notanumber/short",
        ]:
            self.assertFalse(desktop_app.validate_discord_webhook(bad), f"Should reject {bad}")

        status, _, _ = self._req(
            "PUT",
            "/api/settings",
            {"X-Foundry-Token": self.token, "Content-Type": "application/json"},
            body=json.dumps({"discordWebhookUrl": "https://evil.com/steal"}).encode(),
        )
        self.assertEqual(status, 400)

    def test_sanitize_reserved_names_and_traversal(self) -> None:
        self.assertNotEqual(desktop_app.sanitize_id("CON").upper(), "CON")
        self.assertNotEqual(desktop_app.sanitize_id("../../etc/passwd"), "../../etc/passwd")
        self.assertNotIn("..", desktop_app.sanitize_filename("..\\..\\evil.json"))
        self.assertTrue(desktop_app.sanitize_filename("CON.json").startswith("hb_"))

    def test_zip_bomb_protection(self) -> None:
        bomb = Path(self.tmp.name) / "bomb.zip"
        with zipfile.ZipFile(bomb, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            # 30 MB of spaces compresses to ~30 KB, exceeding MAX_ZIP_MEMBER_BYTES (25 MB)
            zf.writestr("data/items.json", '{"item": [' + (" " * (26 * 1024 * 1024)) + "]}")
        with self.assertRaises(ValueError):
            updater_mod.compile_compendium_from_zip(bomb, "v-bomb")

    def test_static_compendium_route_and_traversal_block(self) -> None:
        bundle_dir = Path(self.tmp.name) / "bundle"
        bundle_dir.mkdir(exist_ok=True)
        (bundle_dir / "compendium-default.json").write_text('{"spells":[]}', encoding="utf-8")
        srv = desktop_app.ThreadingHTTPServer(
            ("127.0.0.1", 0),
            desktop_app.make_handler(
                b"<html></html>",
                self.store,
                self.updater,
                "127.0.0.1:0",
                self.token,
                bundle_dir,
            ),
        )
        port = srv.server_address[1]
        # Rebind expected host check to actual ephemeral port
        srv.RequestHandlerClass = desktop_app.make_handler(
            b"<html></html>",
            self.store,
            self.updater,
            f"127.0.0.1:{port}",
            self.token,
            bundle_dir,
        )
        import threading
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            conn = desktop_app.socket.create_connection(("127.0.0.1", port))
            conn.close()
            import http.client
            c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            c.request("GET", "/compendium-default.json", headers={"Host": f"127.0.0.1:{port}"})
            r = c.getresponse()
            body = r.read().decode("utf-8")
            self.assertEqual(r.status, 200)
            self.assertEqual(body, '{"spells":[]}')
            c.close()

            c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            c.request("GET", "/compendium-default.json", headers={"Host": "evil.example"})
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 403)
            c.close()

            c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            c.request("GET", "/../app.py", headers={"Host": f"127.0.0.1:{port}"})
            r = c.getresponse()
            r.read()
            self.assertIn(r.status, (401, 404))
            c.close()
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
