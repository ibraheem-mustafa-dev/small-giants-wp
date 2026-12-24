#!/usr/bin/env python3
"""
deploy-small-plugin.py: deploys one of the plugins that has no build step (sgs-client-notes, sgs-consent).

build-deploy.py ships the theme and sgs-blocks, with a webpack build, composer handling and gates those two need. These
plugins are plain PHP, CSS and JavaScript, so this sends the committed files, checks each one on the server, swaps the
plugin in, activates it, loads the home page and purges the page cache. If the site does not load, the copy that was live
before goes back. The last good copy stays as `plugins/.<plugin>.bak`.

It sends what is committed at HEAD (`git archive`), never uncommitted files. A plugin named in the "Requires Plugins"
header is installed from wordpress.org first. A live site needs `--live` as well as its name.

Usage:
    python plugins/sgs-blocks/scripts/deploy-small-plugin.py --plugin sgs-consent --target sgs-test [--dry-run]
"""
from __future__ import annotations

import argparse
import hashlib
import io
import os
import re
import shlex
import subprocess
import sys
import tarfile
import time
from pathlib import Path

import deploy_common as _bd  # the deploy targets and SSH/run helpers build-deploy.py uses

REPO_ROOT = Path(__file__).resolve().parents[3]
PLUGINS = ("sgs-client-notes", "sgs-consent")
NOT_SHIPPED = ("tests/", "scripts/", "CLAUDE.md", "README.md")


def committed_files(plugin: str) -> dict[str, bytes]:
    """Every file of the plugin at HEAD that a site needs, by path inside the plugin."""
    raw = subprocess.run(
        ["git", "archive", "--format=tar", f"HEAD:plugins/{plugin}"], cwd=REPO_ROOT, check=True, capture_output=True
    ).stdout
    files: dict[str, bytes] = {}
    with tarfile.open(fileobj=io.BytesIO(raw)) as tar:
        for member in tar.getmembers():
            if member.isfile() and not member.name.startswith(NOT_SHIPPED):
                files[member.name] = tar.extractfile(member).read()
    return files


def required_plugins(main_file: bytes) -> list[str]:
    """The slugs in the plugin header's "Requires Plugins" line."""
    found = re.search(rb"^\s*\*\s*Requires Plugins:\s*(.+)$", main_file, re.M)
    slugs = [s.strip() for s in found.group(1).decode().split(",")] if found else []
    return [s for s in slugs if re.fullmatch(r"[a-z0-9-]+", s)]


def write_package(plugin: str, files: dict[str, bytes], path: Path) -> None:
    """One tar.gz: the plugin's folder, and a checksum list the server verifies before the swap."""
    sums = "".join(f"{hashlib.sha256(data).hexdigest()}  {plugin}/{name}\n" for name, data in sorted(files.items()))
    with tarfile.open(path, "w:gz") as tar:
        for name, data in [(f"{plugin}/{n}", d) for n, d in sorted(files.items())] + [("expected.sha256", sums.encode())]:
            info = tarfile.TarInfo(name)
            info.size, info.mode, info.mtime = len(data), 0o644, int(time.time())
            tar.addfile(info, io.BytesIO(data))


def remote_command(plugin: str, package: str, target: dict, requires: list[str]) -> str:
    """A shell script: unpack beside the live copy, check it, swap it in, prove the site still loads, and put the old copy
    back if it does not.

    Nothing live is deleted: a replaced or failed copy is moved into this run's own folder, the only thing removed, by a
    fixed name written in here (never a shell variable). A dropped connection does not stop it part-way. WP-CLI calls before the swap skip this plugin, so a broken live
    copy cannot block its own fix."""
    stage = package.removesuffix(".tar.gz")
    wp_content = target["wp_content"]
    live = shlex.quote(f"{wp_content}/plugins/{plugin}")
    old = shlex.quote(f"{wp_content}/plugins/.{plugin}.bak")
    wp = f"wp --path={shlex.quote(wp_content.rsplit('/wp-content', 1)[0])}"
    installs = "\n".join(
        f"{wp} --skip-plugins={plugin} plugin is-active {slug} || {wp} --skip-plugins={plugin} plugin install {slug} --activate"
        for slug in requires
    )
    return f"""set -e
trap '' HUP
cd
mkdir {stage}
trap 'rm -r -- {stage}; rm -- {package}' EXIT
tar -xzf {package} -C {stage}
(cd {stage} && sha256sum -c --quiet expected.sha256)
find {stage}/{plugin} -name '*.php' -print0 | xargs -0 -n1 php -l > /dev/null
{installs}
HAD=no
if [ -e {live} ]; then mv {live} {stage}/previous; HAD=yes; fi
if ! mv {stage}/{plugin} {live}; then
  if [ $HAD = yes ]; then mv {stage}/previous {live}; fi
  exit 1
fi
healthy() {{
  {wp} plugin is-active {plugin} || {wp} plugin activate {plugin} || return 1
  CODE=$(curl -s -o /dev/null -m 40 -w '%{{http_code}}' 'https://{target["host"]}/?deploy-check={stage}')
  echo "home page: $CODE"
  [ "$CODE" -ge 200 ] && [ "$CODE" -lt 500 ]
}}
if ! healthy; then
  mv {live} {stage}/failed
  if [ $HAD = yes ]; then mv {stage}/previous {live}; echo 'PUT BACK the previous copy'; else echo 'REMOVED the new copy'; fi
  exit 1
fi
if [ $HAD = yes ]; then
  if [ -e {old} ]; then mv {old} {stage}/older; fi
  mv {stage}/previous {old}
fi
echo 'LIVE: the new copy'
if {wp} plugin is-active litespeed-cache; then {wp} litespeed-purge all || echo 'WARNING: the page cache was not purged, so visitors may see old pages: purge it by hand'; fi
{wp} cache flush || echo 'WARNING: the object cache was not flushed: run wp cache flush by hand'
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--plugin", choices=PLUGINS, required=True)
    parser.add_argument("--target", choices=sorted(_bd.TARGETS), required=True)
    parser.add_argument("--live", action="store_true", help="Confirm a target that is a client's live site.")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    target = _bd.TARGETS[args.target]
    if target.get("kind") == "live" and not args.live:
        _bd.err(f"{args.target} is a live site: add --live once Bean has agreed this deploy.")
        return 2
    dirty = subprocess.run(
        ["git", "status", "--porcelain", "--", f"plugins/{args.plugin}"], cwd=REPO_ROOT, capture_output=True, text=True
    ).stdout.strip()
    if dirty:
        _bd.err(f"Uncommitted changes would be left out; commit them first:\n{dirty}")
        return 2

    files = committed_files(args.plugin)
    package = f"{args.plugin}-{os.getpid()}-{int(time.time())}.tar.gz"
    command = remote_command(args.plugin, package, target, required_plugins(files[f"{args.plugin}.php"]))
    _bd.log(f"[1/2] {args.plugin}: {len(files)} files to {args.target}")
    local = REPO_ROOT / package
    write_package(args.plugin, files, local)
    try:
        rc = _bd.run(_bd.scp_base_cmd(True, package, package), dry_run=args.dry_run, cwd=REPO_ROOT)
        if rc == 0:
            _bd.log("[2/2] Check, swap, activate, purge")
            rc = _bd.run(_bd.ssh_base_cmd(True) + [command], dry_run=args.dry_run)
    finally:
        local.unlink(missing_ok=True)
    if rc != 0:
        _bd.err(f"failed (exit {rc}). If the lines above say 'LIVE: the new copy', the new copy is live; if not, the one before still is")
        return rc
    _bd.log("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
