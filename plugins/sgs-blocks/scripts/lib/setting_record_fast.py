#!/usr/bin/env python3
"""setting_record_fast.py - the build gate `setting-record/check.py --changed`, with the run-long memos switched on.

WHY: the gate's planning pass (setting-record/changed.py::plan, stamp.py::select and ::passed) hashed every core and
shared file and parsed every shared stylesheet once per block (440,000 input hashes, 64,000 sheet reads of the same
few sheets for 117 blocks), which took minutes of pure Python even when nothing needed rendering. These memos hash a
file once per (path, size, modified time), parse a stylesheet once per text, read a shared sheet once per
(sheet, block shape), and sign each distinct remembered pass once. Same answers: stamp.py::select returns the same
document with and without them (compared on the full tree, 2026-12-17).

WHY HERE AND NOT IN setting-record/: stamp.py::check_hash hashes every module in that folder, so an edit inside it
counts as a change to the check itself: every remembered pass on every machine stops matching, every record's stamp
reads stale, and each machine re-renders about 80 blocks once (the 1,000 to 2,000 s runs of 17 December). This
module changes no behaviour of the check, so it lives outside the hashed set and patches the four functions in memory.

    python scripts/lib/setting_record_fast.py --changed --no-proof      (the arguments are check.py's)
    python scripts/lib/setting_record_fast.py --stamps-current          (pre-deploy gate: no committed stamp behind the files)
    python scripts/lib/setting_record_fast.py --self-test               (the memos and the stamps verdict)

WHY --stamps-current: a record's stamp (setting-record/stamp.py) names the inputs its last full check read. A commit that
moves a shared file (media-base.css reaches 66 blocks, class-sgs-container-wrapper.php 26) without refreshing the
stamps leaves `--changed` selecting those blocks on every machine that has not yet rendered them (a 1,000 to 2,000 s
first run in a fresh checkout), and the stamps stay behind until someone pays for `check.py --changed --restamp`. The
build cannot refresh them itself (a stamp says the record was checked in full with the proof, and a build runs without
it), so the gate that stands before a deploy refuses a tree that holds origin/main yet carries a stale stamp: whoever
lands the shared-file change runs the restamp once and commits the records with it. A tree behind origin/main is
skipped (it is not the one that owes the refresh).

UK English throughout.
"""
from __future__ import annotations

import hashlib
import json
import runpy
import sys
from functools import lru_cache
from pathlib import Path

SETTING_RECORD = Path(__file__).resolve().parents[1] / "setting-record"


def install() -> None:
    """Replaces diff.read_css, stamp.file_hash, stamp.sheet_now, stamp.passed and stamp.scripted_reset with memoising
    versions that return what the originals return. Idempotent."""
    if str(SETTING_RECORD) not in sys.path:
        sys.path.insert(0, str(SETTING_RECORD))
    import diff as D
    import stamp as ST

    if getattr(ST, "_memo_installed", False):
        return

    original_read_css = D.read_css

    @lru_cache(maxsize=256)
    def read_css_cached(text: str) -> tuple:
        return tuple(original_read_css(text))

    def read_css(text, media="", out=None, parent=None):
        if media == "" and out is None and parent is None:
            return list(read_css_cached(text))
        return original_read_css(text, media, out, parent)

    D.read_css = read_css

    def stat_key(f: Path):
        st = f.stat()
        return (str(f), st.st_size, st.st_mtime_ns)

    file_hashes: dict = {}
    sheet_texts: dict = {}
    sheet_reach: dict = {}
    original_file_hash, original_sheet_now = ST.file_hash, ST.sheet_now
    original_passed, original_reset = ST.passed, ST.scripted_reset

    def file_hash(f: Path) -> str:
        try:
            key = stat_key(f)
        except OSError:
            return ""
        if key not in file_hashes:
            file_hashes[key] = original_file_hash(f)
        return file_hashes[key]

    def sheet_now(plugin, rel, classes, tags, short):
        f = Path(plugin) / rel
        if not f.is_file():
            return ""
        stat = stat_key(f)
        key = (str(plugin), rel, stat, frozenset(classes), frozenset(tags), short)
        if key not in sheet_reach:
            sheet_reach[key] = original_sheet_now(plugin, rel, classes, tags, short)
        return sheet_reach[key]

    def passed(short, plugin, record, fixtures, fixtures_dir, theme, proof, folder=None, rules=None, check=None):
        """stamp.passed, signing each distinct remembered pass once (a block piles up one pass per edit, and passes that
        read the same inputs sign the same now)."""
        for tier in ("proof",) if proof else ("proof", "plain"):
            signed: dict = {}
            for f in ST._pass_dir(folder).glob(f"{short}.{tier}.*.json"):
                read = json.loads(f.read_text(encoding="utf-8"))
                shape = json.dumps(read, sort_keys=True)
                if shape not in signed:
                    signed[shape] = ST.signature(plugin, record, fixtures, fixtures_dir, theme, rules, check, stamp=read)
                if signed[shape] == f.name.split(".")[-2]:
                    return True
        return False

    def scripted_reset() -> None:
        original_reset()
        sheet_reach.clear()  # a sheet's reach folds in what the scripts name

    ST.file_hash, ST.sheet_now, ST.passed, ST.scripted_reset = file_hash, sheet_now, passed, scripted_reset
    ST._memo_installed = True
    ST._memo_originals = {"file_hash": original_file_hash, "sheet_now": original_sheet_now, "passed": original_passed,
                          "scripted_reset": original_reset, "read_css": original_read_css}


def stale_verdict(reasons: dict, contains_main) -> tuple[int, str]:
    """(exit code, message) for the stamps gate: `reasons` is changed.plan(...)['reasons'] ({block: {'own': [...], 'core':
    [...]}} for each record a change moves); `contains_main` is changed_blocks.contains_base."""
    if not reasons:
        return 0, "setting-record stamps: every committed stamp matches the files"
    if contains_main is not True:
        why = "this tree is behind origin/main" if contains_main is False else "origin/main is not known here"
        return 0, f"setting-record stamps: {len(reasons)} behind the files, not enforced ({why})"
    own = sorted(b for b, r in reasons.items() if r["own"])
    core_only = len(reasons) - len(own)
    shown = ", ".join(f"{b} ({r['own'][0]})" for b, r in sorted(reasons.items()) if r["own"])[:600]
    return 1, (f"FAIL setting-record stamps: {len(own)} record(s) with a moved input of their own and {core_only} with only a "
               f"moved shared file or check, on a tree that holds origin/main. Refresh them once and commit the records "
               f"with the change that moved the file: python plugins/sgs-blocks/scripts/setting-record/check.py --changed "
               f"--restamp. Own: {shown or 'none'}")


def stamps_current() -> int:
    install()
    import changed as CH
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from changed_blocks import contains_base

    plugin = SETTING_RECORD.parents[1]
    plan = CH.plan(plugin, plugin / "scripts" / "data" / "setting-records", SETTING_RECORD / "fixtures.json", remember=False)
    code, message = stale_verdict(plan["reasons"], contains_base(plugin.parents[1]))
    print(message, file=sys.stderr if code else sys.stdout)
    return code


def self_test() -> int:
    import os
    import tempfile

    install()
    import diff as D
    import stamp as ST

    failures: list[str] = []

    def check(name: str, ok: bool) -> None:
        print(f"  {'ok  ' if ok else 'FAIL'} {name}")
        if not ok:
            failures.append(name)

    css = ".a{color:red}@media (min-width:600px){.a .b{margin:1px}}.c{&:hover{color:blue}}"
    original = ST._memo_originals["read_css"]
    first = D.read_css(css)
    check("read_css equals the original", first == original(css))
    first.append("x")
    check("the caller's edit of the list does not reach the memo", D.read_css(css) == original(css))
    check("a call with media or out is passed through", D.read_css(css, "m") == original(css, "m"))

    with tempfile.TemporaryDirectory(prefix="sr-fast-selftest-") as tmp:
        tmp = Path(tmp)
        f = tmp / "a.css"
        f.write_text("one", encoding="utf-8")
        first_hash = ST.file_hash(f)
        check("file_hash equals the original", first_hash == ST._memo_originals["file_hash"](f) and bool(first_hash))
        reads: list = []
        real_read_bytes = Path.read_bytes
        Path.read_bytes = lambda self: (reads.append(self), real_read_bytes(self))[1]
        try:
            ST.file_hash(f)
            check("a second ask does not read the file", reads == [])
            f.write_text("three", encoding="utf-8")
            check("a new size is read again", ST.file_hash(f) != first_hash)
            f.write_text("seven", encoding="utf-8")
            os.utime(f, ns=(1, 1))
            check("the same size with another modified time is read again", ST.file_hash(f) == hashlib.md5(b"seven").hexdigest()[:16])
        finally:
            Path.read_bytes = real_read_bytes
        check("a missing file hashes to ''", ST.file_hash(tmp / "gone.css") == "")

        sheet = tmp / "shared.css"
        sheet.write_text(".sgs-t{color:red}", encoding="utf-8")
        ST.scripted_reset()
        s1 = ST.sheet_now(tmp, "shared.css", ["sgs-t"], ["div"], "")
        check("sheet_now equals the original", s1 == ST._memo_originals["sheet_now"](tmp, "shared.css", ["sgs-t"], ["div"], ""))
        sheet.write_text(".sgs-t{color:blue;margin:0}", encoding="utf-8")
        check("a changed sheet is read again", ST.sheet_now(tmp, "shared.css", ["sgs-t"], ["div"], "") != s1)
        check("a missing sheet is ''", ST.sheet_now(tmp, "gone.css", ["sgs-t"], ["div"], "") == "")

        folder = tmp / "passes"
        folder.mkdir()
        same, other = {"inputs": {"a": "h"}, "classes": ["c"], "tags": ["p"]}, {"inputs": {"a": "h"}, "classes": ["d"], "tags": ["p"]}
        for n, body in enumerate((same, same, same, other)):
            (folder / f"heading.plain.sig{n}.json").write_text(json.dumps(body), encoding="utf-8")
        calls: list = []
        real_signature = ST.signature

        def fake(plugin, record, fixtures, fixtures_dir, theme, rules=None, check=None, stamp=None):
            calls.append(json.dumps(stamp, sort_keys=True))
            return "sig2" if stamp["classes"] == ["c"] else "nothing"

        ST.signature = fake
        try:
            found = ST.passed("heading", tmp, {}, {}, tmp, "", False, folder=folder)
            check("passed finds the matching pass and signs no stamp twice", found and len(calls) == len(set(calls)))
            calls.clear()
            (folder / "heading.plain.sig2.json").unlink()
            check("passed finds nothing when no file is named for the signature", not ST.passed("heading", tmp, {}, {}, tmp, "", False, folder=folder))
            check("each distinct remaining stamp is signed once", len(calls) == len(set(calls)) == 2)
        finally:
            ST.signature = real_signature
    behind = {"sgs/a": {"own": ["media-base.css changed"], "core": []}, "sgs/b": {"own": [], "core": ["the check's code changed"]}}
    check("no stale stamp passes", stale_verdict({}, True)[0] == 0)
    code, text = stale_verdict(behind, True)
    check("a stale stamp on a tree that holds origin/main fails and names the fix", code == 1 and "--restamp" in text and "sgs/a" in text)
    check("a stale stamp on a tree behind origin/main is not enforced", stale_verdict(behind, False)[0] == 0)
    check("a stale stamp with no origin/main known is not enforced", stale_verdict(behind, None)[0] == 0)
    print("self-test:", "FAIL" if failures else "ok")
    return 1 if failures else 0


def main() -> int:
    if sys.argv[1:] == ["--self-test"]:
        return self_test()
    if sys.argv[1:] == ["--stamps-current"]:
        return stamps_current()
    install()
    sys.argv = [str(SETTING_RECORD / "check.py"), *sys.argv[1:]]
    try:
        runpy.run_path(str(SETTING_RECORD / "check.py"), run_name="__main__")
    except SystemExit as stop:
        return stop.code if isinstance(stop.code, int) else (0 if stop.code is None else 1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
