"""Keeps the setting-record render cache (setting-record/render.py::CACHE_ROOT) from growing without end.

Every code change to a block gives its renders a new folder there, named by a 16-hex code hash, so the old folders are
never read again. prune() keeps the newest KEEP folders and everything written in the last day (a run in progress writes
there), and deletes the rest, oldest first, for at most BUDGET_S seconds; the next run carries on. Only hash-named
folders go: `passes`, `reports`, `scss`, `shipped` and `standins` stay. A deleted render that is needed again is rendered
again. run-gates.py calls it after each whole-tier run. It lives outside setting-record/ because stamp.py::check_hash
hashes every module there, and clearing old files is no change to the check.
"""
from __future__ import annotations

import os
import re
import shutil
import time
from pathlib import Path

KEEP = 300
MIN_AGE_S = 24 * 3600
BUDGET_S = 20
RENDERS = re.compile(r"[0-9a-f]{16}")


def cache_root() -> Path:
    """The folder render.py::CACHE_ROOT names."""
    return Path(os.environ.get("SGS_SETTING_RECORD_CACHE") or Path.home() / ".cache" / "sgs-setting-record")


def prune(root: Path | None = None, keep: int = KEEP, min_age_s: float = MIN_AGE_S, budget_s: float = BUDGET_S) -> int:
    """Deletes the old render folders under `root`; returns how many went. Never raises for a file it cannot delete."""
    started, now, found = time.monotonic(), time.time(), []
    try:
        with os.scandir(root or cache_root()) as entries:
            for entry in entries:
                if RENDERS.fullmatch(entry.name) and entry.is_dir(follow_symlinks=False):
                    found.append((os.stat(entry.path).st_mtime, entry.path))
    except OSError:
        return 0
    found.sort(reverse=True)
    gone = 0
    for written, folder in reversed(found[keep:]):
        if now - written < min_age_s or time.monotonic() - started >= budget_s:
            break
        shutil.rmtree(folder, ignore_errors=True)
        gone += not os.path.exists(folder)
    return gone
