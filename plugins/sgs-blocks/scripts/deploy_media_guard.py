"""Spec 49 §13 deploy refusal: a post-cutover build never ships to a target whose saved content still holds old media attributes.

Post-cutover means some block.json under src/blocks declares `kinds` on a `supports.sgs.mediaElements` entry (the detector's own
marker, `migrate-media-system/mapping.py::any_block_adopted`). The target's saved content is exported over SSH with one read-only
command (`corpus.py::export_command`) and checked by `migrate-media-system/cli.py check --content FILE --active on`.
The detector is always called as a subprocess so this module never imports its generically named modules.
"""
from __future__ import annotations

import gzip
import json
import subprocess
import sys
import tempfile
import threading
from deploy_scratch import scratch_dir
from pathlib import Path

from deploy_common import err, log, ssh_base_cmd

DETECTOR_DIR = Path(__file__).resolve().parent / "migrate-media-system"
FIRST_LINES = 6
_MARKER = "import sys; sys.path.insert(0, sys.argv[1]); import mapping; print(int(bool(mapping.any_block_adopted())))"
_EXPORT = "import sys; sys.path.insert(0, sys.argv[1]); import corpus; print(corpus.export_command(sys.argv[2]))"


def build_is_post_cutover() -> bool:
    out = subprocess.run([sys.executable, "-c", _MARKER, str(DETECTOR_DIR)], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0 or out.stdout.strip() not in ("0", "1"):
        raise RuntimeError(f"cutover marker unreadable: {(out.stderr or out.stdout).strip()[:300]}")
    return out.stdout.strip() == "1"


def export_command_for(wp_root: str) -> str:
    out = subprocess.run([sys.executable, "-c", _EXPORT, str(DETECTOR_DIR), wp_root], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0 or not out.stdout.strip():
        raise RuntimeError(f"export command unavailable: {(out.stderr or '').strip()[:300]}")
    return out.stdout.strip()


def site_base(wp_root: str) -> str | None:
    """The site's own address (`https://host`) from a Hostinger path `.../domains/<host>/public_html`, or None."""
    parts = wp_root.split("/")
    return f"https://{parts[parts.index('domains') + 1]}" if "domains" in parts[:-1] else None


def run_detector(content_file: Path, base: str | None = None) -> subprocess.CompletedProcess:
    """`check --active on` over the export; `base` lets a site-relative image path be read from the site itself."""
    cmd = [sys.executable, str(DETECTOR_DIR / "cli.py"), "check", "--content", str(content_file), "--active", "on"]
    if base:
        cmd += ["--content-base", base]
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")


def parse_export(raw: str) -> list:
    """The export's JSON list: the first line of `raw` that starts with `[` and parses as a list (warnings before it are skipped)."""
    for line in raw.splitlines():
        if line.startswith("["):
            try:
                posts = json.loads(line)
            except ValueError:
                continue
            if isinstance(posts, list):
                return posts
    raise ValueError("no JSON list in the export output")


def verdict(returncode: int, stdout: str, stderr: str = "") -> tuple[bool, str]:
    """(clean, summary): the detector's own count line and its first few offending blocks, or its refusal message."""
    lines = [ln for ln in (stdout + "\n" + stderr).splitlines() if ln.strip()]
    return returncode == 0, "\n".join(lines[: FIRST_LINES + 1])


def fetch_export(use_alias: bool, wp_root: str) -> list:
    """The target's saved-content export as a list of records, fetched over SSH (raises RuntimeError, OSError, EOFError or ValueError).

    The export is the whole saved corpus (70 MB of JSON on indus-test, 17 December): it is gzipped on the server so the
    transfer is about a tenth of the bytes, and `pipefail` keeps a failed export from reading as an empty gzip stream.
    """
    remote = f"set -o pipefail; {export_command_for(wp_root)} | gzip -c"
    out = subprocess.run(ssh_base_cmd(use_alias) + [remote], capture_output=True, timeout=600)
    if out.returncode != 0:
        raise RuntimeError(f"SSH export failed (exit {out.returncode}): {out.stderr.decode('utf-8', 'replace').strip()[:300]}")
    return parse_export(gzip.decompress(out.stdout).decode("utf-8", errors="replace"))


class SavedContentExport:
    """One saved-content export of the target, fetched at most once however many deploy checks ask for it.

    The media guard and the oldshape audit both read the target's saved post content, and over a slow link the fetch is most of
    their time. Both take their records from one of these, so the target is asked once. `records()` is safe to call from several
    threads at once: the first caller fetches, the others wait for that result. A failed fetch is kept, so every caller sees the
    same error and none retries. `fetch` (use_alias, wp_root) -> records is the test seam.
    """

    def __init__(self, use_alias: bool, wp_root: str, fetch=None):
        self.use_alias = use_alias
        self.wp_root = wp_root
        self._fetch = fetch_export if fetch is None else fetch
        self._lock = threading.Lock()
        self._done = False
        self._records: list = []
        self._error: Exception | None = None
        self.fetches = 0

    def records(self) -> list:
        with self._lock:
            if not self._done:
                self.fetches += 1
                try:
                    self._records = self._fetch(self.use_alias, self.wp_root)
                except (RuntimeError, subprocess.SubprocessError, OSError, EOFError, ValueError) as e:
                    self._error = e
                self._done = True
        if self._error is not None:
            raise self._error
        return self._records


def step_media_guard(dry_run: bool, use_alias: bool, target_key: str, wp_content: str, fetch=None, post_cutover=None, export=None) -> int:
    """Return 0 to continue, 1 to refuse. `fetch` and `post_cutover` are test seams; the real ones use SSH and the detector.

    `export` is a `SavedContentExport` shared with the other checks; without one the guard fetches for itself.
    """
    try:
        cutover = build_is_post_cutover() if post_cutover is None else post_cutover
    except RuntimeError as e:
        err(f"[media-guard] {e}")
        return 1
    if not cutover:
        log("[media-guard] SKIPPED: pre-cutover build (no block declares media `kinds`)")
        return 0
    if dry_run:
        log("[media-guard] SKIPPED (--dry-run); would export saved content from the target and run the media detector")
        return 0
    wp_root = wp_content.rsplit("/wp-content", 1)[0]
    log(f"[media-guard] post-cutover build: exporting saved content from {target_key} (read-only)")
    try:
        if fetch is not None:
            posts = parse_export(fetch(target_key))
        elif export is not None:
            posts = export.records()
        else:
            posts = fetch_export(use_alias, wp_root)
    except (RuntimeError, subprocess.SubprocessError, OSError, EOFError, ValueError) as e:
        err(f"[media-guard] {target_key}: cannot read saved content: {e}")
        err("fail-closed on purpose: unchecked saved content cannot be shown free of old media attributes")
        return 1
    with tempfile.TemporaryDirectory(dir=scratch_dir()) as td:
        path = Path(td) / f"{target_key}.json"
        path.write_text(json.dumps(posts), encoding="utf-8")
        res = run_detector(path, site_base(wp_root))
    clean, summary = verdict(res.returncode, res.stdout, res.stderr)
    if clean:
        log(f"[media-guard] PASS: {target_key} saved content ({len(posts)} item(s)) holds no old media attributes")
        return 0
    err(f"[media-guard] REFUSED: target {target_key} still holds old media attributes under this post-cutover build:")
    for ln in summary.splitlines():
        err(f"  {ln}")
    err("deploy-and-migrate (Spec 49 §13: back up, deploy, fix, check, purge, or restore) is what clears this")
    return 1


def self_test() -> list[str]:
    """Clean export passes, one old attribute refuses (negative control), pre-cutover skips. No network."""
    failures: list[str] = []
    good = json.dumps([{"ID": 1, "post_type": "page", "post_name": "a", "post_status": "publish",
                        "post_content": '<!-- wp:sgs/hero {"headline":"x"} /-->'}])
    old = json.dumps([{"ID": 2, "post_type": "page", "post_name": "b", "post_status": "publish",
                       "post_content": '<!-- wp:sgs/hero {"backgroundImage":{"id":5,"url":"https://x/y.jpg"}} /-->'}])
    fail_fetch = (lambda _t: (_ for _ in ()).throw(AssertionError("pre-cutover must not fetch")))
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=fail_fetch, post_cutover=False) != 0:
        failures.append("media guard: a pre-cutover build did not skip")
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=lambda _t: good, post_cutover=True) != 0:
        failures.append("media guard: a clean export was refused")
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=lambda _t: old, post_cutover=True) != 1:
        failures.append("media guard NEGATIVE CONTROL: an export with an old attribute was not refused")
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=lambda _t: "Warning: x [y]\n" + good, post_cutover=True) != 0:
        failures.append("media guard: a warning containing `[` before the JSON list broke the parse")
    unsupported = json.dumps([{"store": "unsupported", "ID": "postmeta:3:_blob", "sub": "", "post_type": "postmeta:_blob",
                               "post_name": "post-1", "post_status": "", "post_content": "", "md5": ""}])
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=lambda _t: unsupported, post_cutover=True) != 1:
        failures.append("media guard NEGATIVE CONTROL: an unsupported record was not refused")
    if step_media_guard(False, False, "t", "/x/wp-content", fetch=lambda _t: "not json", post_cutover=True) != 1:
        failures.append("media guard: an unreadable export did not fail closed")
    if site_base("domains/a.example/public_html") != "https://a.example":
        failures.append("media guard: the site address was not read from a Hostinger path, so a site-relative image reads as refused")
    if site_base("/var/www/local-x") is not None:
        failures.append("media guard NEGATIVE CONTROL: a path with no domains/<host> gave a site address")
    return failures
