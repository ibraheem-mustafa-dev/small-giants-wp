#!/usr/bin/env python3
"""worker_pool.py - process-pool workers that end when the process that made the pool ends.

Windows leaves a child running when its parent is killed, and a pool worker waiting for work never learns of it: it holds
the caller's output pipe open, so whatever captures that output (run-gates.py) waits for ever, and the workers pile up.

    ProcessPoolExecutor(max_workers=n, initializer=exit_with_parent)

`--check` refuses a process pool in the repository that does not call it (directly, or from its own initializer).
`--self-test` kills a pool's owner and reads its output to the end, with and without the initializer.
"""
from __future__ import annotations

import ast
import multiprocessing
import os
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

LIB = Path(__file__).resolve().parent
REPO = LIB.parents[3]
ROOTS = (REPO / "plugins" / "sgs-blocks" / "scripts", REPO / "scripts")
POOLS = ("ProcessPoolExecutor", "Pool")


def exit_with_parent() -> None:
    """A pool initializer: this worker ends the moment its parent does, however the parent ends."""
    parent = multiprocessing.parent_process()
    if parent is None:
        return

    def watch() -> None:
        parent.join()
        os._exit(1)

    threading.Thread(target=watch, daemon=True).start()


def unwatched(source: str) -> list[int]:
    """Lines of the process pools in `source` whose workers would outlive their parent."""
    tree = ast.parse(source)

    def named(node) -> str:
        return node.attr if isinstance(node, ast.Attribute) else getattr(node, "id", "")

    watching = {"exit_with_parent"} | {
        f.name for f in ast.walk(tree) if isinstance(f, ast.FunctionDef)
        and any(isinstance(c, ast.Call) and named(c.func) == "exit_with_parent" for c in ast.walk(f))}
    found = []
    for call in ast.walk(tree):
        if not (isinstance(call, ast.Call) and named(call.func) in POOLS):
            continue
        if not any(k.arg == "initializer" and named(k.value) in watching for k in call.keywords):
            found.append(call.lineno)
    return found


def check() -> int:
    bad = []
    for root in ROOTS:
        for folder, names, files in os.walk(root):
            names[:] = [n for n in names if n not in ("node_modules", "__pycache__", "vendor")]
            for name in files:
                if not name.endswith(".py"):
                    continue
                path = Path(folder) / name
                text = path.read_text(encoding="utf-8", errors="replace")
                if any(p + "(" in text for p in POOLS):
                    bad += [f"{path.relative_to(REPO).as_posix()}:{line}" for line in unwatched(text)]
    for line in sorted(bad):
        print(f"FAIL {line}: pass initializer=exit_with_parent (scripts/lib/worker_pool.py)")
    print(f"[worker-pool] {len(bad)} process pool(s) whose workers would outlive a killed parent")
    return 1 if bad else 0


_OWNER = """
import os, sys, time
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, sys.argv[1])
from worker_pool import exit_with_parent

if __name__ == '__main__':
    pool = ProcessPoolExecutor(2, initializer=exit_with_parent if sys.argv[2] == 'watched' else None)
    print(*{pool.submit(os.getpid).result() for _ in range(8)}, flush=True)
    pool.submit(time.sleep, 120)
    time.sleep(120)
"""


def ends_with_its_owner(mode: str, script: Path, wait: float) -> bool:
    """Start a pool, kill only the process that owns it, and say whether its output then ends."""
    owner = subprocess.Popen([sys.executable, str(script), str(LIB), mode], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    workers = [int(w) for w in owner.stdout.readline().split()]
    owner.kill()
    try:
        owner.communicate(timeout=wait)
        return bool(workers)
    except subprocess.TimeoutExpired:
        for pid in workers:  # the fault this test is about: stop them by hand.
            try:
                os.kill(pid, 9)
            except OSError:
                pass
        owner.communicate(timeout=30)
        return False


def self_test() -> int:
    with tempfile.TemporaryDirectory() as folder:
        script = Path(folder) / "owner.py"
        script.write_text(_OWNER, encoding="utf-8")
        watched = ends_with_its_owner("watched", script, 30)
        plain = ends_with_its_owner("plain", script, 8) if os.name == "nt" else False
    planted = unwatched("from concurrent.futures import ProcessPoolExecutor\nProcessPoolExecutor(2)\n")
    nested = unwatched("def _init(a):\n    exit_with_parent()\nProcessPoolExecutor(2, initializer=_init)\n")
    cases = (("a killed owner's workers end and its output closes", watched),
             ("control: without the initializer the output stays open", not plain),
             ("an unwatched pool is found", planted == [2]),
             ("an initializer that calls it counts", nested == []))
    for name, ok in cases:
        print(f"  [{'ok' if ok else 'FAIL'}] {name}")
    return 0 if all(ok for _, ok in cases) else 1


if __name__ == "__main__":
    raise SystemExit(self_test() if "--self-test" in sys.argv else check())
