"""seed_stamp.py - which code a framework database was seeded from.

sgs-update-v2.py records the commit it seeds from in the database's `schema_metadata`, and build-deploy.py compares it
with the commit being deployed before it builds. A gate that reads the database (check-element-map-attributes, the
setting records) fails on a difference between the two, with a message that reads like a fault in the code.

The keys start `last_`, so verify-reseed-identity.py treats them as a record of the run, not as seeded data:
  last_seeded_commit        the commit of the last complete run
  last_partial_seed_commit  the commit of a single-stage or unfinished run since then, when there was one

    python scripts/lib/seed_stamp.py --self-test
"""
from __future__ import annotations

import argparse
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

FULL_KEY = "last_seeded_commit"
PARTIAL_KEY = "last_partial_seed_commit"
# What a reseed reads from the tree. A change anywhere under these can change the rows it writes.
SEEDED_PATHS = (
    "plugins/sgs-blocks/src",
    "plugins/sgs-blocks/includes",
    "plugins/sgs-blocks/scripts/dbschema",
    "plugins/sgs-blocks/scripts/behavioural-analyser",
    "plugins/sgs-blocks/scripts/data",
    "plugins/sgs-blocks/scripts/sgs-update-v2.py",
    "theme/sgs-theme",
)


def _git(repo: Path, *args: str) -> str | None:
    try:
        done = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, timeout=120, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    return done.stdout.strip() if done.returncode == 0 else None


def record(conn: sqlite3.Connection, repo: Path, *, complete: bool) -> None:
    """Stamp `conn` with the checkout's commit. Nothing is written when git cannot name one."""
    head = _git(repo, "rev-parse", "HEAD")
    if not head:
        return
    conn.execute("CREATE TABLE IF NOT EXISTS schema_metadata (key TEXT PRIMARY KEY, value TEXT)")
    if complete:
        conn.execute("DELETE FROM schema_metadata WHERE key = ?", (PARTIAL_KEY,))
    conn.execute("INSERT OR REPLACE INTO schema_metadata (key, value) VALUES (?, ?)",
                 (FULL_KEY if complete else PARTIAL_KEY, head))
    conn.commit()


def stamps(db_path: Path) -> list[str]:
    """The commits the database records, or [] when it records none (or cannot be read)."""
    if not Path(db_path).is_file():
        return []
    try:
        conn = sqlite3.connect(f"file:{Path(db_path).as_posix()}?mode=ro", uri=True)
        try:
            rows = conn.execute("SELECT key, value FROM schema_metadata WHERE key IN (?, ?)", (FULL_KEY, PARTIAL_KEY)).fetchall()
        finally:
            conn.close()
    except sqlite3.Error:
        return []
    found = dict(rows)
    return [found[key] for key in (FULL_KEY, PARTIAL_KEY) if found.get(key)]


def mismatch(db_path: Path, repo: Path) -> str | None:
    """Why the database was not seeded from this checkout's commit, or None when it was (or nothing records it)."""
    head = _git(repo, "rev-parse", "HEAD")
    if not head:
        return None
    for commit in stamps(db_path):
        if commit == head:
            continue
        if _git(repo, "cat-file", "-e", f"{commit}^{{commit}}") is None:
            return f"it was seeded from commit {commit[:9]}, which this checkout does not have"
        changed = _git(repo, "diff", "--name-only", commit, head, "--", *SEEDED_PATHS)
        if changed:
            files = changed.splitlines()
            later = _git(repo, "merge-base", "--is-ancestor", head, commit) is not None
            age = "a later commit" if later else "an earlier or different commit"
            return (f"it was seeded from commit {commit[:9]} ({age}), and {len(files)} file(s) a reseed reads differ "
                    f"from {head[:9]}, the one being deployed (first: {files[0]})")
    return None


def advice(db_path: Path, reason: str, repo: Path) -> str:
    """The deploy's warning: what is wrong with the database and how to seed a private copy."""
    head = (_git(repo, "rev-parse", "--short", "HEAD") or "HEAD")
    return (
        f"[framework-db] WARNING: {db_path} was not seeded from this code: {reason}.\n"
        "[framework-db] A gate that reads the database can fail for that alone, with a message that reads like a code "
        "fault. To deploy against a database that matches, from a checkout of " + head + ":\n"
        "[framework-db]   python plugins/sgs-blocks/scripts/publish-framework-db.py begin --copy <folder>/fw.db\n"
        "[framework-db]   python plugins/sgs-blocks/scripts/sgs-update-v2.py --db <folder>/fw.db\n"
        "[framework-db]   then set SGS_FRAMEWORK_DB=<folder>/fw.db and run the deploy again (PowerShell: "
        "$env:SGS_FRAMEWORK_DB='<folder>/fw.db')"
    )


def self_test() -> list[str]:
    """Failures of the stamp on a temporary repository and database: [] when every case holds."""
    from deploy_scratch import scratch_dir  # noqa: PLC0415

    failures: list[str] = []
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-seed-stamp-") as td:
        repo, db = Path(td) / "repo", Path(td) / "fw.db"
        block = repo / "plugins" / "sgs-blocks" / "src" / "a.json"
        block.parent.mkdir(parents=True)

        def commit(text: str, path: Path) -> None:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
            _git(repo, "add", "-A")
            _git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=", "commit", "-qm", text)

        _git(repo, "init", "-q")
        commit("one", block)
        sqlite3.connect(db).close()

        def stamp(complete: bool) -> None:
            conn = sqlite3.connect(db)
            record(conn, repo, complete=complete)
            conn.close()

        def expect(label: str, want: str | None) -> None:
            got = mismatch(db, repo)
            ok = got is None if want is None else bool(got) and want in got
            print(f"  [seed-stamp case] {label}: {'GREEN' if ok else 'RED'}")
            if not ok:
                failures.append(f"seed-stamp: {label}: {got!r}")

        expect("a database that records nothing raises nothing", None)
        stamp(True)
        expect("seeded from this commit", None)
        commit("docs", repo / "README.md")
        expect("a later commit that changes nothing a reseed reads", None)
        commit("two", block)
        expect("seeded before a change a reseed reads", "an earlier or different commit")
        stamp(True)
        head = _git(repo, "rev-parse", "HEAD")
        _git(repo, "checkout", "-q", "HEAD~1")
        expect("seeded from a later commit than the one deployed", "a later commit")
        stamp(True)
        _git(repo, "checkout", "-q", head)
        stamp(True)
        _git(repo, "checkout", "-q", "HEAD~1")
        stamp(False)
        _git(repo, "checkout", "-q", head)
        expect("a single stage run from other code since", "differ")
        stamp(True)
        expect("a complete run clears the single stage record", None)
        conn = sqlite3.connect(db)
        conn.execute("UPDATE schema_metadata SET value = ? WHERE key = ?", ("f" * 40, FULL_KEY))
        conn.commit()
        conn.close()
        expect("a commit this checkout lacks", "does not have")
    return failures


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--self-test", action="store_true")
    if parser.parse_args().self_test:
        sys.exit(1 if self_test() else 0)
