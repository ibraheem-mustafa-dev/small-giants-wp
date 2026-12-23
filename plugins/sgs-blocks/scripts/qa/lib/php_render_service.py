"""
The warm PHP render process for Python callers: the same server the PHP tests use (php-service/), so a script that runs
the render harness many times pays PHP's start and the plugin's compile once.

    from php_render_service import render
    exit_ok, out, err = render(script, ['--slug', 'sgs/button'], cwd=plugin_dir)

`render()` returns (out, err) as the command line's standard output and standard error would read, or None when the
server cannot be reached, so the caller runs `php <script> ...` itself. The command line's exit code is not reported: a
caller that reads it keeps to `php`. `SGS_PHP_SERVICE=off` always returns None. Safe to call from several threads: one
`php -S` answers one request at a time, so each call takes an idle server (or starts one) and hands it back, and there
are as many servers as the most calls ever made at once.
"""
from __future__ import annotations

import atexit
import http.client
import json
import os
import shutil
import subprocess
import threading
from pathlib import Path

_KEEPER = Path(__file__).resolve().parent / "php-service" / "keeper.php"
_idle: list[int] = []
_keepers: list[subprocess.Popen] = []
_lock = threading.Lock()


def _stop() -> None:
    for keeper in _keepers:
        try:
            keeper.stdin.close()
            keeper.wait(timeout=10)
        except (OSError, subprocess.SubprocessError):
            keeper.kill()


atexit.register(_stop)


def _take() -> int:
    """An idle server's port, or a new server's; 0 when none can be started."""
    with _lock:
        if _idle:
            return _idle.pop()
    php = shutil.which("php")
    if not php:
        return 0
    keeper = subprocess.Popen([php, str(_KEEPER)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    line = keeper.stdout.readline().strip()
    with _lock:
        _keepers.append(keeper)
    return int(line) if line.isdigit() else 0


def render(script: str | Path, args: list[str], cwd: str | Path | None = None, env: dict | None = None,
           timeout: float = 600.0) -> tuple[bytes, bytes] | None:
    if os.environ.get("SGS_PHP_SERVICE") == "off":
        return None
    port = _take()
    if not port:
        return None
    body = json.dumps({"script": str(Path(script).resolve()), "args": [str(a) for a in args],
                       "cwd": str(cwd or os.getcwd()), "env": dict(os.environ if env is None else env)})
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        connection.request("POST", "/", body.encode("utf-8"), {"Connection": "close"})
        reply = connection.getresponse()
        size = reply.getheader("X-Sgs-Out")
        payload = reply.read()
    except (OSError, http.client.HTTPException):
        return None  # that server is not handed out again.
    finally:
        connection.close()
    with _lock:
        _idle.append(port)
    if size is None:
        return None
    return payload[: int(size)], payload[int(size):]
