#!/usr/bin/env python3
"""db_ahead.py - tell "the framework DB is ahead of this branch" from "this branch is ahead of the DB".

The framework DB is one shared file that follows `origin/main` (dbschema/tree_guard.py refuses a reseed from a
checkout that lacks origin/main). A branch cut before the last reseed therefore sees DB rows for blocks, attributes and
settings its tree has never had, or has in an older shape. A gate that compares the tree with the DB reads every such
difference as the branch's fault, and it is not.

One rule, shared by every gate that reads the DB:

* the tree contains origin/main (state `current`): the DB cannot be ahead, so every difference counts, exactly as on main;
* the tree does not contain origin/main (state `db-ahead`): a difference on a block the branch has not changed since its
  merge-base with origin/main is the DB's lead, not the branch's work, so it is set aside and the gate prints one line
  saying how many and why. A difference on a block the branch changed still counts in full: the DB lacking
  something the branch added (the branch needs a reseed) fails, as it should;
* the branch changed a file the seeder or a derivation reads (the roster, the classifier, the seeder, shared components;
  GLOBAL_PREFIXES) and so may have moved every block's rows: every difference counts;
* git cannot answer (no repository, no origin/main ref; state `unknown`): every difference counts. A gate never
  relaxes on a guess.

Why the DB does not record the commit it was seeded from: tree_guard already guarantees the shared DB is written only from
a tree that contains origin/main, so "this tree does not contain origin/main" is the same test, needs no reseed to
take effect, and a stored commit would be wrong the moment a partial stage run came from another tree.

Python gates call `branch_scope()`; a Node gate runs `python db_ahead.py --json` through db-ahead.js.

    python scripts/lib/db_ahead.py            # print this tree's scope
    python scripts/lib/db_ahead.py --json     # the same as JSON
    python scripts/lib/db_ahead.py --self-test
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, TypeVar

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "dbschema"))
import tree_guard  # noqa: E402

T = TypeVar("T")

# A gate runs beside a dozen others on a loaded machine, where a git call has taken far over tree_guard's 30 seconds;
# a timeout reads as "unknown" and holds the branch to everything, so allow a call two minutes.
GIT_TIMEOUT = 120

PLUGIN = "plugins/sgs-blocks/"
BLOCKS = PLUGIN + "src/blocks/"
# Path prefixes (below the plugin folder) whose change can move rows of every block: what the seeder, the classifier,
# the roster and the derivations read, and the gates' own code. A branch that changes one is held to the full comparison.
GLOBAL_PREFIXES = (
    "scripts/dbschema/", "scripts/sgs-update-v2.py", "scripts/behavioural-analyser/", "scripts/lib/",
    "scripts/db-consistency/", "scripts/wiring-fingerprint", "scripts/check-wiring-fingerprint.py",
    "scripts/inspector-scan/", "scripts/setting-record/",
    "src/blocks/extensions/", "src/components/", "src/shared/", "src/utils/",
)
# scripts/consistency/ holds generators (code, global) beside the files they and the gates write (attr-role-map.json,
# roster.json: outputs of the DB, rewritten by a gate run on a stale branch, so never a reason to hold it to everything).
CODE_ONLY_PREFIXES = ("scripts/consistency/",)
_CODE_SUFFIXES = (".py", ".js", ".mjs", ".php")
# Never a seeder input, whatever the folder.
_INERT_PARTS = ("/tests/", "/fixtures/", "/__pycache__/")
_INERT_SUFFIXES = (".md", ".pyc")


@dataclass(frozen=True)
class Scope:
    mode: str  # current | db-ahead | unknown
    behind: int = 0  # commits on origin/main this tree lacks
    detail: str = ""
    global_paths: tuple = ()
    touched: frozenset = field(default_factory=frozenset)  # block folder names and block names the branch changed

    @property
    def db_ahead(self) -> bool:
        return self.mode == "db-ahead"

    def covers(self, block: str) -> bool:
        """True when a difference on `block` (`sgs/accordion`) is the branch's to answer for."""
        if not self.db_ahead or self.global_paths:
            return True
        # Only a block name (`namespace/name`, alone or in a comma list) can be set aside; "(all)", an effect name or any
        # other label is not a block the DB can be ahead on, so it always counts.
        names = [n for n in re.split(r"[,\s]+", block) if "/" in n]
        if not names:
            return True
        return any(n in self.touched or n.split("/", 1)[-1] in self.touched for n in names)

    def covers_text(self, text: str) -> bool:
        """`covers` for a gate's own key or path: the block it names (`sgs/x::attr`, `src/blocks/x/edit.js`), if it names one."""
        block = block_of(text)
        return True if block is None else self.covers(block)

    def split(self, items: Iterable[T], block_of: Callable[[T], str]) -> tuple[list[T], list[T]]:
        """(counted, set aside): the items the branch answers for, and the ones that are the DB's lead."""
        kept: list[T] = []
        aside: list[T] = []
        for item in items:
            (kept if self.covers(block_of(item)) else aside).append(item)
        return kept, aside

    def line(self, gate: str, aside: int, what: str) -> str:
        return (f"[{gate}] the framework DB is ahead of this branch ({self.behind} commit(s) of origin/main are not in it): "
                f"{aside} {what} on blocks this branch has not changed set aside. Rebase onto origin/main to compare everything.")

    def to_json(self) -> dict:
        return {"mode": self.mode, "behind": self.behind, "detail": self.detail,
                "globalPaths": list(self.global_paths), "touched": sorted(self.touched)}


_KEY_BLOCK = re.compile(r"^(sgs/[A-Za-z0-9_-]+)(?:::|$)")
_PATH_BLOCK = re.compile(r"(?:^|[/\\])blocks[/\\]([A-Za-z0-9_-]+)[/\\]")


def block_of(text: str) -> str | None:
    """The block a gate's key or file path names: `sgs/x::attr` and `.../blocks/x/edit.js` give `sgs/x`; anything else
    (an include, a component, a theme file, `blocks/extensions/`) names no block and so always counts."""
    found = _KEY_BLOCK.match(text)
    if found:
        return found.group(1)
    found = _PATH_BLOCK.search(text)
    if found and found.group(1) != "extensions":
        return "sgs/" + found.group(1)
    return None


def _is_global(path: str) -> bool:
    if not path.startswith(PLUGIN):
        return False
    rel = path[len(PLUGIN):]
    if any(part in "/" + rel for part in _INERT_PARTS) or rel.endswith(_INERT_SUFFIXES):
        return False
    if any(rel.startswith(p) for p in CODE_ONLY_PREFIXES):
        return rel.endswith(_CODE_SUFFIXES)
    return any(rel.startswith(p) for p in GLOBAL_PREFIXES)


def _block_dir(path: str) -> str | None:
    """The block folder a changed path belongs to, or None (extensions/ is a roster, not a block)."""
    if not path.startswith(BLOCKS):
        return None
    head = path[len(BLOCKS):].split("/", 1)
    return head[0] if len(head) == 2 and head[0] != "extensions" else None


def _lines(proc) -> list[str]:
    if proc is None or proc.returncode != 0:
        return []
    return [p for p in proc.stdout.split("\0") if p]


def _block_name(tree: Path, directory: str, base: str) -> str | None:
    """The `name` in a block's block.json now, or at the merge-base when the branch deleted it."""
    path = tree / PLUGIN / "src" / "blocks" / directory / "block.json"
    text = None
    if path.is_file():
        text = path.read_text(encoding="utf-8", errors="replace")
    else:
        shown = tree_guard._git(tree, "show", f"{base}:{BLOCKS}{directory}/block.json", timeout=GIT_TIMEOUT)
        if shown is not None and shown.returncode == 0:
            text = shown.stdout
    try:
        return json.loads(text)["name"] if text else None
    except (ValueError, KeyError, TypeError):
        return None


def branch_scope(tree: Path | None = None) -> Scope:
    """The scope of `tree` (default: the checkout this file is in) against the shared DB."""
    tree = Path(tree) if tree else Path(__file__).resolve().parents[4]
    status = tree_guard.check_tree(tree, timeout=GIT_TIMEOUT)
    if status.state == "unknown":
        return Scope("unknown", detail=status.detail)
    if status.state == "current":
        return Scope("current", detail=status.detail)
    base = tree_guard._git(tree, "merge-base", "HEAD", tree_guard.ORIGIN_REF, timeout=GIT_TIMEOUT)
    if base is None or base.returncode != 0 or not base.stdout.strip():
        return Scope("unknown", detail="git merge-base found no common commit with origin/main")
    base_sha = base.stdout.strip()
    behind = tree_guard._git(tree, "rev-list", "--count", f"HEAD..{tree_guard.ORIGIN_REF}", timeout=GIT_TIMEOUT)
    behind_n = int(behind.stdout.strip() or 0) if behind is not None and behind.returncode == 0 else 0
    # what the branch changed: its commits since the merge-base, its uncommitted edits, its new untracked files
    changed = set(_lines(tree_guard._git(tree, "diff", "--name-only", "-z", base_sha, "HEAD", timeout=GIT_TIMEOUT)))
    changed |= set(_lines(tree_guard._git(tree, "diff", "--name-only", "-z", "HEAD", timeout=GIT_TIMEOUT)))
    changed |= set(_lines(tree_guard._git(tree, "ls-files", "-z", "--others", "--exclude-standard", timeout=GIT_TIMEOUT)))
    touched: set[str] = set()
    for directory in {d for d in map(_block_dir, changed) if d}:
        touched.add(directory)
        name = _block_name(tree, directory, base_sha)
        if name:
            touched.add(name)
    return Scope("db-ahead", behind_n, status.detail, tuple(sorted(p for p in changed if _is_global(p))), frozenset(touched))


# ---------------------------------------------------------------------------------------------------------------
def _run(cmd: list[str], cwd: Path) -> None:
    subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True,
                   env={**__import__("os").environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
                        "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"})


def _write(root: Path, rel: str, text: str) -> None:
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def self_test() -> int:
    """Plant a repository, make main move on past a branch, and check every rule above can fail."""
    failures: list[str] = []

    def expect(label: str, cond: bool) -> None:
        if not cond:
            failures.append(label)

    with tempfile.TemporaryDirectory(prefix="db-ahead-") as tmp:
        root = Path(tmp)
        _run(["git", "init", "-q", "-b", "main"], root)
        bj = lambda name: json.dumps({"name": name})  # noqa: E731
        _write(root, BLOCKS + "alpha/block.json", bj("sgs/alpha"))
        _write(root, BLOCKS + "beta/block.json", bj("sgs/beta"))
        _write(root, PLUGIN + "scripts/lib/x.py", "1\n")
        _run(["git", "add", "-A"], root)
        _run(["git", "commit", "-qm", "base"], root)
        _run(["git", "update-ref", "refs/remotes/origin/main", "HEAD"], root)
        # a branch cut here is current until main moves
        expect("a tree at origin/main is current", branch_scope(root).mode == "current")
        _run(["git", "checkout", "-qb", "work"], root)
        # main moves on without the branch: a new block and a changed block
        _run(["git", "checkout", "-q", "main"], root)
        _write(root, BLOCKS + "gamma/block.json", bj("sgs/gamma"))
        _write(root, BLOCKS + "beta/block.json", json.dumps({"name": "sgs/beta", "v": 2}))
        _run(["git", "add", "-A"], root)
        _run(["git", "commit", "-qm", "main moves"], root)
        _run(["git", "update-ref", "refs/remotes/origin/main", "HEAD"], root)
        _run(["git", "checkout", "-q", "work"], root)
        scope = branch_scope(root)
        expect("a branch behind origin/main is db-ahead", scope.mode == "db-ahead" and scope.behind == 1)
        expect("a block the branch did not change is set aside", not scope.covers("sgs/gamma") and not scope.covers("sgs/beta"))
        expect("a docs-only change keeps the scope narrow", not scope.global_paths)
        # the branch edits alpha (committed), adds delta (untracked), changes a doc
        _write(root, BLOCKS + "alpha/block.json", json.dumps({"name": "sgs/alpha", "v": 9}))
        _run(["git", "commit", "-qam", "edit alpha"], root)
        _write(root, BLOCKS + "delta/block.json", bj("sgs/delta"))
        _write(root, PLUGIN + "scripts/lib/readme.md", "doc\n")
        _write(root, PLUGIN + "scripts/lib/tests/t.py", "t\n")
        _write(root, PLUGIN + "scripts/consistency/attr-role-map.json", "{}\n")
        scope = branch_scope(root)
        expect("a committed edit is the branch's", scope.covers("sgs/alpha") and scope.covers("sgs/alpha, sgs/gamma"))
        expect("a new untracked block is the branch's", scope.covers("sgs/delta"))
        expect("an untouched block stays set aside", not scope.covers("sgs/beta") and not scope.covers("sgs/gamma"))
        expect("a doc, a test file or a generated output is not a global input", not scope.global_paths)
        # a deleted block is still the branch's, named from the merge-base
        (root / BLOCKS / "alpha" / "block.json").unlink()
        _run(["git", "add", "-A"], root)
        _run(["git", "commit", "-qm", "delete alpha"], root)
        expect("a deleted block is the branch's", branch_scope(root).covers("sgs/alpha"))
        # a seeder input changes: everything counts
        _write(root, PLUGIN + "scripts/lib/x.py", "2\n")
        scope = branch_scope(root)
        expect("a changed seeder input makes every block count", scope.global_paths and scope.covers("sgs/gamma"))
        _run(["git", "checkout", "--", PLUGIN + "scripts/lib/x.py"], root)
        _write(root, PLUGIN + "scripts/consistency/build-roster.py", "1\n")
        expect("a changed generator makes every block count", branch_scope(root).covers("sgs/gamma"))
        # no origin/main ref: unknown, everything counts
        _run(["git", "update-ref", "-d", "refs/remotes/origin/main"], root)
        scope = branch_scope(root)
        expect("no origin/main is unknown and strict", scope.mode == "unknown" and scope.covers("sgs/gamma"))
    expect("block_of reads keys and paths", block_of("sgs/x::attr") == "sgs/x"
           and block_of("plugins/sgs-blocks/src/blocks/x/style.css::(file)::chevron") == "sgs/x"
           and block_of("blocks/x/edit.js") == "sgs/x" and block_of("blocks\\x\\edit.js") == "sgs/x"
           and block_of("blocks/extensions/a.js") is None and block_of("includes/a.php::f::b") is None)
    expect("covers_text sets aside only a named untouched block",
           not Scope("db-ahead", 1, "", (), frozenset({"y"})).covers_text("sgs/x::a")
           and Scope("db-ahead", 1, "", (), frozenset({"y"})).covers_text("sgs/y::a")
           and Scope("db-ahead", 1).covers_text("includes/a.php::f"))
    kept, aside = Scope("db-ahead", 3, "", (), frozenset({"a"})).split(["sgs/a", "sgs/b"], lambda s: s)
    expect("split separates counted from set aside", kept == ["sgs/a"] and aside == ["sgs/b"])
    expect("a current scope counts every block", Scope("current").covers("sgs/anything"))
    expect("a label that is not a block name always counts", Scope("db-ahead", 1).covers("(all)") and Scope("db-ahead", 1).covers("fade"))
    if failures:
        print("[db-ahead] SELF-TEST FAILED: " + "; ".join(failures))
        return 1
    print("[db-ahead] self-test OK: 17 checks")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--json", action="store_true", help="print the scope as JSON (db-ahead.js reads this)")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    scope = branch_scope()
    if args.json:
        print(json.dumps(scope.to_json()))
    else:
        print(f"{scope.mode}: behind {scope.behind}, global inputs changed {len(scope.global_paths)}, blocks changed {sorted(scope.touched)} ({scope.detail})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
