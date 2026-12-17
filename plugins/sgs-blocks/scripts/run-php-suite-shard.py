#!/usr/bin/env python3
"""
run-php-suite-shard.py: run one part of the PHPUnit suite, so the six parts run side by side as full-tier gates.

The whole suite takes about 14 minutes in one process. Split into N parts of about equal recorded test time, each part
is one PHPUnit call that the gate runner runs beside the others.

What a part runs: PHPUnit loads every test file the configuration names, exactly as a whole run does, and `--filter`
runs only the test classes of this part's files. Loading every file matters: many test files declare WordPress stubs
(guarded by function_exists) with different bodies, and the first file to load wins, so a part that loaded only its own
files could get a different stub than the whole run and fail (seen on 2026-12-01: FloatingUiCustomiserTest's
get_option() reached SafetyGuardTest ahead of SiteInfoTest's). Loading every file takes about 2.5 s. Each test class
must be named after its file (PHPUnit's own rule); a part refuses to run if PHPUnit lists a class no file is named
after, because no part's filter would run it. Every test file also passes on its own (`--each-alone`), so a part never
depends on which tests ran before it.

How a part is chosen: the test files PHPUnit lists (`--list-test-files`) are weighed by their recorded seconds in
`scripts/data/php-suite-times.json` (a file with no recorded time weighs the median of the recorded ones), then dealt
heaviest first to the lightest part, ties broken by file name and then by part number, so the same files and times
always give the same parts. A new test file joins a part on its first run with no other step.

USAGE (from plugins/sgs-blocks; the caller's working folder does not matter)
    python scripts/run-php-suite-shard.py --shard 1 --of 6      # run part 1 of 6; the exit code is PHPUnit's
    python scripts/run-php-suite-shard.py --of 6 --plan         # print each part's files and weight
    python scripts/run-php-suite-shard.py --times-from J.xml    # rewrite the times file from a whole-suite JUnit log
    python scripts/run-php-suite-shard.py --each-alone          # run every test file in its own process; list the failures
    python scripts/run-php-suite-shard.py --self-test           # prove the split and the JUnit reader

The times file has one writer, `--times-from`. Refresh it from a whole-suite run when the parts drift apart:
    php vendor/bin/phpunit --log-junit E:/sgs-tmp/php-suite.xml
    python scripts/run-php-suite-shard.py --times-from E:/sgs-tmp/php-suite.xml

Each child runs with SGS_NO_SITE=1 (the site-contact guard of any Node helper a test starts), without the record modes
some tests read (SGS_WRITE_PINS, SGS_PIN_WRITE, SGS_UPDATE_SNAPSHOTS: re-record, then skip the assertion), and with
--do-not-cache-result, so parts running side by side never write PHPUnit's shared result cache. Two test files with one
name in different folders are refused: a part filters by class name, so both would run in both parts.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

sys.path.insert(0, str(Path(__file__).resolve().parent / "lib"))
from machine_cores import default_workers  # noqa: E402

_PLUGIN_DIR = Path(__file__).resolve().parent.parent
_TIMES_JSON = _PLUGIN_DIR / "scripts" / "data" / "php-suite-times.json"
_PHPUNIT = ["php", "vendor/bin/phpunit"]
# Parts run side by side, so none writes PHPUnit's shared result cache (.phpunit.cache): a file with six writers.
_RUN = [*_PHPUNIT, "--colors=never", "--do-not-cache-result"]


# The record modes some tests take from the environment (re-record a pin or a snapshot, then skip the assertion): a gate
# never runs in one, so a shell left in record mode cannot turn a part green without asserting.
_RECORD_MODES = ("SGS_WRITE_PINS", "SGS_PIN_WRITE", "SGS_UPDATE_SNAPSHOTS")


def _child_env() -> dict:
    env = {k: v for k, v in os.environ.items() if k not in _RECORD_MODES}
    return dict(env, SGS_NO_SITE="1")


def rel_test_path(path: str) -> str | None:
    """`tests/php/...` for any absolute or relative path to a test file, in forward slashes; None outside tests/."""
    p = path.replace("\\", "/")
    at = p.rfind("/tests/php/")
    if at >= 0:
        return p[at + 1:]
    return p if p.startswith("tests/php/") else None


def list_test_files() -> list[str]:
    """Every test file PHPUnit's configuration names, as `tests/php/...` paths, sorted."""
    proc = subprocess.run(
        [*_PHPUNIT, "--list-test-files", "--colors=never"],
        cwd=str(_PLUGIN_DIR), capture_output=True, text=True, encoding="utf-8", errors="replace", env=_child_env(),
    )
    if proc.returncode != 0:
        sys.exit(f"[php-suite] FATAL: phpunit --list-test-files exited {proc.returncode}:\n{proc.stdout}{proc.stderr}")
    files = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if line.startswith("- "):
            rel = rel_test_path(line[2:].strip())
            if rel:
                files.append(rel)
    if not files:
        sys.exit("[php-suite] FATAL: phpunit listed no test files; an empty part must never read as a pass")
    names: dict[str, list[str]] = {}
    for f in set(files):
        names.setdefault(f.rsplit("/", 1)[-1], []).append(f)
    twins = sorted(", ".join(sorted(v)) for v in names.values() if len(v) > 1)
    if twins:
        sys.exit(f"[php-suite] FATAL: test files share a name ({'; '.join(twins)}); a part filters by class name, so rename one")
    return sorted(set(files))


def load_times() -> dict[str, float]:
    if not _TIMES_JSON.exists():
        return {}
    return {k: float(v) for k, v in json.loads(_TIMES_JSON.read_text(encoding="utf-8"))["files"].items()}


def plan(files: list[str], times: dict[str, float], parts: int) -> list[list[str]]:
    """Deal the files heaviest first to the lightest part. Deterministic: same files and times, same parts."""
    if parts < 1:
        raise ValueError("--of must be at least 1")
    recorded = [times[f] for f in files if f in times]
    fallback = statistics.median(recorded) if recorded else 1.0
    weight = {f: times.get(f, fallback) for f in files}
    loads = [0.0] * parts
    out: list[list[str]] = [[] for _ in range(parts)]
    for f in sorted(files, key=lambda f: (-weight[f], f)):
        k = min(range(parts), key=lambda i: (loads[i], i))
        out[k].append(f)
        loads[k] += weight[f]
    return [sorted(p) for p in out]


def weights_of(part: list[str], times: dict[str, float], files: list[str]) -> float:
    recorded = [times[f] for f in files if f in times]
    fallback = statistics.median(recorded) if recorded else 1.0
    return sum(times.get(f, fallback) for f in part)


def times_from_junit(xml_text: str) -> dict[str, float]:
    """Seconds per test file: the sum of its test cases' times (every <testcase> carries its file)."""
    root = ET.fromstring(xml_text)
    per: dict[str, float] = {}
    for case in root.iter("testcase"):
        rel = rel_test_path(case.get("file", ""))
        if rel is None:
            continue
        per[rel] = per.get(rel, 0.0) + float(case.get("time", "0") or 0)
    return {k: round(v, 3) for k, v in sorted(per.items())}


def do_times_from(path: str) -> int:
    per = times_from_junit(Path(path).read_text(encoding="utf-8"))
    if not per:
        print(f"[php-suite] FATAL: {path} holds no test case with a tests/php file; times file left unchanged")
        return 1
    doc = {
        "about": "Seconds per PHPUnit test file from a whole-suite JUnit log; scripts/run-php-suite-shard.py weighs its "
                 "parts with them. Written only by `run-php-suite-shard.py --times-from <junit.xml>`.",
        "total_s": round(sum(per.values()), 1),
        "files": per,
    }
    _TIMES_JSON.write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"[php-suite] wrote {len(per)} files ({doc['total_s']} s of tests) to {_TIMES_JSON.relative_to(_PLUGIN_DIR).as_posix()}")
    return 0


def do_plan(parts: int) -> int:
    files, times = list_test_files(), load_times()
    for k, part in enumerate(plan(files, times, parts), start=1):
        print(f"part {k} of {parts}: {len(part)} files, {weights_of(part, times, files):.1f} s recorded")
        for f in part:
            print(f"  {f}")
    return 0


def class_filter(files: list[str]) -> str:
    """The --filter regex that runs exactly the test classes named after these files (namespaced or not)."""
    names = sorted(Path(f).stem for f in files)
    bad = [n for n in names if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", n)]
    if bad:
        raise ValueError(f"test file names that are not class names: {bad}")
    # \b: the class name starts the test name or follows its namespace's last backslash, never mid-word.
    return r"/\b(?:" + "|".join(names) + ")::/"


def listed_classes() -> set[str]:
    """The short name of every test class PHPUnit lists (namespace dropped)."""
    proc = subprocess.run([*_PHPUNIT, "--list-tests", "--colors=never"], cwd=str(_PLUGIN_DIR), capture_output=True,
                          text=True, encoding="utf-8", errors="replace", env=_child_env())
    if proc.returncode != 0:
        sys.exit(f"[php-suite] FATAL: phpunit --list-tests exited {proc.returncode}:\n{proc.stdout}{proc.stderr}")
    out = set()
    for line in proc.stdout.splitlines():
        line = line.strip()
        if line.startswith("- ") and "::" in line:
            out.add(line[2:].split("::", 1)[0].rsplit("\\", 1)[-1])
    return out


def do_shard(shard: int, parts: int) -> int:
    if not 1 <= shard <= parts:
        print(f"[php-suite] FATAL: --shard {shard} is outside 1..{parts}")
        return 2
    files, times = list_test_files(), load_times()
    mine = plan(files, times, parts)[shard - 1]
    if not mine:
        print(f"[php-suite] FATAL: part {shard} of {parts} holds no test files ({len(files)} files listed)")
        return 2
    orphans = sorted(listed_classes() - {Path(f).stem for f in files})
    if orphans:
        print(f"[php-suite] FATAL: test classes named after no test file, so no part would run them: {orphans}")
        return 2
    print(f"[php-suite] part {shard} of {parts}: the tests of {len(mine)} of {len(files)} test files, "
          f"{weights_of(mine, times, files):.1f} s recorded", flush=True)
    proc = subprocess.run([*_RUN, "--filter", class_filter(mine)], cwd=str(_PLUGIN_DIR), env=_child_env())
    return proc.returncode


def do_each_alone(jobs: int) -> int:
    """Run every test file in its own PHPUnit process (several at once) and list the ones that fail.

    The parts hold only if each file passes without another file having defined a stub or loaded a plugin file first;
    this is the check for that. It takes about as long as the whole suite divided by the jobs.
    """
    from concurrent.futures import ThreadPoolExecutor

    files = list_test_files()

    def run(f: str) -> tuple[str, int, str]:
        proc = subprocess.run([*_RUN, f], cwd=str(_PLUGIN_DIR), capture_output=True, text=True,
                              encoding="utf-8", errors="replace", env=_child_env())
        return f, proc.returncode, proc.stdout + proc.stderr

    failed = []
    with ThreadPoolExecutor(max(1, jobs)) as pool:
        for f, code, out in pool.map(run, files):
            if code != 0:
                failed.append(f)
                lines = [ln for ln in out.splitlines() if ln.strip()]
                print(f"FAIL {f} (exit {code})")
                for ln in lines[-12:]:
                    print(f"    {ln}")
    print(f"[php-suite] each file alone: {len(files) - len(failed)} of {len(files)} pass"
          + (f"; failing: {' '.join(failed)}" if failed else ""))
    return 1 if failed else 0


def do_self_test() -> int:
    failures: list[str] = []

    def check(name: str, cond: bool, detail: str = "") -> None:
        print(f"  [{'ok' if cond else 'FAIL'}] {name}{(': ' + detail) if detail and not cond else ''}")
        if not cond:
            failures.append(name)

    helped = subprocess.run([sys.executable, str(Path(__file__).resolve()), "--help"], capture_output=True, text=True,
                            encoding="utf-8", errors="replace").stdout
    check("--each-alone runs one test file per logical CPU by default (machine_cores), not a number set for one PC",
          default_workers() >= 1 and f"default: one per logical CPU ({default_workers()})" in " ".join(helped.split()),
          " ".join(helped.split())[-300:])

    files = [f"tests/php/T{i:02d}Test.php" for i in range(20)]
    times = {f: float(i + 1) for i, f in enumerate(files[:18])}  # the last two have no recorded time
    parts = plan(files, times, 6)
    flat = [f for p in parts for f in p]
    check("every file lands in exactly one part", sorted(flat) == sorted(files) and len(flat) == len(set(flat)))
    check("the same input gives the same parts", parts == plan(list(reversed(files)), dict(times), 6))
    loads = [weights_of(p, times, files) for p in parts]
    check("the parts are balanced (largest minus smallest under the heaviest file)",
          max(loads) - min(loads) < max(times.values()), f"loads {loads}")
    med = statistics.median(times.values())
    check("a file with no recorded time weighs the median",
          abs(sum(loads) - (sum(times.values()) + 2 * med)) < 1e-9, f"{sum(loads)} vs {sum(times.values()) + 2 * med}")
    check("ties go to the earlier name and part", plan(["tests/php/B.php", "tests/php/A.php"], {}, 2)
          == [["tests/php/A.php"], ["tests/php/B.php"]])
    check("more parts than files leaves the extra parts empty", [len(p) for p in plan(files[:2], times, 3)] == [1, 1, 0])
    check("one part holds everything", plan(files, times, 1) == [sorted(files)])
    try:
        plan(files, times, 0)
        check("zero parts is refused", False)
    except ValueError:
        check("zero parts is refused", True)

    rx = class_filter(["tests/php/BTest.php", "tests/php/ATest.php"])
    check("the filter names each part's classes, sorted", rx == r"/\b(?:ATest|BTest)::/", rx)
    pat = re.compile(rx[1:-1])
    check("the filter matches a plain and a namespaced class, data sets included",
          all(pat.search(n) for n in ("ATest::test_x", r"SGS\Blocks\Tests\BTest::test_y with data set #0")))
    check("the filter never matches a class that only ends with a part's class name",
          not pat.search("XATest::test_x") and not pat.search("ATestCase::test_x"))
    try:
        class_filter(["tests/php/run-x-standalone.php"])
        check("a file name that is not a class name is refused", False)
    except ValueError:
        check("a file name that is not a class name is refused", True)

    junit = (
        '<?xml version="1.0"?><testsuites><testsuite name="SGS Blocks">'
        '<testsuite name="ATest" file="E:\\wt\\plugins\\sgs-blocks\\tests\\php\\ATest.php">'
        '<testcase name="a" file="E:\\wt\\plugins\\sgs-blocks\\tests\\php\\ATest.php" time="0.5"/>'
        '<testsuite name="ATest::p"><testcase name="p#0" file="E:\\wt\\plugins\\sgs-blocks\\tests\\php\\ATest.php" time="0.25"/></testsuite>'
        '</testsuite>'
        '<testsuite name="BTest" file="/x/plugins/sgs-blocks/tests/php/sub/BTest.php">'
        '<testcase name="b" file="/x/plugins/sgs-blocks/tests/php/sub/BTest.php" time="2"/></testsuite>'
        '</testsuite></testsuites>'
    )
    got = times_from_junit(junit)
    check("the JUnit reader sums each file's cases, data-provider rows included",
          got == {"tests/php/ATest.php": 0.75, "tests/php/sub/BTest.php": 2.0}, str(got))
    check("a path outside tests/php is not a test file", rel_test_path("C:/x/scripts/a.php") is None)

    print(f"[php-suite] self-test: {'PASS' if not failures else 'FAIL ' + ', '.join(failures)}")
    return 1 if failures else 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Run one part of the PHPUnit suite.")
    ap.add_argument("--shard", type=int, metavar="K", help="the part to run, 1-based")
    ap.add_argument("--of", type=int, metavar="N", help="how many parts the suite is split into")
    ap.add_argument("--plan", action="store_true", help="print each part's files instead of running one")
    ap.add_argument("--times-from", metavar="JUNIT_XML", help="rewrite the times file from a whole-suite JUnit log")
    ap.add_argument("--each-alone", action="store_true", help="run every test file in its own process")
    ap.add_argument("--jobs", type=int, default=default_workers(), metavar="N",
                    help=f"with --each-alone, files run at once (default: one per logical CPU ({default_workers()}))")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    if args.self_test:
        return do_self_test()
    if args.each_alone:
        return do_each_alone(args.jobs)
    if args.times_from:
        return do_times_from(args.times_from)
    if not args.of:
        ap.error("--of N is required")
    if args.plan:
        return do_plan(args.of)
    if args.shard is None:
        ap.error("--shard K is required (or --plan)")
    return do_shard(args.shard, args.of)


if __name__ == "__main__":
    raise SystemExit(main())
