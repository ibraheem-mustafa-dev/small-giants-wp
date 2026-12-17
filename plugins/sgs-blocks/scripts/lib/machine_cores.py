"""machine_cores.py - the default worker or job count of a Python tool, set by the machine it runs on.

A tool that runs several things at once takes its default from the logical processors this machine gives it, never from a number
chosen for one PC, so it stays right on a small laptop and on a 32-core workstation. A limit that comes from outside the machine
(a hosted site's rate limit, a lock on shared state, a disk-space floor) stays in the tool that owns it and is not set here.

  logical_cores()            the logical processors this process may use (the affinity mask where the platform has one), at least 1
  default_workers(share, minimum, cores)
                             that many times `share` (1.0 = every logical processor), rounded down, never below `minimum`
  python plugins/sgs-blocks/scripts/lib/machine_cores.py --self-test
"""
from __future__ import annotations

import os
import sys


def logical_cores() -> int:
    """The logical processors this process may use: os.process_cpu_count() (Python 3.13+, honours the affinity mask), else os.cpu_count()."""
    count = getattr(os, "process_cpu_count", os.cpu_count)()
    return max(1, count or 1)


def default_workers(share: float = 1.0, minimum: int = 1, cores: int | None = None) -> int:
    """`share` of the logical processors (`cores` stands in for the machine's count, for tests), rounded down, at least `minimum`."""
    return max(minimum, int((logical_cores() if cores is None else cores) * share))


def self_test() -> int:
    failures = []

    def check(name: str, got, want) -> None:
        if got != want:
            failures.append(f"{name}: got {got!r}, wanted {want!r}")

    check("one processor per worker", default_workers(1.0, cores=32), 32)
    check("half of them", default_workers(0.5, cores=32), 16)
    check("a quarter, never under the minimum", default_workers(0.25, minimum=2, cores=4), 2)
    check("rounds down", default_workers(0.5, cores=7), 3)
    check("never under one", default_workers(0.1, cores=2), 1)
    check("this machine's count is at least one and no more than os.cpu_count()", 1 <= logical_cores() <= (os.cpu_count() or 1), True)
    check("the default follows the machine", default_workers(), logical_cores())
    print("machine_cores self-test:", "FAIL " + "; ".join(failures) if failures else "ok")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(self_test() if "--self-test" in sys.argv else 0)
