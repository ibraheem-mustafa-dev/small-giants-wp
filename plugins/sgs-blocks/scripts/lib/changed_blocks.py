#!/usr/bin/env python3
"""changed_blocks.py - which block folders under src/blocks/ this branch has changed.

A gate that renders or scans every block (minutes) can run on only the blocks a builder has touched (seconds) with this
list, so a new block's faults show in the fast tier instead of at the batch. "Changed" means: differs from the point
where this checkout left origin/main (committed, staged, unstaged), or is not yet tracked by git.

    from changed_blocks import changed_block_dirs
    dirs = changed_block_dirs(repo_root)      # ['message-preview', ...], or None when the list cannot be trusted

None means "check everything": git is missing, there is no origin/main to compare with, or a file every block shares
(`always_all`, a path prefix under the repo) changed. A gate treats None as its full run, never as an empty list.

    python scripts/lib/changed_blocks.py [--repo PATH] [--always-all PREFIX ...]   print the folders (or `all`)
    python scripts/lib/changed_blocks.py --self-test

UK English throughout.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

BLOCKS_REL = "plugins/sgs-blocks/src/blocks"


def _git(repo: Path, *args: str) -> str | None:
    try:
        done = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return done.stdout if done.returncode == 0 else None


def changed_paths(repo: Path, base_ref: str = "origin/main") -> list[str] | None:
    """Repo-relative paths that differ from the merge base with `base_ref`, plus untracked files; None when unknown."""
    base = _git(repo, "merge-base", "HEAD", base_ref)
    if base is None or not base.strip():
        return None
    tracked = _git(repo, "diff", "--name-only", base.strip())
    untracked = _git(repo, "ls-files", "--others", "--exclude-standard")
    if tracked is None or untracked is None:
        return None
    return sorted({line.strip().replace("\\", "/") for line in (tracked + untracked).splitlines() if line.strip()})


def changed_block_dirs(repo: Path, always_all: tuple[str, ...] = (), base_ref: str = "origin/main") -> list[str] | None:
    """Folder names under src/blocks/ with a changed file (a deleted block's folder is left out). None = check everything."""
    paths = changed_paths(repo, base_ref)
    if paths is None:
        return None
    if any(p.startswith(prefix) for p in paths for prefix in always_all):
        return None
    prefix = BLOCKS_REL + "/"
    found = {p[len(prefix):].split("/", 1)[0] for p in paths if p.startswith(prefix) and "/" in p[len(prefix):]}
    return sorted(d for d in found if (repo / BLOCKS_REL / d / "block.json").is_file())


def contains_base(repo: Path, base_ref: str = "origin/main") -> bool | None:
    """Whether HEAD already has every commit of `base_ref` (this checkout is up to date with it); None when unknown (no git,
    no such ref). A gate that blames a stale shared file on the tree asks this first: a tree behind origin/main is not
    the one that owes the refresh."""
    try:
        done = subprocess.run(["git", "-C", str(repo), "merge-base", "--is-ancestor", base_ref, "HEAD"],
                              capture_output=True, text=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return {0: True, 1: False}.get(done.returncode)


def _run(repo: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True)


def self_test() -> int:
    failures: list[str] = []

    def check(name: str, ok: bool) -> None:
        print(f"  {'ok  ' if ok else 'FAIL'} {name}")
        if not ok:
            failures.append(name)

    with tempfile.TemporaryDirectory(prefix="changed-blocks-selftest-") as tmp:
        remote, repo = Path(tmp) / "remote.git", Path(tmp) / "work"
        _run(Path(tmp), "init", "--bare", "-b", "main", str(remote))
        _run(Path(tmp), "clone", str(remote), str(repo))
        _run(repo, "config", "user.email", "t@example.invalid")
        _run(repo, "config", "user.name", "t")
        for name in ("alpha", "beta"):
            folder = repo / BLOCKS_REL / name
            folder.mkdir(parents=True)
            (folder / "block.json").write_text("{}", encoding="utf-8")
        (repo / "shared.txt").write_text("x", encoding="utf-8")
        _run(repo, "add", ".")
        _run(repo, "commit", "-m", "base")
        _run(repo, "push", "origin", "HEAD:main")
        _run(repo, "fetch", "origin")
        check("a clean checkout has no changed block", changed_block_dirs(repo) == [])
        (repo / BLOCKS_REL / "alpha" / "edit.js").write_text("1", encoding="utf-8")
        check("an untracked file in a block folder names that block", changed_block_dirs(repo) == ["alpha"])
        new = repo / BLOCKS_REL / "gamma"
        new.mkdir()
        (new / "block.json").write_text("{}", encoding="utf-8")
        check("a new block folder is listed", changed_block_dirs(repo) == ["alpha", "gamma"])
        _run(repo, "add", ".")
        _run(repo, "commit", "-m", "work")
        check("a committed change still counts (it differs from origin/main)", changed_block_dirs(repo) == ["alpha", "gamma"])
        (repo / BLOCKS_REL / "beta" / "block.json").write_text('{"a":1}', encoding="utf-8")
        check("an unstaged edit counts", changed_block_dirs(repo) == ["alpha", "beta", "gamma"])
        (repo / "shared.txt").write_text("y", encoding="utf-8")
        check("a change under an always-all prefix gives None (check everything)", changed_block_dirs(repo, ("shared.txt",)) is None)
        check("an unknown base ref gives None, never an empty list", changed_block_dirs(repo, base_ref="origin/nope") is None)
        check("a tree that holds origin/main contains it", contains_base(repo) is True)
        check("an unknown base ref is None, not False", contains_base(repo, "origin/nope") is None)
        _run(repo, "checkout", "-q", "-b", "side")
        (repo / "other.txt").write_text("z", encoding="utf-8")
        _run(repo, "add", "other.txt")
        _run(repo, "commit", "-m", "side")
        _run(repo, "push", "origin", "HEAD:main")
        _run(repo, "checkout", "-q", "HEAD~1")
        check("a tree behind origin/main does not contain it", contains_base(repo) is False)
    print("self-test:", "FAIL" if failures else "ok")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[4])
    parser.add_argument("--always-all", nargs="*", default=[])
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    dirs = changed_block_dirs(args.repo, tuple(args.always_all))
    print("all" if dirs is None else "\n".join(dirs))
    return 0


if __name__ == "__main__":
    sys.exit(main())
