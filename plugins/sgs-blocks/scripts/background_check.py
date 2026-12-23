#!/usr/bin/env python3
"""background_check.py - runs `build-deploy.py --gate-only` for each new tip of main in the background, so a deploy finds
the pass waiting.

.githooks/background-check calls `hook post-commit` and `hook pre-push`. A commit on main, or a push to a main branch,
writes that commit to bg/wanted.json under the deploy cache, starts a detached below-normal-priority worker and returns.
One worker runs at a time on this machine:
  - it checks the newest commit asked for; an older one still waiting is dropped;
  - a newer commit stops a running check only in its first SUPERSEDE_S seconds, and never one a deploy is waiting for;
  - it waits while the machine has no room (scripts/computed-route/lib/machine-load.mjs);
  - it checks a fresh worktree of exactly that commit against the framework DB the committing session named, writes
    nothing to a checkout's files and contacts no server.
A pass goes into the deploy cache (deploy_cache.py). A failure is printed at the next commit on main, push or deploy
until a later check passes. State and logs: bg/ under the deploy cache. SGS_BG_CHECK=off turns the hook off.

  python background_check.py status
  python background_check.py request <commit> [--again]     --again re-runs a commit whose check failed
  python background_check.py --self-test
"""
from __future__ import annotations

import contextlib
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import traceback
from pathlib import Path

# Everything is imported here, at start: the worktree this file was started from may be removed while the worker runs.
import deploy_cache  # also puts lib/ on the path
import deploy_ship
from deploy_scratch import scratch_dir
from framework_db import ENV as DB_ENV, framework_db_path

SUPERSEDE_S = 180  # a check younger than this is stopped for a newer commit; an older one is left to finish.
POLL_S = 2.0
ROOM_WAIT_S = 30.0
KEEP_LOGS = 10
WORKTREE_NAME = "sgs-background-check"  # its own folder, so a deploy keeps the warm one.
CHECK_ARGS = ["--gate-only", "--blocks-only", "--no-isolate"]
ROOM_JS = ("import {{ machineLoad, hasRoom }} from {lib};"
           "process.exit(hasRoom(await machineLoad(3000)) ? 0 : 9);")


def state_dir() -> Path:
    return deploy_cache.cache_root() / "bg"


def say(message: str) -> None:
    print(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}", flush=True)


def _read(path: Path) -> dict | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _write(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(f"{path.name}.{os.getpid()}.part")
    part.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(part, path)


def _git(cwd, *args: str) -> str:
    done = subprocess.run(["git", *args], cwd=str(cwd), capture_output=True, text=True, encoding="utf-8",
                          errors="replace", check=False)
    return done.stdout.strip() if done.returncode == 0 else ""


def clean_env() -> dict:
    """The environment without git's variables: a hook's GIT_DIR or GIT_INDEX_FILE would point a child at the
    committing checkout."""
    return {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}


# ---------------------------------------------------------------------------
# Asking (the hook's side: must be quick, and must never fail the git command)
# ---------------------------------------------------------------------------
def request(commit: str, cwd, again: bool = False) -> str | None:
    """Queues `commit` and starts a worker. Returns the commit's hash, or None when it is not a commit."""
    sha = _git(cwd, "rev-parse", "--verify", "-q", f"{commit}^{{commit}}")
    common = _git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir")
    if not sha or not common:
        return None
    _write(state_dir() / "wanted.json", {"commit": sha, "repo": str(Path(common).parent),
                                         "db": str(framework_db_path().resolve()), "again": again})
    spawn()
    return sha


def spawn() -> None:
    """Starts a worker detached from this process, below normal priority; its children inherit the priority."""
    state = state_dir()
    state.mkdir(parents=True, exist_ok=True)
    log = state / "worker.log"
    if log.exists() and log.stat().st_size > 1_000_000:
        with contextlib.suppress(OSError):
            log.unlink()
    with log.open("ab") as out:
        kwargs = dict(cwd=str(state), env=clean_env(), stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT)
        argv = [sys.executable, str(Path(__file__).resolve()), "worker"]
        if os.name != "nt":
            subprocess.Popen(argv, start_new_session=True, preexec_fn=lambda: os.nice(10), **kwargs)
            return
        flags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.BELOW_NORMAL_PRIORITY_CLASS
        try:
            # Out of the caller's job, so a tool that ends the processes of its git command does not end the check.
            subprocess.Popen(argv, creationflags=flags | subprocess.CREATE_BREAKAWAY_FROM_JOB, **kwargs)
        except OSError:  # the job does not allow leaving it.
            subprocess.Popen(argv, creationflags=flags, **kwargs)


def hook(name: str, lines) -> int:
    """post-commit and pre-push. Always 0: a fault here is printed and the git command goes on."""
    try:
        if os.environ.get("SGS_BG_CHECK") == "off":
            return 0
        cwd, sha = os.getcwd(), None
        if name == "post-commit":
            if _git(cwd, "symbolic-ref", "-q", "HEAD") == "refs/heads/main":
                sha = "HEAD"
        elif name == "pre-push":
            for line in lines:  # <local ref> <local hash> <remote ref> <remote hash>
                parts = line.split()
                if len(parts) == 4 and parts[2] == "refs/heads/main" and set(parts[1]) != {"0"}:
                    sha = parts[1]
        say_last_failure(lambda text: print(text, file=sys.stderr))
        if sha:
            request(sha, cwd)
    except Exception as exc:  # noqa: BLE001 - the commit must not fail because of the check.
        print(f"[background check] not started: {exc}", file=sys.stderr)
    return 0


# ---------------------------------------------------------------------------
# What has happened (printed by the hook, the deploy and `status`)
# ---------------------------------------------------------------------------
def failure_text() -> str | None:
    """The last failed check's line, until that commit passes some other way or a later check passes."""
    path = state_dir() / "failure.json"
    failure = _read(path)
    if not failure:
        return None
    if deploy_cache.gate_pass(failure.get("key")):
        path.unlink(missing_ok=True)
        return None
    return failure.get("text")


def say_last_failure(log) -> None:
    with contextlib.suppress(OSError):
        text = failure_text()
        if text:
            log(text)


def say_state(repo: Path, log) -> None:
    """For a dry run: what a real deploy of this checkout's HEAD would find."""
    key = deploy_cache.run_key(repo, isolated=True, no_cache=False)
    if not key:
        log("[background check] no framework DB file, so no pass can be on record")
        return
    head = _git(repo, "rev-parse", "--short=9", "HEAD")
    passed = deploy_cache.gate_pass(key)
    if passed:
        log(f"[background check] already checked: a deploy of {head} restores the pass of {passed['passed_at']} and "
            "runs neither the build nor gate:full")
    elif deploy_cache.being_run(key):
        log(f"[background check] {head} is being checked now: a deploy of it waits for that run")
    else:
        log(f"[background check] {head} is not checked: a deploy of it runs the build and gate:full")


def _worker_alive() -> bool:
    """Whether a worker holds the queue: running.json outlives a worker the machine ended."""
    try:
        with deploy_cache.package_lock(lambda message: None, state_dir() / "worker.lock", -1):
            return False
    except TimeoutError:
        return True
    except OSError:
        return False


def status() -> int:
    state = state_dir()
    for name in ("running", "wanted"):
        data = _read(state / f"{name}.json") if name == "wanted" or _worker_alive() else None
        print(f"{name}: " + (json.dumps(data) if data else "nothing"))
    print(failure_text() or "no failure on record")
    print(f"logs: {state / 'logs'}")
    return 0


# ---------------------------------------------------------------------------
# The worker
# ---------------------------------------------------------------------------
def _take_wanted() -> dict | None:
    """The waiting commit, removed in one step so a newer request made meanwhile is kept."""
    source = state_dir() / "wanted.json"
    taken = source.with_name(f"wanted.{os.getpid()}.json")
    try:
        os.replace(source, taken)
    except OSError:
        return None
    data = _read(taken)
    taken.unlink(missing_ok=True)
    return data


def _newer_waiting(repo: Path, want: dict) -> bool:
    waiting = _read(state_dir() / "wanted.json")
    if not waiting:
        return False
    if waiting.get("db") != want["db"]:
        return True
    tree = "rev-parse", f"{want['commit']}^{{tree}}"
    return _git(repo, *tree) != _git(repo, "rev-parse", f"{waiting['commit']}^{{tree}}")


def has_room(repo: Path) -> bool:
    """scripts/computed-route/lib/machine-load.mjs's answer; True where it cannot be asked."""
    lib, node = repo / "scripts" / "computed-route" / "lib" / "machine-load.mjs", shutil.which("node")
    if not node or not lib.is_file():
        return True
    try:
        done = subprocess.run([node, "--input-type=module", "-e", ROOM_JS.format(lib=json.dumps(lib.as_uri()))],
                              capture_output=True, timeout=60, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return True
    return done.returncode != 9


def _stop(proc: subprocess.Popen) -> None:
    """Ends the check and everything it started."""
    if os.name == "nt":
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True, check=False)
    else:
        with contextlib.suppress(OSError):
            os.killpg(proc.pid, signal.SIGKILL)
    proc.wait(timeout=60)


def _awaited(key: str, since: float) -> bool:
    marker = deploy_cache.awaited_marker(key)
    return marker.exists() and marker.stat().st_mtime >= since - 1


def _check(want: dict, key: str, log: Path, last_gates: Path) -> int | None:
    """Runs the check of one commit in a fresh worktree of it. The exit code, or None when a newer commit stopped it."""
    repo, sha = Path(want["repo"]), want["commit"]
    with deploy_ship.isolation_worktree(WORKTREE_NAME) as worktree, log.open("a", encoding="utf-8") as out:
        added = subprocess.run(["git", "worktree", "add", "--detach", str(worktree), sha], cwd=str(repo),
                               capture_output=True, text=True, check=False)
        if added.returncode != 0:
            out.write(f"[ABORTED] reason: worktree-create-failed ({added.stderr.strip()})\n")
            return 1
        try:
            failed = deploy_ship.link_dependencies(Path(os.environ.get("SGS_BG_DEPS_ROOT") or repo), worktree)
            if failed:
                out.write(f"[ABORTED] reason: worktree-symlink-failed ({failed})\n")
                return 1
            env = dict(clean_env(), **{
                deploy_cache.ISOLATED_ENV: "1", "SGS_DEPLOY_SHARED_ROOT": str(repo), DB_ENV: want["db"],
                "SGS_GATES_LAST_RUN": str(last_gates), "SGS_BG_CHECK": "off", "PYTHONUNBUFFERED": "1",
                # The packages are links into a checkout, and webpack's cache would be written there.
                "SGS_WEBPACK_CACHE": "off"})
            script = worktree / "plugins" / "sgs-blocks" / "scripts" / "build-deploy.py"
            began, clock = time.time(), time.monotonic()
            proc = subprocess.Popen([sys.executable, str(script), *CHECK_ARGS], cwd=str(worktree), env=env,
                                    stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT,
                                    start_new_session=os.name != "nt")
            while proc.poll() is None:
                if time.monotonic() - clock < SUPERSEDE_S and _newer_waiting(repo, want) and not _awaited(key, began):
                    _stop(proc)
                    return None
                time.sleep(POLL_S)
            return proc.returncode
        finally:
            subprocess.run(["git", "worktree", "remove", "--force", str(worktree)], cwd=str(repo),
                           capture_output=True, text=True, check=False)


def _failure_line(repo: Path, sha: str, log: Path, last_gates: Path, code: int) -> str:
    gates = (_read(last_gates) or {}).get("failed") or []
    reason = "gates " + ", ".join(gates) if gates else f"exit {code}"
    if not gates:
        with contextlib.suppress(OSError):
            said = [line for line in log.read_text(encoding="utf-8", errors="replace").splitlines()
                    if line.startswith("[ABORTED]")]
            reason = said[-1] if said else reason
    subject = _git(repo, "log", "-1", "--format=%s", sha)
    return (f"[background check] FAILED for {sha[:9]} ({subject}): {reason}. Log: {log}. "
            "A deploy of this commit runs the check again.")


def run_one(want: dict) -> None:
    repo, sha, db = Path(want["repo"]), want["commit"], Path(want["db"])
    if not db.is_file():
        say(f"{sha[:9]}: not checked, the framework DB {db} is gone")
        return

    def key_now() -> str | None:
        return deploy_cache.run_key(repo, isolated=True, no_cache=False, db=db, commit=sha)

    key, state = key_now(), state_dir()
    failure = state / "failure.json"
    if deploy_cache.gate_pass(key):
        failure.unlink(missing_ok=True)
        say(f"{sha[:9]}: already checked")
        return
    if (_read(failure) or {}).get("key") == key and not want.get("again"):
        say(f"{sha[:9]}: this commit's check already failed; `request {sha[:9]} --again` re-runs it")
        return
    while not has_room(repo):
        if _newer_waiting(repo, want):
            return
        say(f"{sha[:9]}: the machine has no room; waiting")
        time.sleep(ROOM_WAIT_S)
    logs = state / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    log = logs / f"{time.strftime('%Y%m%d-%H%M%S')}-{sha[:9]}.log"
    last_gates = state / "last-gates.json"
    last_gates.unlink(missing_ok=True)
    say(f"{sha[:9]}: checking, log {log}")
    _write(state / "running.json", {"commit": sha, "pid": os.getpid(), "started": time.strftime("%Y-%m-%d %H:%M:%S"),
                                    "log": str(log)})
    began = time.monotonic()
    try:
        code = _check(want, key, log, last_gates)
    finally:
        (state / "running.json").unlink(missing_ok=True)
    took = f"{time.monotonic() - began:.0f}s"
    if code is None:
        say(f"{sha[:9]}: stopped after {took} for a newer commit")
    elif deploy_cache.gate_pass(key):
        failure.unlink(missing_ok=True)
        say(f"{sha[:9]}: passed in {took}")
    elif key_now() != key:
        say(f"{sha[:9]}: the framework DB changed during the check; nothing recorded")
    else:
        text = _failure_line(repo, sha, log, last_gates, code)
        _write(failure, {"key": key, "commit": sha, "text": text})
        say(text)
    for old in sorted(logs.glob("*.log"))[:-KEEP_LOGS]:
        with contextlib.suppress(OSError):
            old.unlink()


def worker() -> int:
    """Checks the waiting commit, then any asked for meanwhile. A second worker leaves at once."""
    state = state_dir()
    state.mkdir(parents=True, exist_ok=True)
    while True:
        try:
            with deploy_cache.package_lock(lambda message: None, state / "worker.lock", -1):
                while want := _take_wanted():
                    try:
                        run_one(want)
                    except Exception:  # noqa: BLE001 - one bad request must not end the queue.
                        say(traceback.format_exc())
        except TimeoutError:
            return 0
        if not (state / "wanted.json").exists():  # asked for between the last look and the unlock.
            return 0


# ---------------------------------------------------------------------------
# Self-test: the real hook, queue and worker against a temporary repository whose build-deploy.py is a stand-in
# ---------------------------------------------------------------------------
_STAND_IN = '''import json, os, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, os.environ["SGS_BG_TEST_SCRIPTS"])
import deploy_cache
def git(*a): return subprocess.run(["git", *a], capture_output=True, text=True).stdout.strip()
mode = Path("gate.txt").read_text().split()[0]
with open(os.environ["SGS_BG_TEST_OUT"], "a") as out:
    out.write(json.dumps({"cwd": os.getcwd(), "head": git("rev-parse", "HEAD"), "dirty": git("status", "--porcelain"),
        "db": os.environ["SGS_FRAMEWORK_DB"], "isolated": os.environ.get(deploy_cache.ISOLATED_ENV), "argv": sys.argv[1:],
        "git_vars": [k for k in os.environ if k.startswith("GIT_")]}) + "\\n")
if mode == "slow":
    time.sleep(6)
if mode == "reseed":
    open(os.environ["SGS_FRAMEWORK_DB"], "ab").write(b"reseeded")
    sys.exit(1)
if mode == "fail":
    Path(os.environ["SGS_GATES_LAST_RUN"]).write_text(json.dumps({"failed": ["planted-gate"]}))
    print("[ABORTED] reason: gate-full-failed (exit 1)")
    sys.exit(1)
here = Path.cwd()
deploy_cache.record_pass(deploy_cache.run_key(here, isolated=True, no_cache=False), here, here / "no-build", 1.0)
'''


def self_test() -> list[str]:
    """Each case proves a rule of the queue or the check. Returns the failures."""
    import threading

    failures: list[str] = []

    def expect(ok, what: str) -> None:
        if not ok:
            failures.append(what)

    names = ("SGS_DEPLOY_CACHE_DIR", DB_ENV, "SGS_BG_TEST_SCRIPTS", "SGS_BG_TEST_OUT", "SGS_BG_CHECK", "GIT_SGS_PLANTED")
    saved_env = {name: os.environ.get(name) for name in names}
    module = globals()
    saved = {name: module[name] for name in ("spawn", "say", "SUPERSEDE_S", "POLL_S", "WORKTREE_NAME")}
    real_scratch, here = deploy_ship.scratch_dir, os.getcwd()
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-bg-selftest-", ignore_cleanup_errors=True) as td:
        base = Path(td)
        repo, db, seen = base / "repo", base / "fw.db", base / "seen.jsonl"
        try:
            os.environ.update({"SGS_DEPLOY_CACHE_DIR": str(base / "cache"), DB_ENV: str(db),
                               "SGS_BG_TEST_SCRIPTS": str(Path(__file__).resolve().parent), "SGS_BG_TEST_OUT": str(seen),
                               "GIT_SGS_PLANTED": "1"})
            os.environ.pop("SGS_BG_CHECK", None)
            spawned: list[int] = []
            module.update(spawn=lambda: spawned.append(1), say=lambda message: None, POLL_S=0.2, SUPERSEDE_S=60)
            deploy_ship.scratch_dir = lambda: str(base)
            db.write_bytes(b"db-v1")
            (repo / "plugins" / "sgs-blocks" / "scripts").mkdir(parents=True)
            (repo / "plugins" / "sgs-blocks" / "scripts" / "build-deploy.py").write_text(_STAND_IN, encoding="utf-8")

            def git(*args: str) -> str:
                return subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True).stdout.strip()

            count = [0]

            def commit(mode: str) -> str:
                count[0] += 1
                (repo / "gate.txt").write_text(f"{mode} {count[0]}", encoding="utf-8")
                git("add", "-A")
                git("commit", "-qm", f"case {count[0]}")
                return git("rev-parse", "HEAD")

            def key_of(sha: str) -> str:
                return deploy_cache.run_key(repo, isolated=True, no_cache=False, commit=sha)

            def passed(sha: str) -> bool:
                return bool(deploy_cache.gate_pass(key_of(sha)))

            def ran() -> list[dict]:
                return [json.loads(line) for line in seen.read_text().splitlines()] if seen.exists() else []

            def wanted() -> str | None:
                return (_read(state_dir() / "wanted.json") or {}).get("commit")

            git("init", "-q", "-b", "main")
            git("config", "user.email", "selftest@example.invalid")
            git("config", "user.name", "sgs-bg-selftest")
            git("config", "core.hooksPath", str(base / "no-hooks"))
            first = commit("pass")

            # Which events ask.
            os.chdir(repo)
            git("checkout", "-q", "-b", "side")
            hook("post-commit", [])
            expect(wanted() is None, "a commit on a branch other than main was queued")
            hook("pre-push", [f"refs/heads/side {first} refs/heads/side {'0' * 40}\n"])
            expect(wanted() is None, "a push to a branch other than main was queued")
            hook("pre-push", [f"(delete) {'0' * 40} refs/heads/main {first}\n"])
            expect(wanted() is None, "deleting main was queued")
            hook("pre-push", [f"HEAD {first} refs/heads/main {'0' * 40}\n"])
            expect(wanted() == first and len(spawned) == 1, "a push to main from another branch was not queued")
            git("checkout", "-q", "main")
            (state_dir() / "wanted.json").unlink(missing_ok=True)
            hook("post-commit", [])
            expect(wanted() == first, "a commit on main was not queued")
            os.environ["SGS_BG_CHECK"] = "off"
            (state_dir() / "wanted.json").unlink(missing_ok=True)
            hook("post-commit", [])
            expect(wanted() is None, "SGS_BG_CHECK=off did not turn the hook off")
            os.environ.pop("SGS_BG_CHECK")
            os.chdir(base)
            expect(hook("post-commit", []) == 0 and hook("pre-push", ["nonsense"]) == 0, "the hook did not return 0")

            # One check of exactly the commit, away from the checkout.
            (repo / "uncommitted.txt").write_text("in progress", encoding="utf-8")
            request(first, repo)
            worker()
            record = ran()[-1] if ran() else {}
            expect(passed(first), "a passing commit got no pass on record")
            expect(record.get("head") == first and record.get("dirty") == "", "the check did not run on a clean copy of the commit")
            expect(Path(record.get("cwd", repo)).resolve() != repo.resolve(), "the check ran in the committing checkout")
            expect(record.get("db") == str(db.resolve()) and record.get("isolated") == "1", "the check's DB or isolation is wrong")
            expect("--gate-only" in record.get("argv", []), "the check did not run --gate-only")
            expect(record.get("git_vars") == [], f"git's variables reached the check: {record.get('git_vars')}")
            expect(git("status", "--porcelain") == "?? uncommitted.txt" and git("rev-parse", "HEAD") == first,
                   "the check changed the committing checkout")
            (repo / "uncommitted.txt").unlink()
            runs = len(ran())
            request(first, repo)
            worker()
            expect(len(ran()) == runs, "a commit already on record was checked again")

            # A newer commit replaces one still waiting.
            older, newer = commit("pass"), commit("pass")
            request(older, repo)
            request(newer, repo)
            worker()
            expect(passed(newer) and not passed(older) and len(ran()) == runs + 1, "the waiting commit was not replaced")

            # A failure names its gates and log, is not re-run unasked, and goes when a later check passes.
            bad = commit("fail")
            request(bad, repo)
            worker()
            text = failure_text() or ""
            expect("planted-gate" in text and "Log: " in text and bad[:9] in text, f"the failure line is wrong: {text!r}")
            expect(not passed(bad), "a failed check recorded a pass")
            runs = len(ran())
            request(bad, repo)
            worker()
            expect(len(ran()) == runs, "a failed commit was checked again without --again")
            good = commit("pass")
            request(good, repo)
            worker()
            expect(failure_text() is None, "a later pass did not clear the failure")

            # A reseed during the check records neither a pass nor a failure.
            moved = commit("reseed")
            request(moved, repo)
            worker()
            expect(not passed(moved) and failure_text() is None, "a check the framework DB changed under was recorded")

            # A newer commit stops a young check; not an old one, and not one a deploy waits for.
            for label, young, waited, stopped in (("young", 60, False, True), ("old", 0, False, False),
                                                  ("awaited", 60, True, False)):
                module["SUPERSEDE_S"] = young
                slow, after = commit("slow"), commit("pass")
                slow_key = key_of(slow)
                runs = len(ran())
                request(slow, repo)
                thread = threading.Thread(target=worker)
                thread.start()
                for _ in range(100):
                    if len(ran()) > runs:
                        break
                    time.sleep(0.2)
                if waited:
                    deploy_cache.awaited_marker(slow_key).touch()
                request(after, repo)
                thread.join(60)
                expect(passed(after), f"{label} check: the newer commit was not checked")
                expect(passed(slow) != stopped, f"{label} check: {'not stopped' if stopped else 'stopped'} by a newer commit")

            # A missing DB is not checked.
            gone = commit("pass")
            request(gone, repo)
            db.unlink()
            runs = len(ran())
            worker()
            expect(len(ran()) == runs, "a commit was checked with no framework DB")
        finally:
            os.chdir(here)
            module.update(saved)
            deploy_ship.scratch_dir = real_scratch
            for name, value in saved_env.items():
                if value is None:
                    os.environ.pop(name, None)
                else:
                    os.environ[name] = value
    return failures


def main(argv: list[str]) -> int:
    if argv[:1] == ["--self-test"]:
        problems = self_test()
        for problem in problems:
            print(f"  FAIL {problem}")
        print("[background_check SELF-TEST " + ("FAIL]" if problems else "PASS]"))
        return 1 if problems else 0
    if argv[:1] == ["hook"] and len(argv) > 1:
        return hook(argv[1], sys.stdin if argv[1] == "pre-push" else [])
    if argv[:1] == ["worker"]:
        return worker()
    if argv[:1] == ["request"] and len(argv) > 1:
        sha = request(argv[1], os.getcwd(), again="--again" in argv)
        print(f"queued {sha}" if sha else f"not a commit: {argv[1]}")
        return 0 if sha else 1
    if argv[:1] == ["status"]:
        return status()
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
