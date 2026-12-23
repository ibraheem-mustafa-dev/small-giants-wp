"""What the last good full reseed read and wrote, so that a run with nothing changed is skipped (sgs-update-v2.py::main).

The record sits beside the database (<database>.reseed-inputs.json). It holds, as hashes: every file under the folders a
reseed reads or writes (ROOTS, FILES and the CSV export folder, listed afresh each time, so a new file counts),
the database file and its write-ahead log, the Python, Node, PHP and package versions, the environment variables a run or its
children can read, and the run's arguments. A run skips only when all of them equal the record's.

Not compared: what stage 2 scrapes upstream (its own 24 hour cache decides) and the live site stage 8 asks for its
WordPress version (the caller runs stage 8 on a skipped run too).
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOTS = ("plugins", "theme", "scripts/computed-route/data")
# Read or written outside those folders. The package locks stand for the installed Node modules.
FILES = ("sites/*/theme-snapshot.json", "reports/phase4-*.txt", ".claude/specs/02-SGS-BLOCKS-REFERENCE.md", ".githooks/sgs-gates.sh",
         "plugins/sgs-blocks/node_modules/.package-lock.json", "scripts/computed-route/node_modules/.package-lock.json")
SKIPPED_FOLDERS = frozenset({"node_modules", "build", "__pycache__", ".pytest_cache"})
# Files a full run rewrites. Any other file that changes while a run is going leaves no record, so the next run is full.
OUTPUTS = (
    "plugins/sgs-blocks/includes/generated-fx-effects.php",
    "plugins/sgs-blocks/src/blocks/extensions/generated-fx-*.json",
    "plugins/sgs-blocks/scripts/behavioural-analyser/css-property-classifications.json",
    "plugins/sgs-blocks/scripts/consistency/attr-role-map.json",
    "plugins/sgs-blocks/scripts/consistency/roster.json",
    "plugins/sgs-blocks/scripts/dbschema/seed-history.json",
    "plugins/sgs-blocks/scripts/data/*",
    "reports/phase4-*.txt",
    ".claude/specs/02-SGS-BLOCKS-REFERENCE.md",
    "csv:*",
)
ENVIRONMENT = re.compile(r"^(SGS_|NODE_|PYTHON|PHP|GITHUB_)")


def record_path(db: Path) -> Path:
    return db.with_name(db.name + ".reseed-inputs.json")


def _hash(path: Path) -> str:
    try:
        return hashlib.sha1(path.read_bytes()).hexdigest()
    except OSError:
        return "unreadable"


def _listed(repo: Path, export: Path | None) -> dict[str, Path]:
    found: dict[str, Path] = {}
    for root in ROOTS:
        for folder, folders, names in os.walk(repo / root):
            folders[:] = [f for f in folders if f not in SKIPPED_FOLDERS]
            for name in names:
                if not name.endswith(".pyc"):
                    path = Path(folder) / name
                    found[path.relative_to(repo).as_posix()] = path
    for pattern in FILES:
        for path in repo.glob(pattern):
            found[path.relative_to(repo).as_posix()] = path
    if export is not None and export.is_dir():
        for path in export.rglob("*.csv"):
            found["csv:" + path.relative_to(export).as_posix()] = path
    return found


def files(repo: Path, export: Path | None) -> dict[str, str]:
    listed = _listed(repo, export)
    with ThreadPoolExecutor(16) as pool:
        return dict(zip(listed, pool.map(_hash, listed.values())))


def database(db: Path) -> dict[str, str]:
    """The database file and its write-ahead log, as bytes: every write to a table shows, whoever made it."""
    return {path.name: _hash(path) for path in (db, db.with_name(db.name + "-wal")) if path.is_file() and path.stat().st_size}


def settle(db: Path) -> None:
    """Folds the write-ahead log into the database, so a later reader's close cannot move bytes about."""
    conn = sqlite3.connect(db, timeout=30)
    try:
        conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    finally:
        conn.close()


def _version(command: list[str]) -> str:
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=60, check=False)
    except (OSError, subprocess.SubprocessError):
        return "absent"
    return (done.stdout or done.stderr).strip().split("\n")[0]


def tools() -> dict[str, str]:
    """Interpreter versions, and the installed Python packages by their metadata folder names (name and version)."""
    import site  # noqa: PLC0415

    folders = [*site.getsitepackages(), site.getusersitepackages()]
    packages = sorted(p.name for folder in folders if os.path.isdir(folder) for p in os.scandir(folder) if p.name.endswith((".dist-info", ".egg-info")))
    with ThreadPoolExecutor(2) as pool:
        node, php = pool.map(_version, (["node", "--version"], ["php", "--version"]))
    return {"python": sys.version, "node": node, "php": php, "python packages": hashlib.sha1("\n".join(packages).encode()).hexdigest()}


def environment() -> dict[str, str]:
    """Names and value hashes only: a value is never stored or printed."""
    return {name: hashlib.sha1(value.encode("utf-8", "replace")).hexdigest() for name, value in sorted(os.environ.items()) if ENVIRONMENT.match(name)}


def snapshot(repo: Path, db: Path, export: Path | None, arguments: dict[str, str]) -> dict:
    return {"files": files(repo, export), "database": database(db), "tools": tools(), "environment": environment(),
            "run": {"checkout": str(repo), "database": str(db), **arguments}}


def differences(old: dict, new: dict) -> list[str]:
    """'<kind>: <name>' for everything added, removed or changed."""
    out = []
    for kind in ("files", "database", "tools", "environment", "run"):
        before, after = old.get(kind, {}), new.get(kind, {})
        out += [f"{kind}: {name}" for name in sorted(set(before) | set(after)) if before.get(name) != after.get(name)]
    return out


def moved_for_reader(old: dict, new: dict, opened: list[str]) -> list[str]:
    """What stops a read that opened `opened` from standing for a read made now (`old` and `new`: `files` snapshots taken
    before it began and now): a changed, new or removed file that a run does not write, a changed file it does write that
    the read opened, or an opened file the snapshots do not cover (installed Node modules aside: the package lock covers
    them)."""
    read = set(opened)
    changed = [name for name in sorted(set(old) | set(new))
               if old.get(name) != new.get(name) and (name in read or not _written_by_a_run(name))]
    return changed + sorted(name for name in read if name not in new and "node_modules/" not in name)


def _written_by_a_run(name: str) -> bool:
    return any(fnmatch.fnmatch(name, pattern) for pattern in OUTPUTS)


def changed_during(before: dict, after: dict) -> list[str]:
    """Files that moved while the run was going and are not among what a run writes."""
    return moved_for_reader(before["files"], after["files"], [])


def described(snap: dict) -> str:
    csv = sum(1 for name in snap["files"] if name.startswith("csv:"))
    return (f"{len(snap['files']) - csv} files under {', '.join(ROOTS)}, the site snapshots and the written reports; {csv} CSV "
            f"exports; the database file (every table); {len(snap['tools'])} tool versions; "
            f"{len(snap['environment'])} environment variables; {len(snap['run'])} run arguments")


def load(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def save(path: Path, snap: dict) -> None:
    temp = path.with_name(path.name + ".tmp")
    temp.write_text(json.dumps(snap, separators=(",", ":")), encoding="utf-8")
    os.replace(temp, path)
