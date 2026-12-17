"""render-check.py takes its default browser count from this machine (half the logical CPUs), not from a number set for one PC."""
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "plugins" / "sgs-blocks" / "scripts" / "lib"))
from machine_cores import default_workers  # noqa: E402


def test_default_jobs_follow_the_machine():
    out = subprocess.run([sys.executable, str(REPO / "scripts" / "render-check" / "render-check.py"), "--help"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
    assert f"default {default_workers(0.5)}: half the logical CPUs" in " ".join(out.split())
