#!/usr/bin/env python3
"""Sign-in for Limit-Prognose while OpenChamber has a desktop password. Linux only.

Connecting trades the password for a session once, and the session for a device
key the user can revoke. Only that key is kept, in the Linux keyring. Neither
the password nor the session nor any HTTP header goes back to the extension.

  access.py connect      the password on stdin; keeps a device key
  access.py disconnect   revokes the key and forgets it
  access.py read <id>    OpenChamber's /api/quota/<id>, read with the key

It answers with one line of JSON: {"data": …} or {"error": "<code>"}.
"""
import http.client
import json
import os
import re
import sys
from contextlib import closing, contextmanager
from http.cookies import SimpleCookie
from pathlib import Path

SETTINGS = Path.home() / ".config/openchamber/settings.json"
NAME = "Limit-Prognose"
APPLICATION = "limit-prognose"
DEVICES = "/api/client-auth/clients"
ANSWER_MAX = 2_000_000


class Failure(Exception):
    """Fixed codes only, even when the server sends details that must stay private."""


@contextmanager
def keyring():
    """The default keyring, never asking to unlock it from the background."""
    try:
        import gi
        gi.require_version("Secret", "1")
        from gi.repository import Secret
    except (ImportError, ValueError):
        raise Failure("packages") from None
    try:
        service = Secret.Service.get_sync(Secret.ServiceFlags.OPEN_SESSION)
        store = Secret.Collection.for_alias_sync(service, Secret.COLLECTION_DEFAULT, Secret.CollectionFlags.NONE)
        if not store or store.get_locked():
            raise Failure("keyring")
        schema = Secret.Schema.new("limit-prognose.OpenChamber", Secret.SchemaFlags.NONE,
                                   {"application": Secret.SchemaAttributeType.STRING})
        yield Secret, store, schema, {"application": APPLICATION}
    except Failure:
        raise
    except Exception:
        raise Failure("keyring") from None


def checked(key):
    if not isinstance(key, dict):
        raise Failure("denied")
    if not re.fullmatch(r"[a-f0-9]{24}", key.get("id") or ""):
        raise Failure("denied")
    if not re.fullmatch(r"oc_client_[A-Za-z0-9_-]{43}", key.get("token") or ""):
        raise Failure("denied")
    return key


def load():
    with keyring() as (secret, store, schema, attributes):
        found = store.search_sync(schema, attributes, secret.SearchFlags.LOAD_SECRETS)
        if not found:
            raise Failure("denied")
        return checked(json.loads(found[0].get_secret().get_text()))


def save(key):
    with keyring() as (secret, store, schema, attributes):
        value = secret.Value.new(json.dumps(key), -1, "text/plain")
        if not secret.Item.create_sync(store, schema, attributes, NAME, value, secret.ItemCreateFlags.REPLACE):
            raise Failure("keyring")


def forget(key):
    with keyring() as (secret, store, schema, attributes):
        for item in store.search_sync(schema, attributes, secret.SearchFlags.LOAD_SECRETS):
            if json.loads(item.get_secret().get_text()) == key and not item.delete_sync():
                raise Failure("keyring")


def local_port():
    try:
        port = json.loads(SETTINGS.read_text(encoding="utf-8")).get("desktopLocalPort")
    except (OSError, ValueError, AttributeError):
        raise Failure("settings") from None
    if type(port) is not int or not 1 <= port <= 65535:
        raise Failure("port")
    return port


def request(connection, method, path, *, body=None, headers=None):
    # http.client talks to 127.0.0.1 directly, without proxies or redirects.
    sent = {"Accept": "application/json", **(headers or {})}
    if body is not None:
        sent["Content-Type"] = "application/json"
    connection.request(method, path, json.dumps(body) if body is not None else None, sent)
    with connection.getresponse() as response:
        raw = response.read(ANSWER_MAX + 1)
        if response.status == 429:
            raise Failure("rate")
        if response.status in (401, 403):
            raise Failure("password" if path == "/auth/session" and response.status == 401 else "denied")
        if not 200 <= response.status < 300 or len(raw) > ANSWER_MAX:
            raise Failure("failed")
        answer = json.loads(raw)
        if not isinstance(answer, dict):
            raise Failure("failed")
        return answer, response.headers


def is_desktop(sock, info):
    """After a restart the port may already belong to another program."""
    pid = info.get("pid")
    if info.get("runtime") != "desktop" or type(pid) is not int or pid <= 0 or not sock:
        return False
    process = Path("/proc") / str(pid)
    if process.stat().st_uid != os.getuid() or (process / "exe").readlink().name != "openchamber":
        return False
    # The other end of this very connection must belong to the process that answered.
    here = f"0100007F:{sock.getsockname()[1]:04X}"
    there = f"0100007F:{sock.getpeername()[1]:04X}"
    with open("/proc/net/tcp", encoding="ascii") as table:
        inode = next((f[9] for f in map(str.split, table) if f[1:4] == [there, here, "01"]), None)
    if inode:
        for fd in (process / "fd").iterdir():
            try:
                if os.readlink(fd) == f"socket:[{inode}]":
                    return True
            except FileNotFoundError:
                continue
    return False


@contextmanager
def desktop(port, timeout=5):
    with closing(http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)) as connection:
        info, _ = request(connection, "GET", "/api/system/info")
        if not is_desktop(connection.sock, info):
            raise Failure("desktop")
        # A dropped connection must not be reopened to a process nobody checked.
        connection.auto_open = False
        yield connection


def with_key(connection, key, method, path):
    return request(connection, method, path, headers={"Authorization": "Bearer " + key["token"]})[0]


def connect(password):
    if not password or len(password) > 8192:
        raise Failure("password")
    with keyring():
        pass  # A key that could not be kept must not be created.
    port = local_port()
    with desktop(port) as connection:
        answer, headers = request(connection, "POST", "/auth/session", body={"password": password})
        cookie = SimpleCookie(headers.get("Set-Cookie", "")).get(f"oc_ui_session_{port}")
        if answer.get("authenticated") is not True or not cookie or not cookie.value:
            raise Failure("denied")
        created, _ = request(connection, "POST", DEVICES, body={"label": NAME, "dedupeKey": APPLICATION},
                             headers={"Cookie": f"{cookie.key}={cookie.coded_value}"})
        key = checked({"id": created["client"]["id"], "token": created["token"]})
        try:
            listed = with_key(connection, key, "GET", "/api/quota/providers")
            if not isinstance(listed.get("providers"), list):
                raise Failure("failed")
            save(key)
        except Exception:
            # Leave no key on the server that nobody can use.
            with_key(connection, key, "DELETE", f"{DEVICES}/{key['id']}")
            raise


def disconnect():
    key = load()
    with desktop(local_port()) as connection:
        answer = with_key(connection, key, "DELETE", f"{DEVICES}/{key['id']}")
        if answer.get("revoked") is not True:
            raise Failure("failed")
    forget(key)


def read(provider):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}", provider):
        raise Failure("failed")
    key = load()
    with desktop(local_port(), timeout=15) as connection:
        return with_key(connection, key, "GET", "/api/quota/" + provider)


def run(args):
    if args == ["connect"]:
        connect(sys.stdin.buffer.read(32769).decode("utf-8"))
    elif args == ["disconnect"]:
        disconnect()
    elif len(args) == 2 and args[0] == "read":
        return read(args[1])
    else:
        raise Failure("failed")
    return {"ok": True}


if __name__ == "__main__":
    try:
        print(json.dumps({"data": run(sys.argv[1:])}))
    except Failure as failure:
        print(json.dumps({"error": str(failure)}))
    except TimeoutError:
        print('{"error": "timeout"}')
    except (OSError, http.client.HTTPException):
        print('{"error": "unreachable"}')
    except Exception:
        print('{"error": "failed"}')
