"""render.py sends a render to the warm PHP process, from a fixed few threads, and runs `php` only when that has no answer."""
from __future__ import annotations

import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import render as RN  # noqa: E402


def test_calls_share_a_fixed_few_threads_however_many_callers(monkeypatch):
    seen = set()

    def fake(script, args, cwd, env, timeout):
        seen.add(threading.get_ident())
        assert env['SGS_SETTING_RECORD_HARNESS'] == 'runner.php'
        return b'{"ok": true}', b''

    monkeypatch.setattr(RN, 'service_render', fake)
    for _ in range(3):  # render_many makes a new pool for every block
        with ThreadPoolExecutor(16) as pool:
            list(pool.map(lambda _: RN.warm_render('runner.php', [], Path('.'), {}), range(32)))
    assert len(seen) <= RN.PHP_SERVERS


def test_no_answer_falls_back_to_the_command_line(monkeypatch, tmp_path):
    ran = []

    def command_line(cmd, stdout=None, stderr=None, **kwargs):
        ran.append(cmd[0])
        stdout.write(b'{"ok": false, "error": "from the command line"}')

    monkeypatch.setattr(RN.subprocess, 'run', command_line)
    renderer = object.__new__(RN.Renderer)
    renderer.plugin, renderer.env, renderer.harness, renderer.cache, renderer.related, renderer.included = tmp_path, None, 'runner.php', tmp_path, None, set()
    side = f'{tmp_path / "k"}.t.'
    for reply, expected in ((None, 1), ((b'', b''), 2), ((b'{"ok": false, "error": "warm"}', b''), 2)):
        monkeypatch.setattr(RN, 'service_render', lambda *a, reply=reply: reply)
        renderer._render_side('k', 'sgs/x', {}, '', None, [], tmp_path / 'k.json', side, tmp_path / 'a', tmp_path / 'i', tmp_path / 'r')
        assert len(ran) == expected
