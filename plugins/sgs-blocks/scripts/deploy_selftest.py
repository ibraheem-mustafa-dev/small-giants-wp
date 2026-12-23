#!/usr/bin/env python3
"""deploy_selftest.py - build-deploy.py --self-test: each case proves a deploy guard rejects its unsafe case,
against temp repos and a temp server folder, never the real tree or a site.
"""
from __future__ import annotations

import contextlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from deploy_scratch import scratch_dir
from pathlib import Path
import deploy_cache  # also puts lib/ on the path
import background_check
import seed_stamp
import deploy_cart_trigger_guard
import deploy_common
import deploy_ship
import deploy_shop_migrate
import deploy_delta
from deploy_common import posix_bash
import deploy_media_guard
import deploy_minify
import deploy_multi
import deploy_qa_tier
import deploy_timing
import deploy_verify

from deploy_common import DEPLOY_ROOTS, FRAMEWORK_THEME_JSON_REL, FULL_PACKAGE_NAME, REPO_ROOT, SNAPSHOT_REL, TARBALL_NAME, TARGETS
from deploy_guards import deploy_roots_for_scope, deployed_dirty_files, resolve_theme_json_payload, split_dirty_by_payload, theme_json_guard_decision, uncommitted_snapshot_md5
from deploy_ship import SHIP_APPLY_FAILED, SHIP_UPLOAD_FAILED, step_ship, upload_resumable, vendor_shell
from deploy_verify import theme_json_verify_result


def snapshot_data_fault(key: str, tgt: dict, root: Path = REPO_ROOT) -> str:
    """The reason a target's snapshot data is wrong, or ''. A client target needs a preparable snapshot, unless it carries
    "snapshot_pending" (a clone target whose client has none yet; its theme deploy aborts closed until one exists)."""
    payload, why = resolve_theme_json_payload(tgt, root)
    pending = bool(tgt.get("snapshot_pending"))
    if payload is None and not pending:
        return f"TARGETS['{key}']: {why}"
    if payload is not None and pending:
        return f"TARGETS['{key}'] is marked snapshot_pending but its snapshot exists: delete the flag"
    return ""


def self_test_theme_json() -> list[str]:
    """Self-test cases 8-15: the client theme.json survives a theme deploy (no network).

    Runs the REAL tar command and the REAL remote extract command against a temp "repo" and a
    temp "server" directory, so it proves the packaged bytes, not a model of them.
    """
    import hashlib
    failures: list[str] = []
    bash = posix_bash()
    if not bash:
        return ["theme.json self-test needs bash on PATH (Git Bash on Windows)"]
    FRAMEWORK = b'{"version": 3, "settings": {"typography": {"fontFamilies": [{"slug": "heading", "fontFamily": "Inter"}]}}}\n'
    SNAPSHOT = b'{"version": 3, "settings": {"typography": {"fontFamilies": [{"slug": "heading", "fontFamily": "\\"Playfair Display\\", serif"}]}}}\n'

    def md5(b: bytes | None) -> str | None:
        return hashlib.md5(b).hexdigest() if b is not None else None

    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-deploy-themejson-") as td:
        base = Path(td)
        repo = base / "repo"
        (repo / "theme" / "sgs-theme").mkdir(parents=True)
        (repo / FRAMEWORK_THEME_JSON_REL).write_bytes(FRAMEWORK)
        (repo / "theme" / "sgs-theme" / "style.css").write_text("/* Theme Name: SGS */\n", encoding="utf-8")
        (repo / "sites" / "acme").mkdir(parents=True)
        (repo / SNAPSHOT_REL.format(client="acme")).write_bytes(SNAPSHOT)

        roots = deploy_delta.roots_for(theme=True, blocks=False)

        def simulate(target: dict, use_payload: bool = True, ship_framework: bool = False) -> tuple[int, bytes | None]:
            """Collect, package and apply exactly as a real full theme deploy does; return (rc, live theme.json).

            ship_framework swaps the framework theme.json into the package after it was written, standing in for
            any way the client's file could fail to reach the staged tree."""
            server = base / f"server-{os.urandom(4).hex()}"
            live = server / "wp-content" / "themes" / "sgs-theme"
            live.mkdir(parents=True)
            live.joinpath("theme.json").write_bytes(SNAPSHOT if target.get("client") else FRAMEWORK)
            payload, _label = resolve_theme_json_payload(target, root=repo)
            if payload is None:
                return 99, live.joinpath("theme.json").read_bytes()
            entries = deploy_delta.collect_payload(repo, theme=True, blocks=False,
                                                   theme_json_payload=payload if use_payload else None)
            plan = deploy_delta.Plan("full", list(entries), [], "self-test", 0, 0)
            pkg = server / "pkg.tgz"
            deploy_delta.write_package(pkg, entries, plan, roots)
            if ship_framework:
                import tarfile
                with tarfile.open(pkg, "r:gz") as t:
                    members = [(m, t.extractfile(m).read()) for m in t.getmembers()]
                with tarfile.open(pkg, "w:gz") as t:
                    for m, data in members:
                        info = tarfile.TarInfo(m.name)
                        data = FRAMEWORK if m.name == deploy_delta.THEME_JSON else data
                        info.size = len(data)
                        t.addfile(info, io.BytesIO(data))
            cmd = deploy_delta.build_remote_apply_cmd("wp-content", roots, "full", "pkg.tgz", "stage")
            rc = subprocess.run([bash, "-c", cmd], cwd=server, capture_output=True, text=True).returncode
            f = live.joinpath("theme.json")
            return rc, (f.read_bytes() if f.exists() else None)

        client_target = {"client": "acme"}
        plain_target = {"client": None}

        # 8. The pre-fix deploy (a theme package without the target's theme.json) can no longer be built: the
        #    collector refuses it. Case 11 is the negative control that the simulation can see a lost snapshot.
        try:
            simulate(client_target, use_payload=False)
            failures.append("a theme package without the target's theme.json was built (the framework one would ship)")
        except deploy_delta.PayloadError:
            pass
        # 9. A theme deploy on a target WITH a client ends with the client snapshot live.
        rc, live = simulate(client_target)
        if rc != 0 or live != SNAPSHOT:
            failures.append(f"client target: live theme.json is not the snapshot after deploy "
                            f"(rc={rc}, live={live!r})")
        # 10. A target with NO client keeps the framework default.
        rc, live = simulate(plain_target)
        if rc != 0 or live != FRAMEWORK:
            failures.append(f"no-client target: live theme.json is not the framework default "
                            f"(rc={rc}, live={live!r})")
        # 11. A staged theme.json that is not the client's FAILS the apply's check, and the live theme (the
        #     client's snapshot) is left untouched — never swapped for the default.
        rc, live = simulate(client_target, ship_framework=True)
        if rc == 0:
            failures.append("framework theme.json staged: the remote apply exited 0 - a lost client theme.json passed green")
        if live != SNAPSHOT:
            failures.append(f"framework theme.json staged: the live theme was swapped anyway (live={live!r})")
        # 12. A named client with no snapshot file fails closed (no framework fallback).
        payload, why = resolve_theme_json_payload({"client": "ghost"}, root=repo)
        if payload is not None:
            failures.append("missing snapshot: resolve fell back to a payload instead of failing closed")
        # 13. An unparseable snapshot fails closed.
        (repo / "sites" / "broken").mkdir()
        (repo / SNAPSHOT_REL.format(client="broken")).write_bytes(b"{not json")
        payload, why = resolve_theme_json_payload({"client": "broken"}, root=repo)
        if payload is not None:
            failures.append("broken snapshot: resolve returned a payload instead of failing closed")
        # 13b. A target's own "snapshot" wins over its client's: two sites of one client ship
        # different theme.json files (eye-care-test against the re-extracted clone snapshot).
        own = SNAPSHOT.replace(b'"version"', b'"_own":1,"version"', 1)
        (repo / "sites" / "acme" / "theme-snapshot-site-b.json").write_bytes(own)
        payload, why = resolve_theme_json_payload(
            {"client": "acme", "snapshot": "sites/acme/theme-snapshot-site-b.json"}, root=repo)
        if payload is None or b'"_own"' not in payload:
            failures.append(f"own snapshot: the target's own snapshot was not shipped ({why})")
        payload, why = resolve_theme_json_payload({"client": "acme"}, root=repo)
        if payload is None or b'"_own"' in payload:
            failures.append("own snapshot: a target without one shipped another target's snapshot")
        # 14. Guard decisions, including the one abort case.
        fw, sn, wc = md5(FRAMEWORK), md5(SNAPSHOT), md5(b"working-copy")
        cases = [
            ((sn, sn, sn), "unchanged"),
            ((fw, sn, sn), "replace"),            # live is the default a past deploy left
            ((None, sn, None), "replace"),        # no theme.json yet
            ((wc, sn, wc), "abort-uncommitted"),  # an uncommitted pushed snapshot is live
            ((fw, sn, wc), "replace"),            # WIP snapshot never pushed: not a reason to block
        ]
        for args_, want in cases:
            got = theme_json_guard_decision(*args_)
            if got != want:
                failures.append(f"guard{args_} -> {got}, expected {want}")
        # 14b. A working copy differing only in line endings holds no uncommitted snapshot; a real edit does.
        if uncommitted_snapshot_md5(SNAPSHOT.replace(b"\n", b"\r\n"), SNAPSHOT) is not None:
            failures.append("guard: a CRLF-only working copy was treated as an uncommitted snapshot")
        if uncommitted_snapshot_md5(SNAPSHOT + b" ", SNAPSHOT) is None:
            failures.append("guard: an edited working copy was not treated as an uncommitted snapshot")
        # 15. Post-deploy verify: mismatch and unreadable both FAIL.
        if theme_json_verify_result(sn, fw) or theme_json_verify_result(sn, None):
            failures.append("verify: a live theme.json that is not the payload passed")
        if not theme_json_verify_result(sn, sn):
            failures.append("verify: a matching live theme.json failed (positive control)")
    # 16. DATA: every real target that names a client has a real, preparable snapshot.
    for key, tgt in TARGETS.items():
        if "client" not in tgt:
            failures.append(f"TARGETS['{key}'] has no 'client' key (use None for the framework default)")
            continue
        fault = snapshot_data_fault(key, tgt)
        if fault:
            failures.append(fault)
    # 16b. The data rule can fail: a client target with no snapshot and no pending flag, and a pending flag on a target whose
    # snapshot exists, are both refused; a flagged target with no snapshot passes (and its deploy still aborts, case 13).
    with tempfile.TemporaryDirectory(dir=scratch_dir()) as td:
        root = Path(td)
        (root / "sites" / "has").mkdir(parents=True)
        (root / "sites" / "has" / "theme-snapshot.json").write_bytes(SNAPSHOT)
        planted = [
            ({"client": "gone"}, True, "a client target with no snapshot and no flag"),
            ({"client": "has", "snapshot_pending": True}, True, "a pending flag on a target whose snapshot exists"),
            ({"client": "gone", "snapshot_pending": True}, False, "a flagged target with no snapshot (positive control)"),
            ({"client": "has"}, False, "a client target with a snapshot (positive control)"),
        ]
        for tgt, should_fail, label in planted:
            if bool(snapshot_data_fault("planted", tgt, root)) != should_fail:
                failures.append(f"case 16b: {label} {'passed' if should_fail else 'was refused'}")
    return failures


def self_test_timing() -> list[str]:
    """Self-test case 19: stage timings, the summary table and the history file (no deploy, no network).

    Every check takes the implementation as an argument and runs twice: against the real
    deploy_timing function (must find nothing wrong) and against a planted faulty copy (must
    find something), so a check that cannot fail is reported as a failure.
    """
    failures: list[str] = []
    sample = {"build": 30.0, "scp": 5.0, "gate-full": 60.0, "verify": 4.0}

    def check_summary(fmt) -> list[str]:
        rows = [(m.group(1).strip(), float(m.group(2)), float(m.group(3)))
                for m in (re.match(r"\[time\] (.+?)\s+(\d+\.\d)\s+(\d+\.\d)%$", ln)
                          for ln in fmt(sample, 99.0).splitlines()) if m and m.group(1).strip() != "TOTAL"]
        problems = []
        if [r[0] for r in rows] != ["gate-full", "build", "scp", "verify"][:len(rows)] or len(rows) < 4:
            problems.append(f"order is not slowest first: {[r[0] for r in rows]}")
        if not 99.0 <= sum(r[2] for r in rows) <= 101.0:
            problems.append(f"percentages sum to {sum(r[2] for r in rows)}, not about 100")
        return problems

    def faulty_fmt(stages, total=None):
        """Same table, but the stage rows come out fastest first."""
        lines = deploy_timing.format_summary(stages, total).splitlines()
        return "\n".join(lines[:2] + lines[2:-1][::-1] + lines[-1:])

    def check_raise(stage_cm) -> list[str]:
        rec: dict[str, float] = {}
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                with stage_cm("boom", recorder=rec):
                    raise ValueError("planted")
        except ValueError:
            return [] if "boom" in rec else ["a stage that raised recorded no time"]
        return ["a stage that raised did not re-raise"]

    @contextlib.contextmanager
    def faulty_stage(name, *, recorder=None):
        yield  # records nothing when the block raises
        deploy_timing.record(name, 0.0, recorder=recorder)

    def entry_of(build) -> dict:
        return build(commit="abc1234", target="t", scope="both", total_s=12.34, stages={"build": 1.26}, dry_run=False)

    def check_entry(build) -> list[str]:
        try:
            data = json.loads(json.dumps(entry_of(build)))
        except (TypeError, ValueError) as exc:
            return [f"history entry is not valid JSON: {exc}"]
        want = {"when", "commit", "target", "scope", "total_s", "stages", "dry_run"}
        return [] if set(data) == want and isinstance(data["stages"], dict) else [f"keys are {sorted(data)}"]

    def faulty_entry(**kw):
        out = deploy_timing.build_entry(**kw)
        out.pop("scope")
        return out

    def run_append(append, entry: dict, path: Path) -> tuple[bool, str]:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            try:
                append(entry, path)
            except Exception as exc:  # noqa: BLE001
                return False, f"raised {type(exc).__name__}"
        return True, buf.getvalue()

    def check_unwritable(append, tmp: Path) -> list[str]:
        ok, out = run_append(append, entry_of(deploy_timing.build_entry), tmp)  # a directory cannot be opened for append
        if not ok:
            return [f"an unwritable history path {out}"]
        return [] if out.count("\n") == 1 and "could not write" in out else [f"expected one log line, got {out!r}"]

    def faulty_append_raises(entry, path=None):
        with open(path, "a", encoding="utf-8") as fh:  # no try/except
            fh.write(json.dumps(entry) + "\n")

    def check_dry(append, tmp: Path) -> list[str]:
        dry = dict(entry_of(deploy_timing.build_entry), dry_run=True)
        run_append(append, dry, tmp)
        wrote_dry = tmp.exists() and tmp.read_text(encoding="utf-8") != ""
        run_append(append, entry_of(deploy_timing.build_entry), tmp)
        lines = tmp.read_text(encoding="utf-8").splitlines() if tmp.exists() else []
        problems = ["a dry run wrote a history line"] if wrote_dry else []
        if len(lines) != 1:
            problems.append(f"a real run should leave exactly one line, found {len(lines)}")
        return problems

    def faulty_append_always(entry, path=None):
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")

    def check_short_commit(fn) -> list[str]:
        """fn(repo) must read that repo's HEAD even when the process sits in another repo."""
        with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-deploy-timing-repo-") as td:
            repo = deploy_qa_tier.make_temp_repo(Path(td) / "repo", {"a.txt": "1\n"})
            want = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=repo, capture_output=True, text=True, check=True).stdout.strip()
            here = os.getcwd()
            os.chdir(REPO_ROOT)
            try:
                got = fn(repo)
            finally:
                os.chdir(here)
        return [] if got == want else [f"read {got!r}, the given directory's HEAD is {want!r}"]

    def faulty_short_commit(repo: Path) -> str:
        out = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=False)
        return out.stdout.strip() or "unknown"  # the process cwd, not the given directory

    def check_together(fn) -> list[str]:
        """fn(jobs) must run the jobs side by side, return their results in the order given, record one stage per job and
        re-raise a job's error once the others have finished."""
        import time as _time  # noqa: PLC0415
        problems: list[str] = []
        finished: list[str] = []

        def nap(tag: str, seconds: float) -> str:
            _time.sleep(seconds)
            finished.append(tag)
            return tag

        def boom() -> str:
            raise RuntimeError("planted")

        deploy_timing.STAGES.clear()
        began = _time.monotonic()
        got = fn([("t-a", nap, ("a", 0.5)), ("t-b", nap, ("b", 0.1)), ("t-c", nap, ("c", 0.5))])
        elapsed = _time.monotonic() - began
        if got != ["a", "b", "c"]:
            problems.append(f"results {got!r}, expected them in the order given")
        if elapsed > 0.9:
            problems.append(f"three 0.5s jobs took {elapsed:.2f}s, so they ran one after the other")
        if sorted(deploy_timing.STAGES) != ["t-a", "t-b", "t-c"]:
            problems.append(f"stages recorded {sorted(deploy_timing.STAGES)!r}, expected one per job")
        finished.clear()
        try:
            fn([("t-x", boom, ()), ("t-y", nap, ("y", 0.3))])
            problems.append("a job's error was swallowed")
        except RuntimeError:
            if finished != ["y"]:
                problems.append("the error was raised before the other job finished")
        deploy_timing.STAGES.clear()
        return problems

    def faulty_together(jobs):
        return [deploy_timing.timed(name, fn, *args) for name, fn, args in jobs]  # one after the other

    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-deploy-timing-") as td:
        base = Path(td)
        cases = [
            ("independent checks run side by side, in order, one stage each, errors re-raised", check_together(deploy_timing.timed_together),
             check_together(faulty_together)),
            ("short_commit reads the given directory's HEAD, not the process cwd", check_short_commit(deploy_timing.short_commit),
             check_short_commit(faulty_short_commit)),
            ("summary slowest first, percentages about 100", check_summary(deploy_timing.format_summary), check_summary(faulty_fmt)),
            ("a raising stage records its time and re-raises", check_raise(deploy_timing.stage), check_raise(faulty_stage)),
            ("history line is valid JSON with the documented keys", check_entry(deploy_timing.build_entry), check_entry(faulty_entry)),
            ("an unwritable history path logs once and never raises", check_unwritable(deploy_timing.append_history, base),
             check_unwritable(faulty_append_raises, base)),
            ("a dry run writes nothing", check_dry(deploy_timing.append_history, base / "dry-real.jsonl"),
             check_dry(faulty_append_always, base / "dry-fault.jsonl")),
        ]
    for label, real_problems, planted_problems in cases:
        print(f"  [timing case] {label}: real={'GREEN' if not real_problems else 'RED'}; "
              f"planted fault={'RED' if planted_problems else 'GREEN (check is vacuous)'}"
              + (f" ({planted_problems[0]})" if planted_problems else ""))
        failures.extend(f"timing: {label}: {p}" for p in real_problems)
        if not planted_problems:
            failures.append(f"timing NEGATIVE CONTROL: {label}: the planted fault was not detected, so the check cannot fail")
    return failures


def self_test_litespeed_probe() -> list[str]:
    """The LiteSpeed probe warns for each option that is on and stays silent when both are off or missing."""
    from deploy_litespeed_probe import litespeed_warnings

    failures: list[str] = []
    both = litespeed_warnings({"litespeed.conf.media-lazy": "1", "litespeed.conf.img_optm-webp": "1"})
    if len(both) != 2:
        failures.append(f"litespeed probe: expected 2 warnings with both on, got {both}")
    one = litespeed_warnings({"litespeed.conf.media-lazy": "1", "litespeed.conf.img_optm-webp": "0"})
    if len(one) != 1 or "media-lazy" not in one[0]:
        failures.append(f"litespeed probe: expected the media-lazy warning only, got {one}")
    if litespeed_warnings({"litespeed.conf.media-lazy": "0", "litespeed.conf.img_optm-webp": ""}) or litespeed_warnings({}):
        failures.append("litespeed probe: warned with both options off or missing")
    return failures


def self_test_purge_legs() -> list[str]:
    """The four cache-purge legs run side by side, and each failure is still reported (no network: ssh and HTTPS are stubbed).

    The stub answers every ssh command after 1s with the marker its leg waits for (or none for the leg named in `broken`) and
    writes its start and end times to a file of its own (the calls run at once, and appends to one file interleave on
    Windows), so the legs that each take one call (page cache, pattern cache, migrations) must show overlapping intervals.
    """
    import time as _time  # noqa: PLC0415

    failures: list[str] = []
    stub = (
        "import os,sys,time\n"
        "c=sys.argv[-1]\n"
        "t0=time.time()\n"
        "time.sleep(1)\n"
        "m=[('is-active','Purged OK'),('delete_pattern_cache','SGS-PATTERN-CACHE-CLEARED'),('migrations run','SGS-MIGRATIONS-OK'),('test -e','GONE')]\n"
        "open(os.path.join(os.environ['STUB_LOG'],'%d.txt' % os.getpid()),'w').write(repr(([k for k,_ in m if k in c],t0,time.time())))\n"
        "broken=__import__('os').environ.get('STUB_BROKEN','')\n"
        "for key,out in m:\n"
        "    if key in c and key!=broken:\n"
        "        print(out)\n"
    )

    class _Resp:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def read(self, n):
            return b"SGS-OPCACHE-RESET-OK"

    log_dir = tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-purge-legs-")

    def run(broken: str) -> tuple[int, float, list[str]]:
        lines: list[str] = []
        saved = (deploy_verify.ssh_base_cmd, deploy_verify.urlopen_tls, deploy_verify.log, deploy_verify.err, os.environ.get("STUB_BROKEN"))
        deploy_verify.ssh_base_cmd = lambda use_alias: [sys.executable, "-c", stub, "--"]
        deploy_verify.urlopen_tls = lambda req, label: _Resp()
        deploy_verify.log = lambda msg: lines.append(msg)
        deploy_verify.err = lambda msg: lines.append("ERR " + msg)
        os.environ["STUB_BROKEN"] = broken
        os.environ["STUB_LOG"] = log_dir
        began = _time.monotonic()
        try:
            rc = deploy_verify.step_purge_caches(False, True, "/srv/site/wp-content", "example.test")
        finally:
            elapsed = _time.monotonic() - began
            deploy_verify.ssh_base_cmd, deploy_verify.urlopen_tls, deploy_verify.log, deploy_verify.err = saved[:4]
            if saved[4] is None:
                os.environ.pop("STUB_BROKEN", None)
            else:
                os.environ["STUB_BROKEN"] = saved[4]
        return rc, elapsed, lines

    rc, _elapsed, lines = run("")
    if rc != 0 or not any("all layers clear" in line for line in lines):
        failures.append(f"purge legs: all four answering did not end in 'all layers clear': {lines}")
    calls = [eval(path.read_text(encoding="utf-8")) for path in Path(log_dir).glob("*.txt")]  # noqa: S307 - our own stub's repr()
    spans = [(t0, t1) for text, t0, t1 in calls if set(text) & {"is-active", "delete_pattern_cache", "migrations run"}][:3]
    if len(spans) != 3 or max(a for a, _ in spans) >= min(b for _, b in spans):
        failures.append(f"purge legs: the page-cache, pattern-cache and migration calls did not overlap in time: {spans}")
    shutil.rmtree(log_dir, ignore_errors=True)
    for broken, want in (("is-active", "page-cache purge did not confirm"), ("delete_pattern_cache", "theme pattern cache did not clear"),
                         ("migrations run", "pending SGS migrations did not run")):
        _, _, lines = run(broken)
        if not any(want in line for line in lines):
            failures.append(f"purge legs: with the {broken} leg silent, '{want}' was not reported: {lines}")
        if broken != "migrations run" and not any("NOT FULLY PURGED" in line for line in lines):
            failures.append(f"purge legs: with the {broken} leg silent, the run did not say it was not fully purged")
    return failures


def self_test_oldshape_fetch() -> list[str]:
    """The oldshape audit's content fetch through gzip: the post list survives the round trip with a notice ahead of it, a failing
    `wp` keeps its own exit code, and an answer that is not gzip fails closed (a local bash plays the server; no network)."""
    import deploy_guards  # noqa: PLC0415

    failures: list[str] = []
    bash = posix_bash()
    if not bash:
        return ["oldshape fetch: no bash on this machine to play the server"]
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-oldshape-fetch-") as td:
        bin_dir = Path(td) / "bin"
        bin_dir.mkdir()
        (bin_dir / "wp").write_text(
            "#!/bin/sh\n"
            "[ -n \"$FAKE_WP_FAIL\" ] && exit 3\n"
            "echo 'PHP Notice: something'\n"
            "echo '[{\"ID\":7,\"post_content\":\"<!-- wp:sgs/hero /-->\"},{\"ID\":8,\"post_content\":\"\"}]'\n",
            encoding="utf-8", newline="\n")
        saved = deploy_guards.ssh_base_cmd
        real_run = subprocess.run
        env_base = dict(os.environ, PATH=str(bin_dir) + os.pathsep + os.environ.get("PATH", ""))

        def with_env(extra: dict):
            deploy_guards.ssh_base_cmd = lambda use_alias: [bash, "-c"]
            deploy_guards.subprocess.run = lambda cmd, **kw: real_run(cmd, env=dict(env_base, **extra), **kw)
            try:
                return deploy_guards.fetch_stored_posts(True, "cd . && wp post list")
            finally:
                deploy_guards.ssh_base_cmd = saved
                deploy_guards.subprocess.run = real_run

        posts, why = with_env({})
        if not posts or [p["ID"] for p in posts] != [7, 8] or why:
            failures.append(f"oldshape fetch: expected posts 7 and 8 through gzip with a notice ahead of them, got {posts!r} ({why})")
        posts, why = with_env({"FAKE_WP_FAIL": "1"})
        if posts is not None or "exit 3" not in why:
            failures.append(f"oldshape fetch: a failing wp must fail the fetch with its own exit code, got {posts!r} ({why})")
    deploy_guards.ssh_base_cmd = lambda use_alias: [sys.executable, "-c", "import sys;sys.stdout.write('not gzip at all')", "--"]
    try:
        posts, why = deploy_guards.fetch_stored_posts(True, "x")
    finally:
        deploy_guards.ssh_base_cmd = saved
    if posts is not None or "could not read" not in why:
        failures.append(f"oldshape fetch: an answer that is not gzip must fail closed, got {posts!r} ({why})")
    return failures


def self_test_shared_content_fetch() -> list[str]:
    """The media guard and the oldshape audit ask the target for its saved content once, and the side-by-side checks never run more
    jobs at once than the cap allows (no network: a counting fetch plays the target)."""
    import threading  # noqa: PLC0415
    import time as _time  # noqa: PLC0415
    import deploy_guards  # noqa: PLC0415

    failures: list[str] = []
    page = {"store": "posts", "ID": 1, "sub": "", "post_type": "page", "post_name": "a", "post_status": "publish",
            "post_content": "<!-- wp:paragraph --><p>x</p><!-- /wp:paragraph -->", "md5": "x"}
    records = [
        page,
        dict(page, ID=2, post_type="revision"),
        dict(page, ID=3, post_status="trash"),
        dict(page, ID=4, post_status="auto-draft"),
        dict(page, ID=5, post_type="wp_template_part", post_status="publish"),
        dict(page, ID=6, store="postmeta", post_type="postmeta:_k"),
        {"store": "attachments", "files": {}},
    ]

    def run_together(export_cls) -> tuple[int, list]:
        calls: list[int] = []

        def fetch(_alias, _root):
            calls.append(1)
            _time.sleep(0.2)
            return records

        export = export_cls(False, "/x", fetch=fetch)
        seen: list = []
        threads = [threading.Thread(target=lambda: seen.append(export.records())) for _ in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        return len(calls), seen

    class FetchesEveryTime(deploy_media_guard.SavedContentExport):
        """The planted fault: no sharing, each caller fetches for itself."""
        def records(self):
            return self._fetch(self.use_alias, self.wp_root)

    count, seen = run_together(deploy_media_guard.SavedContentExport)
    if count != 1 or len(seen) != 4 or any(r is not records for r in seen):
        failures.append(f"shared content fetch: four callers made {count} fetch(es) and got {len(seen)} result(s), expected one fetch and four results")
    planted, _ = run_together(FetchesEveryTime)
    if planted == 1:
        failures.append("shared content fetch NEGATIVE CONTROL: a copy that fetches for every caller was not told apart from the shared one")

    def broken(_alias, _root):
        broken.calls += 1
        raise RuntimeError("SSH export failed (exit 255): planted")
    broken.calls = 0
    export = deploy_media_guard.SavedContentExport(False, "/x", fetch=broken)
    for _ in range(2):
        try:
            export.records()
            failures.append("shared content fetch: a failed fetch returned records")
        except RuntimeError:
            pass
    if broken.calls != 1:
        failures.append(f"shared content fetch: a failed fetch was retried ({broken.calls} tries), so the second check could see a different answer")

    kept = [p["ID"] for p in deploy_guards.posts_from_export(records)]
    if kept != [1, 5]:
        failures.append(f"oldshape audit: posts read from the export were {kept}, expected [1, 5] (no revision, trash, auto-draft, post meta or attachment map)")

    ok = deploy_media_guard.SavedContentExport(False, "/x", fetch=lambda _a, _r: [page])
    if deploy_media_guard.step_media_guard(False, False, "t", "/x/wp-content", post_cutover=True, export=ok) != 0:
        failures.append("media guard: a clean shared export was refused")
    bad = deploy_media_guard.SavedContentExport(False, "/x", fetch=broken)
    if deploy_media_guard.step_media_guard(False, False, "t", "/x/wp-content", post_cutover=True, export=bad) != 1:
        failures.append("media guard: a failed shared export did not fail closed")
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        shared_rc = deploy_guards.step_oldshape_audit(False, False, "t", "/x/wp-content", export=ok)
        failed_rc = deploy_guards.step_oldshape_audit(False, False, "t", "/x/wp-content", export=bad)
    if shared_rc != 0:
        failures.append(f"oldshape audit: a clean shared export was refused (exit {shared_rc})")
    if failed_rc != 1:
        failures.append("oldshape audit: a failed shared export did not fail closed")
    if ok.fetches != 1:
        failures.append(f"shared content fetch: the media guard and the oldshape audit made {ok.fetches} fetches, expected 1")

    def peak_running(cap) -> int:
        running, peak, lock = [0], [0], threading.Lock()

        def job() -> int:
            with lock:
                running[0] += 1
                peak[0] = max(peak[0], running[0])
            _time.sleep(0.15)
            with lock:
                running[0] -= 1
            return 0

        deploy_timing.timed_together([(f"cap-{i}", job, ()) for i in range(4)], max_workers=cap)
        return peak[0]

    if peak_running(2) != 2:
        failures.append(f"timed_together: with a cap of 2, {peak_running(2)} jobs ran at once, expected exactly 2")
    if peak_running(None) < 3:
        failures.append("timed_together NEGATIVE CONTROL: with no cap the jobs did not run side by side, so the cap check cannot tell")
    return failures


def self_test_motion_qa_args() -> list[str]:
    """Self-test case 20: the motion-QA tier and parallel flags reach `npm run qa:motion` only when set (no deploy, no network).

    Each check runs against the real `step_motion_qa` and against a planted faulty one (must find something).
    """
    failures: list[str] = []
    base = ["npm", "run", "qa:motion"]

    def captured(step, *args) -> list[list[str]]:
        """Run `step` with deploy_verify.run replaced by a recorder, so no npm process ever starts."""
        seen: list[list[str]] = []
        original, saved_env = deploy_verify.run, os.environ.get("SGS_MOTION_QA_FULL_FILE")
        deploy_deadend = tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-qa-record-")  # a full run records its pass: keep that off the real file
        os.environ["SGS_MOTION_QA_FULL_FILE"] = str(Path(deploy_deadend) / "record.json")
        deploy_verify.run = lambda cmd, **kw: seen.append(list(cmd)) or 0
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                step(False, *args)
        finally:
            deploy_verify.run = original
            shutil.rmtree(deploy_deadend, ignore_errors=True)
            if saved_env is None:
                os.environ.pop("SGS_MOTION_QA_FULL_FILE", None)
            else:
                os.environ["SGS_MOTION_QA_FULL_FILE"] = saved_env
        return [[("npm" if c in ("npm", "npm.cmd") else c) for c in cmd] for cmd in seen]

    def check_default(step) -> list[str]:
        got = captured(step)
        return [] if got == [base] else [f"default command is {got}, not {[base]}"]

    def check_flags(step) -> list[str]:
        got = captured(step, "smoke", 3)
        want = [base + ["--", "--tier", "smoke", "--parallel", "3"]]
        return [] if got == want else [f"flagged command is {got}, not {want}"]

    def check_one_flag(step) -> list[str]:
        got = captured(step, "full", 4)
        want = [base + ["--", "--parallel", "4"]]
        return [] if got == want else [f"a parallel-only command is {got}, not {want}"]

    def check_dry(step) -> list[str]:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            step(True, "smoke", 3)
        text = buf.getvalue()
        return [] if "qa:motion -- --tier smoke --parallel 3" in text else [f"dry run did not log the command: {text!r}"]

    def faulty_step(dry_run, tier="full", parallel=1):
        """Always appends both arguments, even at the defaults."""
        return deploy_verify.run(base + ["--", "--tier", tier, "--parallel", str(parallel)], dry_run=False) if not dry_run else 0

    def faulty_dry(dry_run, tier="full", parallel=1):
        """Dry run logs nothing about the command."""
        if dry_run:
            return 0
        return deploy_verify.step_motion_qa(False, tier, parallel)

    real = deploy_verify.step_motion_qa
    cases = [
        ("defaults leave the npm command line unchanged", check_default(real), check_default(faulty_step)),
        ("--tier smoke --parallel 3 adds exactly those arguments after --", check_flags(real), check_flags(lambda d, t="full", p=1: deploy_verify.step_motion_qa(d, "full", p))),
        ("a parallel-only change adds only --parallel", check_one_flag(real), check_one_flag(faulty_step)),
        ("a dry run logs the command it would run", check_dry(real), check_dry(faulty_dry)),
    ]
    for label, real_problems, planted_problems in cases:
        print(f"  [motion-qa args case] {label}: real={'GREEN' if not real_problems else 'RED'}; "
              f"planted fault={'RED' if planted_problems else 'GREEN (check is vacuous)'}"
              + (f" ({planted_problems[0]})" if planted_problems else ""))
        failures.extend(f"motion-qa args: {label}: {p}" for p in real_problems)
        if not planted_problems:
            failures.append(f"motion-qa args NEGATIVE CONTROL: {label}: the planted fault was not detected, so the check cannot fail")
    return failures


def self_test_page_weight() -> list[str]:
    """Self-test case 24: the live page-weight gate enforces when asked or on a release run and reports on every other
    deploy, builds its command, calls an unknown target or an unfinished measurement NOT CHECKED and only logs on a dry
    run (no deploy, no network). Each check is proven red on a planted fault."""
    failures: list[str] = []

    def captured(step, *args) -> tuple[list[list[str]], str]:
        seen: list[list[str]] = []
        original = deploy_verify.run
        deploy_verify.run = lambda cmd, **kw: seen.append([Path(c).name if i < 2 else c for i, c in enumerate(cmd)]) or 0
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                step(*args)
        finally:
            deploy_verify.run = original
        return seen, buf.getvalue()

    node = "node.exe" if os.name == "nt" else "node"
    want = [[node, "check-page-weight.mjs", "--site", "sandybrown", "--check"]]

    def check_wanted(fn) -> list[str]:
        got = [fn(False, "none", False), fn(True, "none", False), fn(False, "full", True), fn(False, "smoke", True)]
        want_modes = ["report", "enforce", "enforce", "skip"]
        return [] if got == want_modes else [f"mode() gave {got}, not {want_modes}"]

    def check_cmd(step) -> list[str]:
        got, _ = captured(step, False, "sandybrown")
        return [] if got == want else [f"command is {got}, not {want}"]

    def check_unknown(step) -> list[str]:
        got, text = captured(step, False, "no-such-target")
        noted = deploy_common.NOTES[:]
        del deploy_common.NOTES[:]
        with contextlib.redirect_stderr(io.StringIO()):
            got, text = captured(step, False, "no-such-target")
        said = " ".join(deploy_common.NOTES)
        deploy_common.NOTES[:] = noted
        return [] if not got and "NOT CHECKED" in said else [f"an unknown target ran {got} / noted {said!r}"]

    def check_dry(step) -> list[str]:
        got, text = captured(step, True, "sandybrown")
        return [] if not got and "check-page-weight.mjs --site sandybrown --check" in text else [f"dry run ran {got} / logged {text!r}"]

    def check_verdicts(step) -> list[str]:
        """(exit code of the gate, mode) -> (step's result, a note saying this)."""
        rows = [(0, "report", 0, ""), (0, "enforce", 0, ""), (1, "report", 0, "WARNING"), (1, "enforce", 1, ""),
                (2, "report", 0, "NOT CHECKED"), (2, "enforce", 0, "NOT CHECKED")]
        problems = []
        original, noted = deploy_verify.run, deploy_common.NOTES[:]
        try:
            for code, mode, want_rc, want_note in rows:
                deploy_verify.run = lambda cmd, **kw: code
                del deploy_common.NOTES[:]
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    rc = step(False, "sandybrown", mode)
                said = " ".join(deploy_common.NOTES)
                if rc != want_rc or (want_note not in said if want_note else said):
                    problems.append(f"exit {code} in {mode} mode gave {rc} and noted {said!r}")
        finally:
            deploy_verify.run = original
            deploy_common.NOTES[:] = noted
        return problems

    def check_bad_data(step) -> list[str]:
        data_file = deploy_verify.REPO_ROOT / "scripts" / "data" / "page-weight.json"
        saved = data_file.read_bytes()
        try:
            data_file.write_text("{ not json", encoding="utf-8")
            try:
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    rc = step(False, "sandybrown")
            except Exception as exc:  # noqa: BLE001 - a crash is the failure this case looks for
                return [f"a malformed data file raised {type(exc).__name__} instead of failing cleanly"]
        finally:
            data_file.write_bytes(saved)
        return [] if rc not in (0, None) else [f"a malformed data file returned {rc}, not a failure"]

    real_step, real_mode = deploy_verify.step_page_weight, deploy_verify.page_weight_mode
    cases = [
        ("reports by default, enforces on --page-weight or a release run", check_wanted(real_mode),
         check_wanted(lambda f, t, s: "enforce" if f else "skip")),
        ("an over-baseline page warns or fails by mode; an unfinished run is NOT CHECKED", check_verdicts(real_step),
         check_verdicts(lambda d, t, m: deploy_verify.run(["node"], dry_run=False))),
        ("the command names the target and --check", check_cmd(real_step),
         check_cmd(lambda d, t: deploy_verify.run(["node", "check-page-weight.mjs", "--site", t], dry_run=False))),
        ("a target with no data entry is NOT CHECKED", check_unknown(real_step),
         check_unknown(lambda d, t: deploy_verify.run(["node", "check-page-weight.mjs", "--site", t, "--check"], dry_run=False))),
        ("a dry run logs the command and runs nothing", check_dry(real_step), check_dry(lambda d, t: deploy_verify.step_page_weight(False, t))),
        ("a malformed data file fails cleanly", check_bad_data(real_step),
         check_bad_data(lambda d, t: __import__("json").loads((deploy_verify.REPO_ROOT / "scripts" / "data" / "page-weight.json").read_text(encoding="utf-8")) and 0)),
    ]
    for label, real_problems, planted_problems in cases:
        print(f"  [page-weight case] {label}: real={'GREEN' if not real_problems else 'RED'}; "
              f"planted fault={'RED' if planted_problems else 'GREEN (check is vacuous)'}")
        failures.extend(f"page-weight: {label}: {p}" for p in real_problems)
        if not planted_problems:
            failures.append(f"page-weight NEGATIVE CONTROL: {label}: the planted fault was not detected, so the check cannot fail")
    return failures


def self_test_shop_check() -> list[str]:
    """Self-test case 31: the after-upload shop check's verdicts (no browser, no network). A FAIL carries its picture, a
    site that was not reached or a crashed browser is NOT CHECKED, a warning is noted and a dry run runs nothing."""
    failures: list[str] = []
    rows = [
        ("a pass", 0, "[shop-check] PASS: ok\n", (0, ""), ""),
        ("no shop", 0, "[shop-check] NO SHOP: none\n", (0, ""), ""),
        ("a warning before a pass", 0, "[shop-check] WARNING: page error before the checkout: x\n[shop-check] PASS: ok\n",
         (0, ""), "page error before the checkout"),
        ("a broken shop", 1, "[shop-check] FAIL: basket: no line\n[shop-check] picture: C:/p.png\n", (1, "C:/p.png"), ""),
        ("an unreachable site", 2, "[shop-check] NOT CHECKED: could not be reached\n", (0, ""), "NOT CHECKED: could not be reached"),
        ("a crash before any verdict", 1, "", (0, ""), "NOT CHECKED"),
    ]
    original, noted = deploy_verify.subprocess.run, deploy_common.NOTES[:]
    try:
        for label, code, out, want, want_note in rows:
            deploy_verify.subprocess.run = lambda cmd, **kw: subprocess.CompletedProcess(cmd, code, out, "")
            del deploy_common.NOTES[:]
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                got = deploy_verify.step_shop_check(False, "sandybrown")
            said = " ".join(deploy_common.NOTES)
            ok = got == want and (want_note in said if want_note else not said)
            print(f"  [shop-check case] {label}: {'GREEN' if ok else 'RED'}")
            if not ok:
                failures.append(f"shop-check: {label}: gave {got} and noted {said!r}")
        ran: list[str] = []
        deploy_verify.subprocess.run = lambda cmd, **kw: ran.append(cmd)
        with contextlib.redirect_stdout(io.StringIO()):
            got = deploy_verify.step_shop_check(True, "sandybrown")
        if ran or got != (0, ""):
            failures.append(f"shop-check: a dry run ran {ran} and gave {got}")
    finally:
        deploy_verify.subprocess.run = original
        deploy_common.NOTES[:] = noted
    return failures


def self_test_image_sizes() -> list[str]:
    """Self-test: the live image-sizes gate builds its command for a site with a baseline, skips a site with no data
    entry or no baseline yet, and only logs on a dry run (no deploy, no network). Each check is proven red on a planted
    fault."""
    failures: list[str] = []

    def captured(step, *args) -> tuple[list[list[str]], str]:
        seen: list[list[str]] = []
        original = deploy_verify.run
        deploy_verify.run = lambda cmd, **kw: seen.append([Path(c).name if i < 2 else c for i, c in enumerate(cmd)]) or 0
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                step(*args)
        finally:
            deploy_verify.run = original
        return seen, buf.getvalue()

    node = "node.exe" if os.name == "nt" else "node"
    want = [[node, "check-image-sizes.mjs", "--site", "local-mamas", "--check"]]

    def check_cmd(step) -> list[str]:
        got, _ = captured(step, False, "local-mamas")
        return [] if got == want else [f"command is {got}, not {want}"]

    def check_skips(step) -> list[str]:
        problems = []
        for target, why in (("no-such-target", "no entry"), ("sandybrown", "no baseline")):
            got, text = captured(step, False, target)
            if got or "SKIPPED" not in text:
                problems.append(f"{why}: ran {got} / logged {text!r}")
        return problems

    def check_dry(step) -> list[str]:
        got, text = captured(step, True, "local-mamas")
        return [] if not got and "check-image-sizes.mjs --site local-mamas --check" in text else [f"dry run ran {got} / logged {text!r}"]

    real = deploy_verify.step_image_sizes
    cases = [
        ("the command names the site and --check", check_cmd(real),
         check_cmd(lambda d, t: deploy_verify.run(["node", "check-image-sizes.mjs", "--site", t], dry_run=False))),
        ("a site with no entry or no baseline is skipped", check_skips(real),
         check_skips(lambda d, t: deploy_verify.run(["node", "check-image-sizes.mjs", "--site", t, "--check"], dry_run=False))),
        ("a dry run logs the command and runs nothing", check_dry(real), check_dry(lambda d, t: deploy_verify.step_image_sizes(False, t))),
    ]
    for label, real_problems, planted_problems in cases:
        print(f"  [image-sizes case] {label}: real={'GREEN' if not real_problems else 'RED'}; "
              f"planted fault={'RED' if planted_problems else 'GREEN (check is vacuous)'}")
        failures.extend(f"image-sizes: {label}: {p}" for p in real_problems)
        if not planted_problems:
            failures.append(f"image-sizes NEGATIVE CONTROL: {label}: the planted fault was not detected, so the check cannot fail")
    return failures


def self_test_upload_resume() -> list[str]:
    """Self-test case 21: the tarball upload resumes after a dropped connection (no network).

    A fake server tracks how many bytes of the upload it holds. Each check runs against the real `upload_resumable`
    and against a planted faulty one (must find something).
    """
    failures: list[str] = []
    total = 1000

    def attempt(impl, script, sizes=None, attempts=4, dry_run=False):
        """Run `impl` against a scripted server. `script` is one (exit code, bytes held after) per transfer;
        `sizes` is what the remote reports before each retry (default: the bytes held after the last transfer)."""
        with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-upload-selftest-") as td:
            local = Path(td) / "pack.tar"
            local.write_bytes(b"x" * total)
            state = {"held": None, "verbs": [], "sleeps": 0, "size_calls": 0}
            steps = list(script)

            def runner(cmd, *, dry_run, cwd=None):
                batch = Path(cmd[cmd.index("-b") + 1])
                state["verbs"].append(batch.read_text(encoding="utf-8").split()[0])
                if dry_run or not steps:
                    return 0
                rc, held = steps.pop(0)
                state["held"] = held
                return rc

            def remote_size(use_alias, remote):
                state["size_calls"] += 1
                return state["held"]

            def sleep(_seconds):
                state["sleeps"] += 1

            with contextlib.redirect_stdout(io.StringIO()):
                rc = impl(True, str(local), "pack.tar", dry_run, runner=runner, remote_size=remote_size,
                          attempts=attempts, pause=0, sleep=sleep)
            state["rc"] = rc
            return state

    def faulty_always_put(use_alias, local, remote, dry_run, *, runner, remote_size, attempts, pause, sleep):
        """Restarts from byte zero on every retry."""
        rc = 1
        for _ in range(attempts):
            batch = Path(tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-upload-fault-")) / "b"
            batch.write_text(f'put "{local}" "{remote}"\n', encoding="utf-8")
            rc = runner(["sftp", "-b", str(batch), "hd"], dry_run=dry_run)
            if rc == 0:
                return 0
        return rc

    def faulty_trust_exit_code(use_alias, local, remote, dry_run, *, runner, remote_size, attempts, pause, sleep):
        """Believes a zero exit code without checking the remote size."""
        batch = Path(tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-upload-fault-")) / "b"
        batch.write_text(f'put "{local}" "{remote}"\n', encoding="utf-8")
        return runner(["sftp", "-b", str(batch), "hd"], dry_run=dry_run)

    def faulty_no_limit(use_alias, local, remote, dry_run, *, runner, remote_size, attempts, pause, sleep):
        """Reports success after the attempts run out."""
        upload_resumable(use_alias, local, remote, dry_run, runner=runner, remote_size=remote_size,
                         attempts=attempts, pause=pause, sleep=sleep)
        return 0

    def faulty_reput_any(use_alias, local, remote, dry_run, *, runner, remote_size, attempts, pause, sleep):
        """Resumes with reput whenever the host holds any bytes, even more than the local file has."""
        rc = 1
        for n in range(attempts):
            verb = "put" if n == 0 else ("reput" if remote_size(use_alias, remote) else "put")
            batch = Path(tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-upload-fault-")) / "b"
            batch.write_text(f'{verb} "{local}" "{remote}"\n', encoding="utf-8")
            rc = runner(["sftp", "-b", str(batch), "hd"], dry_run=dry_run)
            if rc == 0:
                return 0
        return rc

    def check_stale_larger_file(impl) -> list[str]:
        got = attempt(impl, [(1, total + 500), (0, total)])
        return [] if got["rc"] == 0 and got["verbs"] == ["put", "put"] else [f"a remote file larger than the local one gave verbs={got['verbs']}, not put then put (reput would append past the end)"]

    def check_first_try(impl) -> list[str]:
        got = attempt(impl, [(0, total)])
        return [] if got["rc"] == 0 and got["verbs"] == ["put"] else [f"first try gave rc={got['rc']} verbs={got['verbs']}"]

    def check_resume(impl) -> list[str]:
        got = attempt(impl, [(1, 300), (0, total)])
        return [] if got["rc"] == 0 and got["verbs"] == ["put", "reput"] else [f"a drop with 300 bytes held gave rc={got['rc']} verbs={got['verbs']}, not put then reput"]

    def check_drop_before_file(impl) -> list[str]:
        got = attempt(impl, [(1, None), (0, total)])
        return [] if got["rc"] == 0 and got["verbs"] == ["put", "put"] else [f"a drop before any file existed gave verbs={got['verbs']}, not put then put"]

    def check_short_file(impl) -> list[str]:
        got = attempt(impl, [(0, 400), (0, total)])
        return [] if got["rc"] == 0 and len(got["verbs"]) == 2 else [f"a zero exit with 400 of {total} bytes held was accepted (verbs={got['verbs']})"]

    def check_gives_up(impl) -> list[str]:
        got = attempt(impl, [(1, 100)] * 3, attempts=3)
        return [] if got["rc"] != 0 and len(got["verbs"]) == 3 else [f"three failed attempts gave rc={got['rc']} after {len(got['verbs'])} transfers"]

    def check_dry(impl) -> list[str]:
        got = attempt(impl, [], dry_run=True)
        return [] if got["rc"] == 0 and got["verbs"] == ["put"] and got["size_calls"] == 0 else [f"dry run gave rc={got['rc']} verbs={got['verbs']} size_calls={got['size_calls']}"]

    real = upload_resumable
    cases = [
        ("a clean upload is one put", check_first_try(real), check_first_try(lambda *a, **k: 0)),
        ("a drop with a partial file resumes with reput", check_resume(real), check_resume(faulty_always_put)),
        ("a leftover remote file larger than the local one is overwritten with put, never resumed", check_stale_larger_file(real), check_stale_larger_file(faulty_reput_any)),
        ("a drop before any file exists starts again with put",check_drop_before_file(real), check_drop_before_file(lambda *a, **k: 1)),
        ("a zero exit with a short remote file is not accepted", check_short_file(real), check_short_file(faulty_trust_exit_code)),
        ("the attempts run out with a failing exit code", check_gives_up(real), check_gives_up(faulty_no_limit)),
        ("a dry run makes one call and no remote check", check_dry(real), check_dry(lambda *a, **k: 1)),
    ]
    for label, real_problems, planted_problems in cases:
        print(f"  [upload resume case] {label}: real={'GREEN' if not real_problems else 'RED'}; "
              f"planted fault={'RED' if planted_problems else 'GREEN (check is vacuous)'}"
              + (f" ({planted_problems[0]})" if planted_problems else ""))
        failures.extend(f"upload resume: {label}: {p}" for p in real_problems)
        if not planted_problems:
            failures.append(f"upload resume NEGATIVE CONTROL: {label}: the planted fault was not detected, so the check cannot fail")
    return failures


def self_test_ship() -> list[str]:
    """Self-test case 26: the real step_ship end to end against a temp server (no network).

    The SSH listing and the remote apply run in bash in the temp server folder; the upload goes through the real
    upload_resumable with a fake sftp that copies the package into that folder. Checks: a dropped connection
    mid-transfer resumes and the deploy completes (planted fault: a one-shot upload, as scp was); a delta whose staged
    tree fails its check swaps nothing and the full package then lands (the first apply must really have failed); a
    changed and a deleted file land in one delta apply.
    """
    import tarfile
    failures: list[str] = []
    bash = posix_bash()
    if not bash:
        return ["ship self-test needs bash on PATH (Git Bash on Windows)"]
    roots = deploy_delta.roots_for(theme=True, blocks=False)
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-ship-selftest-") as td:
        base = Path(td)
        repo = base / "repo"
        (repo / "theme" / "sgs-theme" / "parts").mkdir(parents=True)
        for rel, data in {"theme.json": b'{"v":1}\n', "style.css": b"/* SGS */\n", "parts/header.html": b"<h/>\n",
                          "big.bin": os.urandom(4000)}.items():
            (repo / "theme" / "sgs-theme" / rel).write_bytes(data)
        payload = deploy_delta.collect_payload(repo, theme=True, blocks=False, theme_json_payload=b"{\"client\":1}\n")

        def server_with(tree: dict[str, bytes]) -> Path:
            srv = base / f"srv-{os.urandom(3).hex()}"
            (srv / "wp-content").mkdir(parents=True)
            for rel, data in tree.items():
                f = srv / "wp-content" / rel
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(data)
            return srv

        def live_tree(srv: Path) -> dict[str, bytes]:
            w = srv / "wp-content"
            # The live folder only: the rotation rightly leaves the previous copy in themes/.sgs-theme.bak.
            return {q.relative_to(w).as_posix(): q.read_bytes() for q in sorted((w / "themes" / "sgs-theme").rglob("*"))
                    if q.is_file()} if (w / "themes" / "sgs-theme").is_dir() else {}

        def batch_file(local: str, remote: str) -> str:
            f = Path(tempfile.mkdtemp(dir=scratch_dir(), prefix="sgs-ship-batch-")) / "b"
            f.write_text(f'put "{local}" "{remote}"\n', encoding="utf-8")
            return str(f)

        def ship(srv: Path, *, drop_first: bool, resumable: bool, tamper_first_apply: bool = False,
                 first_apply_rc: int | None = None, after_swap: bool = False) -> tuple[int, dict]:
            state: dict = {"uploads": 0, "apply_rcs": []}

            def lister():
                done = subprocess.run([bash, "-c", deploy_delta.live_listing_cmd("wp-content", roots)], cwd=srv,
                                      capture_output=True)
                return deploy_delta.parse_live_listing(done.stdout, roots)

            def fake_sftp(cmd, *, dry_run, cwd=None):
                words = Path(cmd[cmd.index("-b") + 1]).read_text(encoding="utf-8").split()
                verb, local, remote = words[0], words[1].strip('"'), words[2].strip('"')
                data = (REPO_ROOT / local).read_bytes()
                dest = srv / remote
                state["uploads"] += 1
                if drop_first and state["uploads"] == 1:
                    dest.write_bytes(data[: len(data) // 2])
                    return 255
                if verb == "reput" and dest.exists():
                    dest.write_bytes(dest.read_bytes() + data[dest.stat().st_size:])
                else:
                    dest.write_bytes(data)
                return 0

            def remote_size(use_alias, remote):
                f = srv / remote
                return f.stat().st_size if f.exists() else None

            def uploader(use_alias, local, remote, dry_run):
                if resumable:
                    return upload_resumable(use_alias, local, remote, dry_run, runner=fake_sftp, remote_size=remote_size,
                                            attempts=4, pause=0, sleep=lambda _s: None)
                return fake_sftp(["sftp", "-b", batch_file(local, remote)], dry_run=dry_run)

            def runner(cmd, *, dry_run, cwd=None):
                if first_apply_rc is not None and not state["apply_rcs"]:
                    state["apply_rcs"].append(first_apply_rc)
                    return first_apply_rc
                if tamper_first_apply and not state["apply_rcs"]:
                    pkg = srv / TARBALL_NAME
                    with tarfile.open(pkg, "r:gz") as t:
                        members = [(m, t.extractfile(m).read()) for m in t.getmembers()]
                    with tarfile.open(pkg, "w:gz") as t:
                        for m, data in members:
                            info = tarfile.TarInfo(m.name)
                            data = b"/* tampered */\n" if m.name.endswith("style.css") else data
                            info.size = len(data)
                            t.addfile(info, io.BytesIO(data))
                rc = subprocess.run([bash, "-c", cmd[-1]], cwd=srv, capture_output=True).returncode
                if after_swap and rc == 0:
                    rc = deploy_delta.APPLY_AFTER_SWAP_FAILED
                state["apply_rcs"].append(rc)
                return rc

            try:
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    rc = step_ship(False, True, "wp-content", True, False, payload, lister=lister, uploader=uploader,
                                   runner=runner)
            finally:
                for name in (TARBALL_NAME, FULL_PACKAGE_NAME):
                    (REPO_ROOT / name).unlink(missing_ok=True)
            return rc, state

        want = {p: e.data for p, e in payload.items()}
        old = dict(want)
        old["themes/sgs-theme/style.css"] = b"/* old */\n"
        old["themes/sgs-theme/gone.html"] = b"<old/>\n"

        def drop_case(resumable: bool) -> list[str]:
            srv = server_with({})
            rc, st = ship(srv, drop_first=True, resumable=resumable)
            ok = rc == 0 and live_tree(srv) == want and st["uploads"] >= 2
            return [] if ok else [f"a drop mid-transfer gave rc={rc} after {st['uploads']} transfer(s)"]

        real, planted = drop_case(True), drop_case(False)
        print(f"  [ship case] a dropped connection mid-transfer resumes: real={'GREEN' if not real else 'RED'}; "
              f"planted fault={'RED' if planted else 'GREEN (check is vacuous)'}")
        failures.extend(f"ship: drop resumes: {p}" for p in real)
        if not planted:
            failures.append("ship NEGATIVE CONTROL: a one-shot upload survived a drop, so the check cannot fail")

        srv = server_with(old)
        rc, st = ship(srv, drop_first=False, resumable=True, tamper_first_apply=True)
        fb_ok = rc == 0 and live_tree(srv) == want and len(st["apply_rcs"]) == 2 and st["apply_rcs"][0] != 0
        print(f"  [ship case] a delta failing its check falls back to one full upload: {'GREEN' if fb_ok else 'RED'} "
              f"(apply exits {st['apply_rcs']})")
        if not fb_ok:
            failures.append(f"ship: fallback: rc={rc} applies={st['apply_rcs']} tree_ok={live_tree(srv) == want}")

        # Only a failed staged check may lead to the full upload: after a swap failure (20) or a dropped connection
        # (255) a second apply would replace the .bak, the only rollback copy.
        for code in (deploy_delta.APPLY_SWAP_FAILED, 255):
            srv = server_with(old)
            rc, st = ship(srv, drop_first=False, resumable=True, first_apply_rc=code)
            ok = rc == SHIP_APPLY_FAILED and st["apply_rcs"] == [code]
            print(f"  [ship case] an apply ending {code} stops without a second apply: {'GREEN' if ok else 'RED'}")
            if not ok:
                failures.append(f"ship: exit {code}: rc={rc} applies={st['apply_rcs']}")

        # A failure after the swap leaves the new files live: the deploy carries on (tree check, purge, live checks).
        srv = server_with(old)
        noted = len(deploy_common.NOTES)
        rc, st = ship(srv, drop_first=False, resumable=True, after_swap=True)
        ok = rc == 0 and live_tree(srv) == want and len(st["apply_rcs"]) == 1 and len(deploy_common.NOTES) == noted + 1
        del deploy_common.NOTES[noted:]
        print(f"  [ship case] a failure after the swap carries on with a warning: {'GREEN' if ok else 'RED'}")
        if not ok:
            failures.append(f"ship: after swap: rc={rc} applies={st['apply_rcs']}")

        # A locked package file is a warning, never a stop: the new code is already live.
        class Locked(type(Path())):
            def unlink(self, missing_ok: bool = False) -> None:
                raise PermissionError(32, "being used by another process")

        noted = len(deploy_common.NOTES)
        real_root = deploy_ship.REPO_ROOT
        deploy_ship.REPO_ROOT = Locked(real_root)
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                rc = deploy_ship.step_local_cleanup(False)
        finally:
            deploy_ship.REPO_ROOT = real_root
        ok = rc == 0 and len(deploy_common.NOTES) == noted + 2
        del deploy_common.NOTES[noted:]
        print(f"  [ship case] a locked package file warns and carries on: {'GREEN' if ok else 'RED'}")
        if not ok:
            failures.append(f"ship: locked package: rc={rc}")

        srv = server_with(old)
        rc, st = ship(srv, drop_first=False, resumable=True)
        d_ok = rc == 0 and live_tree(srv) == want and st["apply_rcs"] == [0]
        print(f"  [ship case] a changed and a deleted file land in one delta apply: {'GREEN' if d_ok else 'RED'}")
        if not d_ok:
            failures.append(f"ship: delta: rc={rc} applies={st['apply_rcs']}")
    return failures


def self_test_vendor_shell() -> list[str]:
    """Self-test case 27: the isolated worktree's vendor/ is a real folder whose composer files are its own, so a
    composer write there never reaches the shared checkout, while the packages are still read from it; and its bin/
    is its own, so `php vendor/bin/phpunit` loads the worktree's autoloader, the one tests/php/bootstrap.php loads.
    Planted faults: vendor/ linked whole; bin/ linked like a package folder (phpunit then loads the shared autoloader
    beside the worktree's)."""
    failures: list[str] = []

    def problems_with(build) -> list[str]:
        found = []
        with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-vendor-shell-") as td:
            shared = Path(td) / "shared" / "vendor"
            (shared / "composer").mkdir(parents=True)
            (shared / "spatie" / "color").mkdir(parents=True)
            (shared / "composer" / "autoload_psr4.php").write_text("shared", encoding="utf-8")
            (shared / "autoload.php").write_text("shared", encoding="utf-8")
            (shared / "spatie" / "color" / "Hex.php").write_text("<?php // Hex", encoding="utf-8")
            (shared / "bin").mkdir()
            (shared / "bin" / "phpunit").write_text("<?php // proxy: __DIR__ . '/..'.'/autoload.php'", encoding="utf-8")
            wt = Path(td) / "wt" / "vendor"
            wt.parent.mkdir()
            build(shared, wt)
            (wt / "composer" / "autoload_psr4.php").write_text("worktree", encoding="utf-8")
            (wt / "autoload.php").write_text("worktree", encoding="utf-8")
            if (shared / "composer" / "autoload_psr4.php").read_text(encoding="utf-8") != "shared" or \
                    (shared / "autoload.php").read_text(encoding="utf-8") != "shared":
                found.append("a composer write in the worktree changed the shared checkout's vendor/")
            if not (wt / "spatie" / "color" / "Hex.php").is_file():
                found.append("the worktree cannot read the shared packages")
            proxy = (wt / "bin" / "phpunit").resolve()
            if not proxy.is_file() or shared.resolve() in proxy.parents:
                found.append("vendor/bin is the shared checkout's, so phpunit loads the shared autoloader beside the worktree's")
        return found

    def link_whole(src, dst):
        os.symlink(src, dst, target_is_directory=True)

    def link_bin_too(src, dst):
        dst.mkdir()
        for entry in src.iterdir():
            if entry.name in ("composer", "autoload.php"):
                (shutil.copytree if entry.is_dir() else shutil.copy2)(entry, dst / entry.name)
            else:
                os.symlink(entry, dst / entry.name, target_is_directory=entry.is_dir())

    try:
        real, planted, planted_bin = problems_with(vendor_shell), problems_with(link_whole), problems_with(link_bin_too)
    except OSError as exc:
        return [f"vendor shell: could not create links here ({exc})"]
    print(f"  [vendor case] the worktree's composer writes stay in the worktree: real={'GREEN' if not real else 'RED'}; "
          f"planted fault={'RED' if planted else 'GREEN (check is vacuous)'}")
    failures.extend(f"vendor shell: {p_}" for p_ in real)
    if not planted:
        failures.append("vendor shell NEGATIVE CONTROL: a whole-folder link passed, so the check cannot fail")
    if not any("vendor/bin" in p_ for p_ in planted_bin):
        failures.append("vendor shell NEGATIVE CONTROL: a linked vendor/bin passed, so the check cannot fail")
    return failures


def self_test() -> int:
    """Prove the payload-scoped dirty gate REJECTS the unsafe case, not just the happy path.

    A gate that cannot fail reads green forever. This builds an ISOLATED temp git repo — never the real
    working tree — with two dirty files under a deploy root: one declared as the
    wave's own ``--payload``, one left undeclared (standing in for "another
    track's unrelated modified files").

    Asserts, in order:
      0. The negative control actually LANDED (``git diff --stat`` shows both
         files changed) before trusting any gate output — a write that silently
         no-ops must not read as a pass.
      1. ``deployed_dirty_files()`` detects both dirty files.
      2. POSITIVE CONTROL — declaring the payload file via ``--payload`` removes
         it from ``uncovered`` (this is the deadlock-breaker actually working).
      3. NEGATIVE CONTROL / KNOWN FAILURE — the undeclared file STAYS in
         ``uncovered`` even though a payload was declared (declaring a payload
         does not weaken the guard).
      4. NO PAYLOAD — with NO ``--payload`` at all, both files are uncovered.
    """
    failures: list[str] = []
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-deploy-selftest-") as td:
        repo = Path(td)

        def git(*a: str) -> None:
            subprocess.run(["git", *a], cwd=repo, check=True, capture_output=True, text=True)

        git("init", "-q")
        git("config", "user.email", "selftest@example.invalid")
        git("config", "user.name", "sgs-deploy-selftest")

        payload_dir = repo / "plugins" / "sgs-blocks" / "includes"
        payload_dir.mkdir(parents=True)
        payload_file = payload_dir / "payload-target.php"
        unrelated_file = payload_dir / "unrelated-inflight.php"
        payload_file.write_text("<?php // v1\n", encoding="utf-8")
        unrelated_file.write_text("<?php // v1\n", encoding="utf-8")
        # A THEME file, for the scope cases (5-7): another track's template.
        theme_dir = repo / "theme" / "sgs-theme" / "templates"
        theme_dir.mkdir(parents=True)
        theme_file = theme_dir / "archive.html"
        theme_file.write_text("<!-- v1 -->", encoding="utf-8")
        git("add", "-A")
        git("commit", "-q", "-m", "initial")

        # Modify BOTH — this wave's own payload AND another track's unfinished edit.
        payload_file.write_text("<?php // v2 -- this wave's declared payload\n", encoding="utf-8")
        unrelated_file.write_text("<?php // v2 -- someone else's unfinished edit\n", encoding="utf-8")

        theme_file.write_text("<!-- v2 another track -->", encoding="utf-8")

        # 0. Confirm the plant actually landed. `sed`/write-with-no-effect exits 0
        # on a no-op; check the diff itself, not the write command's return code.
        diffstat = subprocess.run(
            ["git", "diff", "--stat"], cwd=repo, check=False, capture_output=True, text=True,
        ).stdout
        if (
            "payload-target.php" not in diffstat
            or "unrelated-inflight.php" not in diffstat
            or "archive.html" not in diffstat
        ):
            print("[SELF-TEST FAIL] negative control did not land — git diff --stat:")
            print(diffstat)
            return 1

        dirty = deployed_dirty_files(repo_root=repo)
        rel_payload = "plugins/sgs-blocks/includes/payload-target.php"
        rel_unrelated = "plugins/sgs-blocks/includes/unrelated-inflight.php"

        # 1. Both dirty files detected.
        if rel_payload not in dirty or rel_unrelated not in dirty:
            failures.append(f"deployed_dirty_files() did not detect both dirty files: {dirty}")

        # 2. POSITIVE CONTROL: declared payload is covered -> not blocking.
        covered, uncovered = split_dirty_by_payload(
            dirty, ["plugins/sgs-blocks/includes/payload-target.php"]
        )
        if rel_payload not in covered:
            failures.append(
                f"POSITIVE CONTROL FAILED: declared --payload file was not covered "
                f"(deadlock-breaker inert): covered={covered}"
            )

        # 3. NEGATIVE CONTROL / KNOWN FAILURE PROBE: undeclared file must still block.
        if rel_unrelated not in uncovered:
            failures.append(
                f"NEGATIVE CONTROL FAILED: an undeclared dirty file was NOT blocked "
                f"-- this would weaken an earlier change's protection: uncovered={uncovered}"
            )

        # 4. NO PAYLOAD: no --payload at all -> everything blocks.
        covered_none, uncovered_none = split_dirty_by_payload(dirty, [])
        if covered_none:
            failures.append(
                f"BACKWARD-COMPAT FAILED: with no --payload, files were covered anyway: {covered_none}"
            )
        if set(uncovered_none) != set(dirty):
            failures.append(
                f"BACKWARD-COMPAT FAILED: with no --payload, not everything blocked: "
                f"uncovered={uncovered_none} dirty={dirty}"
            )

        # 5. SCOPE: a --blocks-only run must NOT be blocked by a dirty THEME
        #    file — that run cannot write one, so it is not a risk it creates.
        blocks_scope = deploy_roots_for_scope(theme_only=False, blocks_only=True)
        dirty_blocks_only = deployed_dirty_files(repo_root=repo, roots=blocks_scope)
        rel_theme = "theme/sgs-theme/templates/archive.html"
        if rel_theme in dirty_blocks_only:
            failures.append(
                "SCOPE FAILED: a dirty THEME file still blocked a --blocks-only "
                f"deploy, which cannot ship it: {dirty_blocks_only}"
            )

        # 6. NEGATIVE CONTROL for case 5 — scoping must NARROW, not DISABLE. An
        #    in-scope dirty file MUST still block, or the guard has been switched
        #    off and would read green forever.
        if rel_unrelated not in dirty_blocks_only:
            failures.append(
                "SCOPE NEGATIVE CONTROL FAILED: an in-scope dirty file was NOT "
                "detected under --blocks-only -- the scoping disabled the guard "
                f"rather than narrowing it: {dirty_blocks_only}"
            )

        # 7. The narrowing is CONDITIONAL: a FULL deploy still sees the theme
        #    file. Without this, case 5 would also pass if the theme root had
        #    simply been dropped from DEPLOY_ROOTS outright.
        dirty_full = deployed_dirty_files(repo_root=repo, roots=DEPLOY_ROOTS)
        if rel_theme not in dirty_full:
            failures.append(
                "SCOPE FAILED: a FULL deploy did not see the dirty theme file -- "
                f"the theme root is being dropped unconditionally: {dirty_full}"
            )

    failures.extend(self_test_theme_json())
    failures.extend(deploy_cache.self_test())
    failures.extend(background_check.self_test())
    failures.extend(deploy_multi.self_test())
    failures.extend(self_test_timing())
    failures.extend(self_test_motion_qa_args())
    failures.extend(self_test_page_weight())
    failures.extend(self_test_image_sizes())
    failures.extend(self_test_shop_check())
    failures.extend(seed_stamp.self_test())
    failures.extend(self_test_litespeed_probe())
    failures.extend(self_test_purge_legs())
    failures.extend(self_test_oldshape_fetch())
    failures.extend(self_test_shared_content_fetch())
    failures.extend(self_test_upload_resume())
    failures.extend(deploy_delta.self_test())
    failures.extend(deploy_minify.self_test())
    failures.extend(self_test_ship())
    failures.extend(self_test_vendor_shell())
    failures.extend(deploy_qa_tier.self_test())
    failures.extend(deploy_media_guard.self_test())
    failures.extend(deploy_cart_trigger_guard.self_test())
    failures.extend(deploy_shop_migrate.self_test())

    if failures:
        print("[SELF-TEST FAIL]")
        for f in failures:
            print(f"  - {f}")
        return 1

    print("[SELF-TEST PASS]")
    print("  0. negative control confirmed landed via git diff --stat before trusting the gate")
    print("  1. deployed_dirty_files() detects dirty files in an isolated repo")
    print("  2. POSITIVE CONTROL: declared --payload file is covered (deadlock-breaker works)")
    print("  3. NEGATIVE CONTROL (known failure probe): undeclared dirty file stays blocked (intact)")
    print("  4. BACKWARD COMPAT: no --payload => identical to pre-existing all-blocking behaviour")
    print("  5. SCOPE: a dirty THEME file does not block --blocks-only (it cannot ship it)")
    print("  6. SCOPE NEGATIVE CONTROL: an in-scope dirty file STILL blocks --blocks-only")
    print("  7. SCOPE is CONDITIONAL: a full deploy still sees the dirty theme file")
    print("  8. a theme package without the target's theme.json is refused before anything is packaged")
    print("  9. a theme deploy on a target WITH a client ends with the client snapshot live")
    print(" 10. a target with NO client keeps the framework default theme.json")
    print(" 11. a staged theme.json that is not the client's FAILS the apply's check and leaves the live theme untouched")
    print(" 12. a named client with no snapshot fails closed (no framework fallback)")
    print(" 13. an unparseable snapshot fails closed; a target's own snapshot wins over its client's")
    print(" 14. pre-upload guard: aborts only when an UNCOMMITTED pushed snapshot is live")
    print(" 15. post-deploy verify: a live theme.json that is not the payload FAILS")
    print(" 16. every real TARGETS entry names a client whose snapshot prepares")
    print(" 17. deploy_cache: the key follows the tree and the DB, non-isolated runs get none, "
          "a pass restores build/ and its generated files, the packaging lock has one holder, a pass is not recorded when "
          "the DB changes mid-run")
    print(" 18. deploy_multi: `all` and comma lists resolve canary-first, unknown names are "
          "refused, each child gets only its own --target")
    print(" 19. deploy_timing: the summary is slowest first and sums to about 100%, a raising stage still records its time "
          "and re-raises, the history line is valid JSON with the documented keys, an unwritable history path logs one "
          "line and never raises, a dry run writes nothing; each check is proven red on a planted fault")
    print(" 20. motion QA flags: defaults leave the npm command line unchanged, --motion-qa-tier and --motion-qa-parallel add "
          "exactly their arguments after --, a dry run logs the command; each check is proven red on a planted fault")
    print(" 21. motion QA tier: auto picks full with no record, a stale record, an unreachable commit or a changed marquee-related "
          "file (named in the reason) and smoke otherwise; explicit tiers are honoured; a corrupt record reads as none; the record is "
          "written after a passing full run only; the real full-tier-paths.json matches the marquee code and not unrelated blocks; "
          "files shipped uncommitted (dirty or --payload) count as changed, and such a run or a --skip-verify run never records a full pass; "
          "a dry run for a non-canary target reports SKIPPED as a real run does; deploy_timing.short_commit reads the given checkout; "
          "each check is proven red on a planted fault")
    print(" 22. LiteSpeed probe: a warning for each of media-lazy and img_optm-webp that is on, none when both are off or missing")
    print(" 23. media guard: a pre-cutover build skips, a clean export passes, an export with one old attribute is refused "
          "(negative control), an unreadable export fails closed")
    print(" 24. page-weight gate: reports by default and enforces on --page-weight or --motion-qa-tier full, its command names the target and "
          "--check, an over-baseline page warns or fails by mode, no data entry and an unfinished run are NOT CHECKED, a dry run only logs, a "
          "malformed data file fails cleanly; each check is proven red on a planted fault")
    print(" 25. partial upload (deploy_delta.py): the collector applies TAR_EXCLUDES as tar does, follows a linked vendor/ "
          "(a loop or a link out of the checkout is refused), refuses a theme payload without the target's theme.json, and "
          "finds a dev-included Composer autoloader; an unchanged payload uploads nothing; one changed file of the same size sends "
          "only that file; a deleted file is deleted on the server; a missing, garbled, cut-off or symlink-holding live "
          "listing gives a full upload; a tampered delta or a wrong staged theme.json fails before the swap and leaves the "
          "site untouched; a full upload builds the whole tree; --full-upload forces full; a file-folder type change applies as one "
          "delta; a failed second swap puts both folders back; sent files carry the deploy time; each check red on a planted fault")
    print(" 26. step_ship end to end: a dropped connection mid-transfer resumes (red on a one-shot upload), a delta failing "
          "its check falls back to one full upload, an apply ending in a swap failure or a dropped connection stops with no "
          "second apply, a changed and a deleted file land in one delta apply, a failure after the swap and a locked package "
          "file each warn and carry on")
    print(" 27. the isolated worktree's vendor/ is a real folder: composer's writes stay in the worktree (no temp-worktree "
          "base path in the shared or shipped autoloader), packages are read from the shared checkout; red on a whole-folder link")
    print(" 28. hand-written CSS and JS are minified in the payload (theme assets/ and plugin assets/ only; style.css, build/ and "
          "*.min.* untouched; licence comments, strings, globals, function names and exports kept; modules and classic scripts "
          "both parse); a script that does not parse, a failing minifier, a dropped file or an emptied file is refused")
    print(" 29. cart trigger guard: a build that still reads the old trigger settings skips, a swept target passes, a target holding an old key is "
          "refused with the backup and sweep commands named (negative control), an old key in an options or post meta row is refused, an unreadable "
          "result fails closed, and the PHP the target runs names only the post with an old key and stops on a database error or a multisite network")
    print(" 30. shop settings copy (deploy_shop_migrate.py): a build without the command skips, a site with no shop theme mods skips, a live target "
          "takes the database backup first and a failed backup aborts, a refusal found by the planner before the upload aborts naming the id with nothing "
          "uploaded, the server's bundle folder is deleted after success, a refusal, a failed check and a failed upload, an unreadable read or check fails "
          "closed, a theme-only deploy to a site whose plugin lacks the command is refused; after the upload a refusal stops before the real copy, a clean "
          "copy is dry run, copied as Claude and dry run again, a second dry run that still finds work, a failed copy and a dry run with no count line all "
          "fail; the check script runs under real PHP; each check is proven red on a planted fault")
    print(" 31. shop check: a failure carries its picture, an unreached site or a crashed browser is NOT CHECKED, a warning is "
          "noted, a dry run runs nothing")
    print(" 32. framework database stamp (lib/seed_stamp.py): a database seeded before or after a change a reseed reads, by a single "
          "stage from other code, or from a commit the checkout lacks is named; an unrecorded one and an unrelated change raise nothing")
    print(" 33. background_check: only a commit on main or a push to main is queued, the newest replaces a waiting one, the "
          "check runs on a clean copy of that commit and never in the checkout, a failure is named until a later pass")
    return 0
