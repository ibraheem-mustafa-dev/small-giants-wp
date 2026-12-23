"""One block's parts as the source scanner reads them, importable by name so a process pool can run it."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "block-source-scan"))


def parts_of(folder: str) -> dict:
    from scan import Scan  # noqa: PLC0415
    return Scan(folder).run().to_json()["parts"]
