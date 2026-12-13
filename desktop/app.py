"""
Estarian Foundry-Style Desktop Character Sheet (Hardened)
Native desktop window (Edge WebView2 via pywebview) backed by a local Foundry-style
Python REST server with per-session token auth, Host/Origin validation, atomic writes,
rolling backups, strict Discord webhook validation, and GitHub 5etools auto-updating.
"""

from __future__ import annotations

import argparse
import datetime
import hmac
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from compendium_updater import CompendiumUpdater

APP_TITLE = "Estarian — Foundry 5e Character Sheet"
APP_VERSION = "1.3.1"
MAX_REQUEST_BYTES = 16 * 1024 * 1024  # 16 MB max JSON request body

WINDOWS_RESERVED_NAMES = frozenset({
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
})

DISCORD_WEBHOOK_RE = re.compile(
    r"^https://(?:ptb\.|canary\.)?discord(?:app)?\.com/api/webhooks/\d{17,22}/[A-Za-z0-9_-]{40,120}$"
)
DISCORD_ALLOWED_HOSTS = frozenset({
    "discord.com",
    "discordapp.com",
    "ptb.discord.com",
    "canary.discord.com",
})


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url, code, "Redirects are disabled for webhooks", headers, fp)


_WEBHOOK_OPENER = urllib.request.build_opener(_NoRedirectHandler())


def resolve_paths() -> tuple[Path, Path]:
    if getattr(sys, "frozen", False):
        bundle_dir = Path(getattr(sys, "_MEIPASS"))
        app_dir = Path(sys.executable).resolve().parent
    else:
        project_root = Path(__file__).resolve().parent.parent
        bundle_dir = project_root / "dist"
        app_dir = project_root
    return bundle_dir, app_dir


def sanitize_id(raw: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw or "").strip("_")[:80]
    if not clean or clean.upper() in WINDOWS_RESERVED_NAMES:
        clean = f"actor_{int(time.time())}"
    return clean


def sanitize_filename(raw: str) -> str:
    base = Path(raw or "homebrew.json").name
    clean = re.sub(r"[^a-zA-Z0-9._-]+", "_", base).lstrip(".")[:100]
    if not clean:
        clean = "homebrew.json"
    if not clean.lower().endswith(".json"):
        clean += ".json"
    stem = Path(clean).stem.upper()
    if stem in WINDOWS_RESERVED_NAMES:
        clean = f"hb_{clean}"
    return clean


def ensure_contained(base_dir: Path, target: Path) -> Path:
    resolved_base = base_dir.resolve()
    resolved_target = target.resolve()
    if not resolved_target.is_relative_to(resolved_base):
        raise ValueError("Path escapes allowed data directory")
    return resolved_target


def validate_discord_webhook(url: str) -> bool:
    if not url or not DISCORD_WEBHOOK_RE.match(url):
        return False
    parsed = urllib.parse.urlparse(url)
    return (
        parsed.scheme == "https"
        and (parsed.hostname or "").lower() in DISCORD_ALLOWED_HOSTS
        and not parsed.username
        and not parsed.password
    )


class FoundryDataStore:
    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.actors_dir = data_dir / "actors"
        self.backups_dir = data_dir / "backups"
        self.homebrew_dir = data_dir / "homebrew"
        self.settings_file = data_dir / "settings.json"
        self._last_backup_ts: dict[str, float] = {}
        self._lock = threading.Lock()
        self.ensure_dirs()

    def ensure_dirs(self) -> None:
        self.actors_dir.mkdir(parents=True, exist_ok=True)
        self.backups_dir.mkdir(parents=True, exist_ok=True)
        self.homebrew_dir.mkdir(parents=True, exist_ok=True)
        readme = self.homebrew_dir / "README.txt"
        if not readme.exists():
            readme.write_text(
                "Drop any 5etools / Plutonium .json files in this folder (spells, items, feats, optionalfeatures, classFeature).\n"
                "They will automatically load into the 5e Importer every time you launch Estarian Foundry Sheet!\n",
                encoding="utf-8",
            )

    def get_settings(self) -> dict:
        defaults = {
            "discordWebhookUrl": "",
            "discordAutoSend": False,
            "lastActorId": "estarian-battlesmith-5",
        }
        if self.settings_file.exists():
            try:
                loaded = json.loads(self.settings_file.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    defaults.update(loaded)
            except Exception:
                pass
        return defaults

    def save_settings(self, patch: dict) -> dict:
        with self._lock:
            cur = self.get_settings()
            if "discordWebhookUrl" in patch:
                val = str(patch["discordWebhookUrl"] or "").strip()
                if val and not validate_discord_webhook(val):
                    raise ValueError("Invalid Discord webhook URL format")
                cur["discordWebhookUrl"] = val
            if "discordAutoSend" in patch:
                cur["discordAutoSend"] = bool(patch["discordAutoSend"])
            if "lastActorId" in patch:
                cur["lastActorId"] = sanitize_id(str(patch["lastActorId"]))
            tmp = self.settings_file.with_suffix(".tmp")
            tmp.write_text(json.dumps(cur, indent=2, ensure_ascii=False), encoding="utf-8")
            tmp.replace(self.settings_file)
            return cur

    def list_actors(self) -> list[dict]:
        out: list[dict] = []
        for p in sorted(self.actors_dir.glob("*.json")):
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                mtime = datetime.datetime.fromtimestamp(p.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
                out.append(
                    {
                        "id": data.get("id") or p.stem,
                        "name": data.get("name") or p.stem,
                        "subtitle": f"{data.get('subclassName', '')} {data.get('className', '')} • {data.get('species', '')}".strip(" •"),
                        "level": int(data.get("level", 1)),
                        "updatedAt": mtime,
                    }
                )
            except Exception:
                continue
        return out

    def load_actor(self, actor_id: str) -> dict | None:
        safe = sanitize_id(actor_id)
        target = ensure_contained(self.actors_dir, self.actors_dir / f"{safe}.json")
        if not target.exists():
            return None
        try:
            data = json.loads(target.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def save_actor(self, actor_id: str, payload: dict) -> dict:
        if not isinstance(payload, dict) or not payload.get("name"):
            raise ValueError("Actor payload must be a JSON object with a name")
        with self._lock:
            safe = sanitize_id(actor_id or str(payload.get("id") or "character"))
            payload["id"] = safe
            target = ensure_contained(self.actors_dir, self.actors_dir / f"{safe}.json")
            now = time.time()

            if target.exists() and now - self._last_backup_ts.get(safe, 0) > 300:
                stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
                backup_path = ensure_contained(self.backups_dir, self.backups_dir / f"{safe}_{stamp}.json")
                shutil.copy2(target, backup_path)
                self._last_backup_ts[safe] = now
                backups = sorted(self.backups_dir.glob("*.json"), key=lambda f: f.stat().st_mtime, reverse=True)
                for old in backups[30:]:
                    old.unlink(missing_ok=True)

            tmp = target.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
            tmp.replace(target)
            return {"ok": True, "id": safe}

    def delete_actor(self, actor_id: str) -> bool:
        with self._lock:
            safe = sanitize_id(actor_id)
            target = ensure_contained(self.actors_dir, self.actors_dir / f"{safe}.json")
            if target.exists():
                stamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
                backup = ensure_contained(self.backups_dir, self.backups_dir / f"deleted_{safe}_{stamp}.json")
                shutil.copy2(target, backup)
                target.unlink()
                return True
            return False

    def load_homebrew_files(self) -> list[dict]:
        files: list[dict] = []
        for p in sorted(self.homebrew_dir.glob("*.json")):
            try:
                if p.stat().st_size > MAX_REQUEST_BYTES:
                    continue
                content = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(content, dict):
                    files.append({"filename": p.name, "content": content})
            except Exception:
                continue
        return files

    def save_homebrew_file(self, filename: str, content: dict) -> dict:
        if not isinstance(content, dict):
            raise ValueError("Homebrew content must be a JSON object")
        with self._lock:
            safe_name = sanitize_filename(filename)
            target = ensure_contained(self.homebrew_dir, self.homebrew_dir / safe_name)
            tmp = target.with_suffix(".tmp")
            tmp.write_text(json.dumps(content, indent=2, ensure_ascii=False), encoding="utf-8")
            tmp.replace(target)
            return {"ok": True, "filename": safe_name}


def send_discord_webhook(webhook_url: str, roll: dict) -> tuple[bool, str]:
    if not validate_discord_webhook(webhook_url):
        return False, "Invalid Discord webhook URL"

    color = 0xCF4655
    if roll.get("isCrit"):
        color = 0x3DB87A
    elif roll.get("isFumble"):
        color = 0xE74C3C

    fields = []
    if roll.get("formula"):
        rolls = roll.get("rolls") or []
        dice_str = f"[{', '.join(str(r) for r in rolls[:30])}]" if rolls else "—"
        total_txt = f"**{roll.get('total')}**"
        if roll.get("damageType"):
            total_txt += f" {str(roll['damageType'])[:40]}"
        if roll.get("isCrit"):
            total_txt += " (NAT 20!)"
        elif roll.get("isFumble"):
            total_txt += " (NAT 1!)"
        fields.append({"name": "Roll", "value": f"`{str(roll['formula'])[:80]}` → {dice_str}", "inline": True})
        fields.append({"name": "Total", "value": total_txt, "inline": True})

    actor = str(roll.get("actor", "Estarian"))[:60]
    title = str(roll.get("title", "Roll"))[:120]
    desc = "\n".join(str(x)[:300] for x in (roll.get("subtitle"), roll.get("notes")) if x) or None

    embed = {
        "title": f"{actor} — {title}",
        "description": desc,
        "color": color,
        "fields": fields,
        "footer": {"text": "Estarian Foundry 5e Character Sheet"},
    }
    body = json.dumps({"username": actor, "embeds": [embed]}).encode("utf-8")
    req = urllib.request.Request(
        webhook_url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "EstarianFoundrySheet/1.3",
        },
        method="POST",
    )
    try:
        with _WEBHOOK_OPENER.open(req, timeout=8) as resp:
            if 200 <= resp.status < 300:
                return True, ""
            return False, f"HTTP {resp.status}"
    except urllib.error.URLError as exc:
        return False, str(exc)


def inject_session_token(raw_html: bytes, token: str) -> bytes:
    html = raw_html.decode("utf-8")
    meta = f'<meta name="foundry-session-token" content="{token}" />'
    if "</head>" in html:
        html = html.replace("</head>", f"  {meta}\n  </head>", 1)
    else:
        html = meta + html
    return html.encode("utf-8")


def make_handler(
    html_bytes: bytes,
    store: FoundryDataStore,
    updater: CompendiumUpdater,
    expected_host: str,
    session_token: str,
    bundle_dir: Path | None = None,
):
    expected_origin = f"http://{expected_host}"

    def _resolve_static_asset(filename: str) -> Path | None:
        if not bundle_dir:
            return None
        candidate = bundle_dir / filename
        if candidate.is_file():
            return candidate
        public_fallback = bundle_dir.parent / "public" / filename
        if public_fallback.is_file():
            return public_fallback
        return None

    class FoundryHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return

        def _write_security_headers(self, is_html: bool = False) -> None:
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cache-Control", "no-store")
            if is_html:
                self.send_header(
                    "Content-Security-Policy",
                    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data: blob:; connect-src 'self' https://api.github.com; "
                    "object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
                )

        def _send_json(self, obj: object, status: int = 200) -> None:
            raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self._write_security_headers(is_html=False)
            self.end_headers()
            self.wfile.write(raw)

        def _check_request_security(self, require_token: bool) -> bool:
            # Block DNS rebinding via strict Host header verification
            host = (self.headers.get("Host") or "").strip().lower()
            if host != expected_host:
                self._send_json({"error": "Forbidden host"}, status=403)
                return False
            # Block cross-origin requests from external browser tabs
            origin = (self.headers.get("Origin") or "").strip().lower()
            if origin and origin != expected_origin:
                self._send_json({"error": "Forbidden origin"}, status=403)
                return False
            if require_token:
                provided = (self.headers.get("X-Foundry-Token") or "").strip()
                if not provided or not hmac.compare_digest(provided, session_token):
                    self._send_json({"error": "Unauthorized"}, status=401)
                    return False
            return True

        def _read_json(self) -> dict:
            raw_len = self.headers.get("Content-Length", "0") or "0"
            try:
                length = int(raw_len)
            except ValueError as exc:
                raise ValueError("Invalid Content-Length") from exc
            if length < 0:
                raise ValueError("Negative Content-Length")
            if length > MAX_REQUEST_BYTES:
                raise OverflowError("Request body exceeds 16 MB limit")
            if length == 0:
                return {}
            raw = self.rfile.read(length)
            parsed = json.loads(raw.decode("utf-8"))
            if not isinstance(parsed, dict):
                raise ValueError("Expected JSON object body")
            return parsed

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlparse(self.path)
            p = parsed.path

            if p in ("/", "/index.html"):
                if not self._check_request_security(require_token=False):
                    return
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(html_bytes)))
                self._write_security_headers(is_html=True)
                self.end_headers()
                self.wfile.write(html_bytes)
                return

            if p in ("/compendium-default.json", "/favicon.png"):
                if not self._check_request_security(require_token=False):
                    return
                asset_path = _resolve_static_asset(p.lstrip("/"))
                if asset_path is None:
                    self._send_json({"error": "Not found"}, status=404)
                    return
                raw = asset_path.read_bytes()
                ctype = "application/json; charset=utf-8" if p.endswith(".json") else "image/png"
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self._write_security_headers(is_html=False)
                self.end_headers()
                self.wfile.write(raw)
                return

            if not self._check_request_security(require_token=True):
                return

            if p == "/api/status":
                self._send_json(
                    {
                        "desktop": True,
                        "dataDir": str(store.data_dir),
                        "version": APP_VERSION,
                        "compendiumVersion": updater.get_installed_meta().get("version", "Bundled"),
                        "settings": store.get_settings(),
                    }
                )
                return

            if p == "/api/compendium":
                if updater.cache_file.exists():
                    raw = updater.cache_file.read_bytes()
                    self.send_response(HTTPStatus.OK)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(raw)))
                    self._write_security_headers(is_html=False)
                    self.end_headers()
                    self.wfile.write(raw)
                else:
                    self._send_json({"hasCache": False}, status=404)
                return

            if p == "/api/compendium/check":
                self._send_json(updater.check_latest_release())
                return

            if p == "/api/compendium/update-status":
                self._send_json(updater.get_status())
                return

            if p == "/api/actors":
                self._send_json({"actors": store.list_actors()})
                return

            if p.startswith("/api/actors/"):
                actor_id = urllib.parse.unquote(p[len("/api/actors/") :])
                actor = store.load_actor(actor_id)
                if actor is None:
                    self._send_json({"error": "Not found"}, status=404)
                else:
                    self._send_json(actor)
                return

            if p == "/api/homebrew":
                self._send_json({"files": store.load_homebrew_files()})
                return

            if p == "/api/settings":
                self._send_json(store.get_settings())
                return

            self._send_json({"error": "Not found"}, status=404)

        def do_PUT(self) -> None:  # noqa: N802
            if not self._check_request_security(require_token=True):
                return
            parsed = urllib.parse.urlparse(self.path)
            p = parsed.path
            try:
                body = self._read_json()
            except OverflowError as exc:
                self._send_json({"error": str(exc)}, status=413)
                return
            except Exception as exc:
                self._send_json({"error": f"Invalid JSON: {exc}"}, status=400)
                return

            if p.startswith("/api/actors/"):
                actor_id = urllib.parse.unquote(p[len("/api/actors/") :])
                try:
                    res = store.save_actor(actor_id, body)
                    self._send_json(res)
                except ValueError as exc:
                    self._send_json({"error": str(exc)}, status=400)
                return

            if p == "/api/settings":
                try:
                    res = store.save_settings(body)
                    self._send_json(res)
                except ValueError as exc:
                    self._send_json({"error": str(exc)}, status=400)
                return

            self._send_json({"error": "Not found"}, status=404)

        def do_POST(self) -> None:  # noqa: N802
            if not self._check_request_security(require_token=True):
                return
            parsed = urllib.parse.urlparse(self.path)
            p = parsed.path
            try:
                body = self._read_json()
            except OverflowError as exc:
                self._send_json({"error": str(exc)}, status=413)
                return
            except Exception as exc:
                self._send_json({"error": f"Invalid JSON: {exc}"}, status=400)
                return

            if p == "/api/compendium/update":
                # Server resolves official GitHub URL itself; ignores any client URL
                res = updater.start_update()
                self._send_json(res)
                return

            if p == "/api/homebrew":
                try:
                    res = store.save_homebrew_file(str(body.get("filename", "homebrew.json")), body.get("content", {}))
                    self._send_json(res)
                except ValueError as exc:
                    self._send_json({"error": str(exc)}, status=400)
                return

            if p == "/api/discord-roll":
                webhook = store.get_settings().get("discordWebhookUrl", "")
                ok, err = send_discord_webhook(webhook, body)
                self._send_json({"ok": ok, "error": err}, status=200 if ok else 400)
                return

            if p == "/api/open-data-folder":
                try:
                    if sys.platform == "win32":
                        os.startfile(str(store.data_dir))
                    else:
                        webbrowser.open(store.data_dir.as_uri())
                    self._send_json({"ok": True})
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=500)
                return

            self._send_json({"error": "Not found"}, status=404)

        def do_DELETE(self) -> None:  # noqa: N802
            if not self._check_request_security(require_token=True):
                return
            parsed = urllib.parse.urlparse(self.path)
            p = parsed.path
            if p.startswith("/api/actors/"):
                actor_id = urllib.parse.unquote(p[len("/api/actors/") :])
                ok = store.delete_actor(actor_id)
                self._send_json({"ok": ok}, status=200 if ok else 404)
                return
            self._send_json({"error": "Not found"}, status=404)

    return FoundryHandler


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def launch_browser_fallback(url: str) -> None:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for exe in candidates:
        if os.path.exists(exe):
            proc = subprocess.Popen([exe, f"--app={url}", "--window-size=1440,920"])
            proc.wait()
            return
    webbrowser.open(url)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description=APP_TITLE)
    parser.add_argument("--server-only", action="store_true", help="Run local Foundry backend server without opening GUI window")
    parser.add_argument("--port", type=int, default=0, help="Port to bind on 127.0.0.1 (0 = auto)")
    parser.add_argument("--data-dir", type=str, default="", help="Override data directory path")
    args = parser.parse_args()

    bundle_dir, app_dir = resolve_paths()
    index_path = bundle_dir / "index.html"
    if not index_path.exists():
        raise FileNotFoundError(f"Missing frontend bundle at {index_path}")

    session_token = secrets.token_urlsafe(32)
    html_bytes = inject_session_token(index_path.read_bytes(), session_token)

    data_dir = Path(args.data_dir) if args.data_dir else (app_dir / "data")
    store = FoundryDataStore(data_dir)
    updater = CompendiumUpdater(data_dir)

    port = args.port or find_free_port()
    expected_host = f"127.0.0.1:{port}"
    server = ThreadingHTTPServer(
        ("127.0.0.1", port),
        make_handler(html_bytes, store, updater, expected_host, session_token, bundle_dir),
    )
    url = f"http://{expected_host}/"

    if args.server_only:
        print(f"FOUNDRY_SERVER_READY {url} DATA={data_dir}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
        return

    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    try:
        import webview  # type: ignore

        icon_path = bundle_dir / "app.ico"
        webview.create_window(
            APP_TITLE,
            url=url,
            width=1440,
            height=920,
            min_size=(1024, 680),
            background_color="#101217",
            text_select=True,
        )
        webview.start(
            gui="edgechromium",
            icon=str(icon_path) if icon_path.exists() else None,
        )
    except Exception:
        launch_browser_fallback(url)
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
