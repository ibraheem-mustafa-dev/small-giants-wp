#!/usr/bin/env python3
"""Run every generator of a committed file, in dependency order, those of one wave side by side.

    python scripts/regenerate-generated-files.py             # after a reseed
    python scripts/regenerate-generated-files.py --reseed    # block-source generators, the reseed, then the rest
    python scripts/regenerate-generated-files.py --current local-<name>   # everything a clone run needs current
    python scripts/regenerate-generated-files.py --list

A file a generator rewrote with nothing but a new date is put back as it was. SGS_FRAMEWORK_DB names the database, as for
each generator. The exit code is 1 when any generator failed. The later waves still run unless the one that failed
feeds them (the reseed, the database writer, the role map, the build).

--current does what the clone run's version check asks for (computed-route/lib/run-versions.mjs), in this order: the
block-source generators, the setting records' re-stamp, the reseed and the generators after it, the plugin build, then
the named local site's copy. A record the re-stamp refuses fails the command and is printed; the other steps still run.
"""
from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
PLUGIN = SCRIPTS.parent
REPO = PLUGIN.parents[1]
WORKERS = max(4, (os.cpu_count() or 8) // 4)

# Waves run in order. SOURCE writes files the reseed reads, so it runs before it, one at a time: shop-settings and
# commerce-look add rows to extension-roster.json (commerce-look after the other's), which extension-attributes reads, and
# several write block.json files.
SOURCE = [
    "generate-shop-settings-attributes.js", "generate-commerce-look-table.js", "generate-extension-attributes.js",
    "generate-media-attributes.mjs", "generate-button-attributes.mjs", "generate-carousel-dots-attributes.mjs",
    "generate-svg-allowlist.js", "generate-icons.js", "generate-motion-editor-defs.py", "generate-media-slot-schema.mjs",
    "sync-block-composition.py --write",
]
RESEED = ["sgs-update-v2.py"]
# Writes rows the generators after it read.
DATABASE = ["generate-markup-examples.py"]
# The roster reads the attribute role map.
ROLE_MAP = ["generate-attr-role-map.py"]
FROM_DATABASE = [
    "consistency/build-roster.py", "generate-fx-effects-php.py", "generate-fx-qualifying-blocks.py",
    "generate-motion-presets-json.py", "generate-motion-stagger-columns.py", "generate-motion-base-transitions.py --write",
    "generate-block-reference.py", "generate-handoff-block-list.py", "generate-helper-catalogue.py",
    "generate-tooling-catalogue.py",
]
# --current only. A record is stamped from the block sources SOURCE writes and seeded by the reseed, so it sits between.
RESTAMP = ["setting-record/check.py --changed --restamp"]
BUILD = ["npm run build"]
SYNC = "sync-build.sh"
# Files whose generator writes today's date into them.
DATED = [REPO / ".claude/specs/02-SGS-BLOCKS-REFERENCE.md", PLUGIN / "includes/lucide-icons.php"]
_DATE = re.compile(rb"\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?")


def waves(reseed: bool, site: str | None = None) -> list[list[str]]:
    source = [[step] for step in SOURCE]
    rest = [DATABASE, ROLE_MAP, FROM_DATABASE]
    if site:
        return source + [RESTAMP, RESEED] + rest + [BUILD, [f"{SYNC} {site}"]]
    return source + ([RESEED] if reseed else []) + rest


def command(step: str) -> list[str]:
    name, *args = step.split()
    if "npm" == name:
        return [shutil.which("npm") or "npm", *args]
    if SYNC == name:
        script = (REPO / "scripts" / "local-wp" / SYNC).as_posix()
        inside = subprocess.run(["wsl", "-d", "Ubuntu", "-e", "wslpath", "-a", script], capture_output=True, text=True, check=True).stdout.strip()
        return ["wsl", "-d", "Ubuntu", "-u", "root", "--", "bash", inside, *args]
    return [sys.executable if name.endswith(".py") else "node", str(SCRIPTS / name), *args]


def undated(data: bytes) -> bytes:
    return _DATE.sub(b"<date>", data.replace(b"\r\n", b"\n"))


def keep_dates(files, run) -> list[Path]:
    """Call `run`, then put back each of `files` that differs from before only by a date. Returns those put back."""
    before = {f: f.read_bytes() for f in files if f.is_file()}
    run()
    kept = []
    for f, old in before.items():
        new = f.read_bytes() if f.is_file() else None
        if new is not None and new != old and undated(new) == undated(old):
            f.write_bytes(old)
            kept.append(f)
    return kept


def run_step(step: str) -> tuple[str, int, float, str]:
    started = time.perf_counter()
    done = subprocess.run(command(step), cwd=str(PLUGIN), capture_output=True, text=True, encoding="utf-8", errors="replace")
    return step, done.returncode, time.perf_counter() - started, done.stdout + done.stderr


def said(step: str, output: str) -> list[str]:
    """The last lines a --current step printed: what it restamped, built or copied."""
    if step.split()[0] not in (RESTAMP[0].split()[0], "npm", SYNC):
        return []
    return ["       " + line[:200] for line in output.strip().splitlines()[-4:]]


def run_waves(plan: list[list[str]], runner=run_step, feeding=(RESEED, DATABASE, ROLE_MAP, BUILD)) -> int:
    worst = 0
    for wave in plan:
        failed = False
        with ThreadPoolExecutor(WORKERS) as pool:
            for step, code, secs, output in pool.map(runner, wave):
                print(f"{'ok  ' if code == 0 else 'FAIL'} {secs:6.1f}s  {step}", flush=True)
                for line in said(step, output) if not code else []:
                    print(line, flush=True)
                if code:
                    failed = True
                    print(output[-2000:], flush=True)
        if failed:
            worst = 1
            if wave in feeding:
                break
    return worst


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--reseed", action="store_true")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--current", metavar="local-<name>", help="bring everything a clone run reads current, ending with this local site's copy")
    a = ap.parse_args(argv)
    if a.current is not None and not re.fullmatch(r"local-[a-z0-9-]+", a.current):
        ap.error("--current takes one local site, named local-<name>")
    plan = waves(a.reseed, a.current)
    if a.list:
        for number, wave in enumerate(plan, 1):
            print(f"wave {number}: {', '.join(wave)}")
        return 0
    started = time.perf_counter()
    result: list[int] = []
    kept = keep_dates(DATED, lambda: result.append(run_waves(plan)))
    for f in kept:
        print(f"unchanged but for its date, put back: {f.relative_to(REPO).as_posix()}")
    print(f"{time.perf_counter() - started:.1f}s")
    return result[0]


if __name__ == "__main__":
    sys.exit(main())
