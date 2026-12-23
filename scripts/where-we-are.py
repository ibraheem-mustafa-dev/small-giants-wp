#!/usr/bin/env python3
"""where-we-are.py — print where each live plan stands; this repo's only status view (there is no status file).

    python scripts/where-we-are.py              # every live plan: name, status, its "Where it stands" section
    python scripts/where-we-are.py --check      # gate: exit 1 when a plan's status is missing, too long or stale
    python scripts/where-we-are.py --self-test

A live plan is a `.md` file directly in `.claude/plans/`. Each opens, right under its title, with `## Where it
stands`: the state today (dated), the next step and what is needed from Bean. Active plans print before parked ones,
newest date first.

--check fails a live plan that lacks the section under its title, whose section is over MAX_CHARS characters, or,
when the plan is active, whose section carries no date or a date more than MAX_LAG_DAYS older than the plan's last
commit. A date is `2026-12-23` or `23 December 2026`; the newest one in the section counts.
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import NamedTuple

REPO = Path(__file__).resolve().parents[1]
HEADING = "## Where it stands"
MAX_CHARS = 1500
MAX_LAG_DAYS = 14
MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December")
DATE_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2}) (" + "|".join(MONTHS) + r") (\d{4})\b")


class Plan(NamedTuple):
    path: Path
    title: str
    status: str
    section: str | None
    date: dt.date | None


def newest_date(text: str) -> dt.date | None:
    """The newest real date written in `text`, or None."""
    found = []
    for y, m, d, day, month, year in DATE_RE.findall(text):
        try:
            found.append(dt.date(int(y), int(m), int(d)) if y else dt.date(int(year), MONTHS.index(month) + 1, int(day)))
        except ValueError:
            continue
    return max(found, default=None)


def read_plan(path: Path) -> Plan:
    text = path.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
    status = ""
    if text.startswith("---\n") and "\n---" in text[4:]:
        front, text = text[4:].split("\n---", 1)
        m = re.search(r"^status:[ \t]*(.*)$", front, re.MULTILINE)
        status = m.group(1).strip().strip("\"'").lower() if m else ""
    title = re.search(r"^# (.+)$", text, re.MULTILINE)
    section = None
    if title:
        rest = text[title.end():].lstrip("\n")
        if rest.startswith(HEADING + "\n"):
            body = rest[len(HEADING) + 1:]
            end = re.search(r"^## ", body, re.MULTILINE)
            section = (body[:end.start()] if end else body).strip()
    return Plan(path, title.group(1).strip() if title else path.stem, status, section,
                newest_date(section) if section else None)


def live_plans(root: Path) -> list[Plan]:
    """Every live plan, active before the rest, newest date first."""
    plans = [read_plan(p) for p in sorted((root / ".claude" / "plans").glob("*.md"))]
    plans.sort(key=lambda p: p.path.name, reverse=True)
    plans.sort(key=lambda p: p.date or dt.date.min, reverse=True)
    plans.sort(key=lambda p: p.status != "active")
    return plans


def last_commit_date(root: Path, path: Path) -> dt.date | None:
    out = subprocess.run(["git", "-C", str(root), "log", "-1", "--format=%cs", "--", path.relative_to(root).as_posix()],
                         capture_output=True, text=True).stdout.strip()
    return dt.date.fromisoformat(out) if out else None


def problems(plans: list[Plan], committed) -> list[str]:
    """What --check refuses. `committed(path)` answers a plan's last commit date, or None."""
    out = []
    for p in plans:
        name = p.path.name
        if p.section is None:
            out.append(f"{name}: no `{HEADING}` section right under its title")
            continue
        if len(p.section) > MAX_CHARS:
            out.append(f"{name}: its section is {len(p.section):,} characters, over {MAX_CHARS:,}")
        if p.status != "active":
            continue
        if p.date is None:
            out.append(f"{name}: its section carries no date")
            continue
        last = committed(p.path)
        if last and (last - p.date).days > MAX_LAG_DAYS:
            out.append(f"{name}: its section is dated {p.date}, {(last - p.date).days} days before the plan's last commit ({last})")
    return out


def report(plans: list[Plan]) -> str:
    blocks = [f"{p.title}\n  .claude/plans/{p.path.name} ({p.status or 'no status'})\n\n{p.section or '(no section)'}" for p in plans]
    return "\n\n---\n\n".join(blocks) if blocks else "no live plans"


def self_test() -> int:
    committed = dt.date(2026, 12, 23)

    def check(body: str, status: str = "active") -> list[str]:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / ".claude" / "plans"
            folder.mkdir(parents=True)
            (folder / "a.md").write_text(f"---\nstatus: {status}\n---\n\n{body}", encoding="utf-8")
            return problems(live_plans(Path(tmp)), lambda _: committed)

    good = f"# A\n\n{HEADING}\n\n- **2026-12-23.** Built.\n\n## Goal\n\nx\n"
    cases = [
        ("a dated section under the title passes", check(good), False),
        ("a written-out date passes", check(good.replace("2026-12-23", "23 December 2026")), False),
        ("a parked plan needs no date", check(f"# A\n\n{HEADING}\n\n- Parked.\n", "parked"), False),
        ("no section fails", check("# A\n\n## Goal\n\nx\n"), True),
        ("a section below another heading fails", check(f"# A\n\n## Goal\n\nx\n\n{HEADING}\n\n2026-12-23\n"), True),
        ("an over-long section fails", check(good.replace("Built.", "x" * MAX_CHARS)), True),
        ("an undated active plan fails", check(good.replace("2026-12-23", "today")), True),
        ("a stale date fails", check(good.replace("2026-12-23", "2026-12-08")), True),
        ("a date at the limit passes", check(good.replace("2026-12-23", "2026-12-09")), False),
    ]
    failures = 0
    for name, found, should_fail in cases:
        ok = bool(found) == should_fail
        failures += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} {name}")
    print("SELF-TEST " + ("PASSED" if not failures else f"FAILED ({failures})"))
    return 1 if failures else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="exit 1 when a plan's status is missing, too long or stale")
    ap.add_argument("--self-test", action="store_true", help="prove the check can fail and pass")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    sys.stdout.reconfigure(encoding="utf-8")
    plans = live_plans(REPO)
    if not args.check:
        print(report(plans))
        return 0
    found = problems(plans, lambda p: last_commit_date(REPO, p))
    for line in found:
        print(f"  FAIL {line}")
    print(f"where-we-are: {len(plans)} live plan(s), {len(found)} problem(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
