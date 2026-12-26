#!/usr/bin/env python
"""PreToolUse(Bash|PowerShell) — every project command gate in ONE process.

Each hook used to be its own Python start-up (~135 ms) on EVERY Bash call. This
runner is the only registered entry. On every Bash or PowerShell command it
runs process-kill-guard.py (stop a process only by its own id); then it exits at
once unless the command is a Bash `git commit`, and runs each commit gate's own
`main()` in-process against the same payload. The first gate that denies wins;
stderr warnings pass through.

The gates stay separate files with their own `--self-test`s:
  - git-path-scope-guard.py   — a commit must be path-scoped (shared worktree)
  - truncation-commit-gate.py — a commit must not gut a file
The cloning-pipeline gates run in the git pre-commit hook (.githooks/pre-commit), which
also catches terminal and GUI commits.

`--self-test` proves the runner itself: a plain command runs no gate, an
unscoped commit is denied through the runner, a scoped one is not.
FAIL-OPEN on the runner's own errors, like every gate it wraps.
"""
import importlib.util
import io
import json
import sys
from contextlib import redirect_stdout
from pathlib import Path

_HERE = Path(__file__).resolve().parent
_GATES = ("git-path-scope-guard.py", "truncation-commit-gate.py")


def _load(filename):
    spec = importlib.util.spec_from_file_location(filename[:-3].replace("-", "_"), _HERE / filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _run_gate(mod, raw):
    """Run one gate's main() on the payload; return its stdout (a deny JSON or '')."""
    buf = io.StringIO()
    old_stdin = sys.stdin
    sys.stdin = io.StringIO(raw)
    try:
        with redirect_stdout(buf):
            mod.main()
    except SystemExit:
        pass  # a gate that exits after printing keeps what it printed
    except Exception:
        return ""  # a gate's own crash is fail-open, as when it ran alone
    finally:
        sys.stdin = old_stdin
    return buf.getvalue().strip()


def run(raw):
    """The runner's whole decision. Returns the deny JSON string, or '' to allow."""
    try:
        data = json.loads(raw) if raw.strip() else {}
    except Exception:
        return ""
    if data.get("tool_name") not in ("Bash", "PowerShell"):
        return ""
    cmd = (data.get("tool_input") or {}).get("command", "")
    # Every command: a process may be stopped only by its own id (process-kill-guard.py).
    kill = _run_gate(_load("process-kill-guard.py"), raw)
    if '"deny"' in kill:
        return kill
    # A shell command that writes route, block or theme code needs the session's work open, as an Edit does (scripts/causes.py).
    try:
        causes = _load("../../scripts/causes.py")
        why = causes.edits_guarded(data.get("tool_name"), data.get("tool_input") or {}) and causes.refusal(data.get("session_id"))
    except Exception:
        why = None
    if why:
        return json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": why}})
    if data.get("tool_name") != "Bash":
        return ""
    scope = _load("git-path-scope-guard.py")
    if not isinstance(cmd, str) or not scope._GIT_COMMIT.search(cmd):
        return ""
    for filename in _GATES:
        mod = scope if filename == "git-path-scope-guard.py" else _load(filename)
        out = _run_gate(mod, raw)
        if '"deny"' in out:
            return out
    return ""


def main():
    out = run(sys.stdin.read())
    if out:
        print(out)
    return 0


def _self_test():
    def payload(cmd):
        return json.dumps({"tool_name": "Bash", "tool_input": {"command": cmd}})

    cases = [
        ("plain command runs no gate", payload("ls -la"), False),
        ("unscoped commit is denied", payload('git commit -m "x"'), True),
        ("unscoped `git -C` commit is denied", payload('git -C . commit -m "x"'), True),
        ("path-scoped commit with nothing staged passes", payload('git commit -m "x" -- nothing.txt'), False),
        ("non-Bash tool is ignored", json.dumps({"tool_name": "Edit", "tool_input": {}}), False),
        ("a kill by command line is denied", payload("pkill -f serve-draft.mjs"), True),
        ("a PowerShell kill by query is denied", json.dumps({"tool_name": "PowerShell", "tool_input": {"command": "Get-Process node | Stop-Process"}}), True),
        ("a kill by id passes", payload("kill 4242"), False),
        ("a PowerShell commit runs no commit gate", json.dumps({"tool_name": "PowerShell", "tool_input": {"command": 'git co' + 'mmit -m "x"'}}), False),
    ]
    failed = 0
    for name, raw, want_deny in cases:
        got = bool(run(raw))
        ok = got == want_deny
        failed += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} {name}")
    print("SELF-TEST " + ("PASSED" if not failed else f"FAILED ({failed})"))
    return 1 if failed else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(_self_test())
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)
