"""The sign-in helper against a stand-in for OpenChamber's local server: made-up values, no real keyring."""
import json
import os
import sys
import threading
import unittest
from contextlib import nullcontext
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "service"))
import access  # noqa: E402

PASSWORD = " an example with an umlaut ä! "
KEY = {"id": "a" * 24, "token": "oc_client_" + "b" * 43}


class OpenChamber(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def reply(self, status, data, **headers):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def answer(self):
        server = self.server
        server.calls.append(self.path)
        keyed = self.headers.get("Authorization") == "Bearer " + KEY["token"]
        session = f"oc_ui_session_{server.server_port}=only-to-connect"
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path == "/api/system/info" and not keyed:
            return self.reply(200, {"pid": os.getpid(), "runtime": "desktop"})
        if self.path == "/auth/session" and body == {"password": PASSWORD}:
            if server.redirecting:
                return self.reply(307, {}, Location="/elsewhere")
            return self.reply(200, {"authenticated": True}, **{"Set-Cookie": session + "; HttpOnly; Path=/"})
        if self.path == access.DEVICES and self.headers.get("Cookie") == session and body.get("label") == access.NAME:
            return self.reply(201, {"client": {"id": KEY["id"]}, "token": KEY["token"]})
        if self.headers.get("Cookie") or not keyed or server.revoked:
            return self.reply(401, {"error": "a private detail"})
        if self.command == "DELETE" and self.path == access.DEVICES + "/" + KEY["id"]:
            server.revoked = True
            return self.reply(200, {"revoked": True})
        if self.path == "/api/quota/providers":
            return self.reply(200, {"providers": ["claude"]})
        return self.reply(404, {})

    do_GET = do_POST = do_DELETE = answer


class Access(unittest.TestCase):
    def setUp(self):
        self.server = server = ThreadingHTTPServer(("127.0.0.1", 0), OpenChamber)
        server.calls, server.redirecting, server.revoked = [], False, False
        threading.Thread(target=server.serve_forever, args=(0.01,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.enterContext(patch.object(access, "local_port", return_value=server.server_port))
        self.enterContext(patch.object(access, "keyring", nullcontext))
        self.load = self.enterContext(patch.object(access, "load", side_effect=access.Failure("denied")))
        self.save = self.enterContext(patch.object(access, "save"))
        self.forget = self.enterContext(patch.object(access, "forget"))
        self.is_desktop = self.enterContext(patch.object(access, "is_desktop", return_value=True))

    def connected(self):
        self.load.side_effect = None
        self.load.return_value = KEY

    def test_connects_once_reads_and_revokes(self):
        access.connect(PASSWORD)
        self.save.assert_called_once_with(KEY)
        self.connected()
        self.assertEqual(access.run(["read", "providers"]), {"providers": ["claude"]})
        self.assertEqual(access.run(["disconnect"]), {"ok": True})
        self.forget.assert_called_once_with(KEY)
        self.assertTrue(self.server.revoked)
        with self.assertRaisesRegex(access.Failure, "^denied$"):
            access.run(["read", "providers"])
        self.assertEqual(self.server.calls.count("/auth/session"), 1)

    def test_wrong_password_and_redirect_end_there(self):
        with self.assertRaisesRegex(access.Failure, "^password$"):
            access.connect("wrong")
        self.server.redirecting = True
        with self.assertRaisesRegex(access.Failure, "^failed$"):
            access.connect(PASSWORD)
        self.save.assert_not_called()
        self.assertNotIn(access.DEVICES, self.server.calls)
        self.assertNotIn("/elsewhere", self.server.calls)

    def test_talks_only_to_the_desktop_and_only_about_usage(self):
        self.is_desktop.return_value = False
        self.connected()
        with self.assertRaisesRegex(access.Failure, "^desktop$"):
            access.connect(PASSWORD)
        with self.assertRaisesRegex(access.Failure, "^desktop$"):
            access.run(["read", "claude"])
        for path in ("..", "../clients", "%2e%2e", "claude?test", "claude/reset"):
            with self.assertRaises(access.Failure):
                access.run(["read", path])
        self.assertEqual(self.server.calls, ["/api/system/info"] * 2)

    def test_a_key_that_cannot_be_kept_is_revoked(self):
        self.save.side_effect = access.Failure("keyring")
        with self.assertRaisesRegex(access.Failure, "^keyring$"):
            access.connect(PASSWORD)
        self.assertTrue(self.server.revoked)


class Keyring(unittest.TestCase):
    def test_names_missing_packages(self):
        with patch.dict(sys.modules, gi=None), self.assertRaisesRegex(access.Failure, "^packages$"):
            access.load()


if __name__ == "__main__":
    unittest.main()
