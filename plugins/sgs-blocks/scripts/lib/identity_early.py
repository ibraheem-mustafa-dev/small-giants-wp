"""Stage 14's code read in a process of its own, started before Stage 1 of a whole reseed (sgs-update-v2.py::main).

The read takes database inputs (`identity_markup.load_db_inputs`) and source files. `EarlyRead.take` hands its result
over only when the database inputs Stage 14 loads equal the ones the read was given, no file it opened was written while
it ran, and the caller finds nothing it depends on changed since the run began. Otherwise it says why and Stage 14 reads
the code itself, exactly as with no early read.

The process writes to files in a folder of its own, never to the reseed's output, and ends when the read ends.
"""
from __future__ import annotations

import os
import pickle
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path

WAIT_S = 600


class EarlyRead:
    def __init__(self, db_inputs, repo: Path):
        self.db_inputs = db_inputs
        self.folder = Path(tempfile.mkdtemp(prefix="identity-early-"))
        (self.folder / "in.pkl").write_bytes(pickle.dumps((db_inputs, str(repo))))
        with open(self.folder / "log.txt", "wb") as log:
            self.process = subprocess.Popen([sys.executable, str(Path(__file__).resolve()), str(self.folder)],
                                            stdin=subprocess.DEVNULL, stdout=log, stderr=log)

    def wait(self) -> None:
        """Returns when the read has ended. The seeder calls it before Stage 11 rewrites files the read opens."""
        try:
            self.process.wait(WAIT_S)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()

    def take(self, db_inputs, moved: Callable[[list[str]], list[str]]) -> tuple[tuple | None, str]:
        """((rows, extractor), "") or (None, why not). `moved(opened)` names what changed under a reader of `opened`."""
        try:
            self.wait()
            if self.process.returncode != 0:
                last = (self.folder / "log.txt").read_text(encoding="utf-8", errors="replace").strip().splitlines()[-1:]
                return None, f"it ended with {self.process.returncode}: {' '.join(last)[:200]}"
            if db_inputs != self.db_inputs:
                return None, "the database inputs changed after it started"
            opened, rewritten, rows, extractor = pickle.loads((self.folder / "out.pkl").read_bytes())
            if rewritten:
                return None, f"files it read were written while it ran: {', '.join(rewritten[:5])}"
            if changed := moved(opened):
                return None, f"changed since the run began: {', '.join(changed[:5])}"
            return (rows, extractor), ""
        finally:
            self.stop()

    def stop(self) -> None:
        if self.process.poll() is None:
            self.process.kill()
            self.process.wait()
        shutil.rmtree(self.folder, ignore_errors=True)


def work(folder: Path) -> None:
    """The process's side: the read, the files under the checkout it opened, and which of those were written meanwhile."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from block_identity_facts import derive_from  # noqa: PLC0415

    started = folder / "started"
    started.write_bytes(b"")
    began_ns = started.stat().st_mtime_ns
    db_inputs, repo = pickle.loads((folder / "in.pkl").read_bytes())
    root = os.path.normcase(os.path.abspath(repo)) + os.sep
    opened: set[str] = set()

    def note(event: str, args: tuple) -> None:
        if event == "open" and not isinstance(args[0], int):
            path = os.path.abspath(os.fsdecode(args[0]))
            if os.path.normcase(path).startswith(root) and "__pycache__" not in path:
                opened.add(path)

    sys.addaudithook(note)
    rows, extractor = derive_from(db_inputs)
    read = sorted(opened)  # taken before the stats below, which open nothing
    names = [path[len(root):].replace(os.sep, "/") for path in read]
    rewritten = [name for name, path in zip(names, read) if not os.path.isdir(path) and _written_since(path, began_ns)]
    (folder / "out.pkl").write_bytes(pickle.dumps((names, rewritten, rows, extractor), protocol=pickle.HIGHEST_PROTOCOL))


def _written_since(path: str, began_ns: int) -> bool:
    try:
        return os.stat(path).st_mtime_ns >= began_ns
    except OSError:
        return True


if __name__ == "__main__":
    work(Path(sys.argv[1]))
