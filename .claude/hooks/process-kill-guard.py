#!/usr/bin/env python
"""PreToolUse(Bash|PowerShell): stop only a process you started, by its id.

Several sessions and subagents share this machine. A command that picks the
processes to stop by name or by command line (`pkill -f serve-draft.mjs`,
`taskkill /IM node.exe`, `Get-CimInstance ... | Where-Object CommandLine ... |
Stop-Process`) also stops every other session's process that matches: on
2026-12-09 one builder's clean-up stopped three site runs' draft servers, and
their walks failed with ERR_CONNECTION_REFUSED.

Refused: pkill, killall, pgrep-fed kills, taskkill by image name or filter,
Stop-Process by -Name, and Stop-Process fed from a process query (a pipeline or
a ForEach-Object over Get-Process / Get-CimInstance / Get-WmiObject).
Allowed: `kill <pid>`, `taskkill /PID <n>`, `Stop-Process -Id <n>` or
`-Id $p.Id` for a process the command itself started.

Run by commit-gates.py (the one registered Bash/PowerShell PreToolUse runner).
`--self-test` proves every refused and allowed shape. Fail-open on its own errors.
"""
import json
import re
import sys

# Where a command starts: the line's start, after ; & | ( { or $(, or inside powershell -Command "...". Text that only
# names a command (a grep pattern, a heredoc, a message) is not a command and is never refused.
_AT = r"(?:^|[;&|({]|-Command\s+[\"']?)\s*(?:sudo\s+)?"
_QUERY = r"(?:Get-Process|Get-CimInstance|Get-WmiObject|gwmi|gcim|gps)\b"
_REFUSED = [
    (re.compile(_AT + r"(pkill|killall)\b", re.M), "pkill/killall pick processes by name or command line"),
    (re.compile(_AT + r"kill\b[^\n;|&]*\$\(\s*pgrep\b", re.M), "kill fed by pgrep picks processes by name or command line"),
    # taskkill is refused wherever it appears with /IM or /FI, not only where a command starts: Git Bash spells the
    # switch //IM, and it also runs through cmd /c, powershell -c, MSYS_NO_PATHCONV=, timeout, or a node/python
    # child_process string (2026-12-13: a builder's `taskkill //IM node.exe` stopped three clone reruns twice).
    (re.compile(r"(?<![\w.-])taskkill(?:\.exe)?\b[^\n;|&]*?\s(?:/{1,2}|-)(IM|FI)\b", re.I | re.M), "taskkill /IM or /FI picks processes by name or filter"),
    (re.compile(r"(?<![\w.-])wmic(?:\.exe)?\b[^\n]*\bprocess\b[^\n]*\b(delete|call\s+terminate)\b", re.I | re.M), "wmic process delete or terminate stops every match"),
    (re.compile(_AT + _QUERY + r"(?![^\n]*\s-Id\b)[^\n]*\.Kill\s*\(", re.I | re.M), "Kill() over a process query stops every match"),
    (re.compile(_AT + r"\(\s*" + _QUERY + r"(?![^\n]*\s-Id\b)[^\n]*\)\s*\.Kill\s*\(", re.I | re.M), "Kill() over a process query stops every match"),
    (re.compile(_AT + _QUERY + r"[^\n]*\|\s*%\s*\{[^}]*\b(Stop-Process|spps|taskkill|kill)\b", re.I | re.M), "a process query looped into Stop-Process stops every match"),
    (re.compile(_AT + r"Stop-Process\b[^\n;|]*\s-(Name|ProcessName)\b", re.I | re.M), "Stop-Process -Name picks processes by name"),
    (re.compile(_AT + _QUERY + r"[^\n]*\|\s*(Stop-Process|spps|kill)\b", re.I | re.M), "a process query piped into Stop-Process stops every match"),
    (re.compile(_AT + _QUERY + r"[^\n]*ForEach-Object\s*\{[^}]*\b(Stop-Process|spps|taskkill|kill)\b", re.I | re.M), "a process query looped into Stop-Process stops every match"),
    (re.compile(_AT + _QUERY + r"[^\n]*Invoke-CimMethod\b[^\n]*-MethodName\s+Terminate", re.I | re.M), "Terminate over a process query stops every match"),
]

_COMMIT = re.compile(r"\bgit\b(?:\s+-C\s+\S+)?\s+commit\b")

_REASON = (
    "Refused: {why}. Other sessions and subagents share this machine, and a match also stops their processes "
    "(2026-12-09: one clean-up stopped three site runs' draft servers). Stop only a process you started, by its id: "
    "note the PID when you start it (`$p = Start-Process ... -PassThru` then `Stop-Process -Id $p.Id`; in bash `cmd & pid=$!` "
    "then `kill $pid`), or close a scratch copy with its own tool (`scratch-mirror.sh drop`)."
)


def verdict(cmd):
    """The reason a command is refused, or '' when it may run."""
    if not isinstance(cmd, str):
        return ""
    # A commit message names commands as text; a commit stops nothing.
    if _COMMIT.search(cmd):
        return ""
    for pattern, why in _REFUSED:
        if pattern.search(cmd):
            return _REASON.format(why=why)
    return ""


def main():
    try:
        data = json.loads(sys.stdin.read() or "{}")
    except Exception:
        return 0
    if data.get("tool_name") not in ("Bash", "PowerShell"):
        return 0
    reason = verdict((data.get("tool_input") or {}).get("command", ""))
    if reason:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": reason}}))
    return 0


def _self_test():
    refused = [
        "pkill -f serve-draft.mjs",
        "killall node",
        "kill $(pgrep -f site-run)",
        "taskkill /IM node.exe /F",
        "taskkill /F /FI \"WINDOWTITLE eq x\"",
        "Stop-Process -Name node -Force",
        "Get-Process node | Stop-Process -Force",
        "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*serve-draft.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }",
        "Get-WmiObject Win32_Process | Where-Object { $_.CommandLine -match 'intake' } | Invoke-CimMethod -MethodName Terminate",
        "powershell -NoProfile -Command \"Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*x*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }\"",
        "taskkill //IM node.exe //F",
        "taskkill //F //IM node.exe",
        "cmd //c taskkill /IM node.exe /F",
        "cmd.exe /c \"taskkill /IM node.exe /F\"",
        "MSYS_NO_PATHCONV=1 taskkill /IM node.exe /F",
        "timeout 5 taskkill /IM node.exe /F",
        "taskkill -IM node.exe -F",
        "powershell -c \"taskkill /IM node.exe /F\"",
        "node -e \"require('child_process').execSync('taskkill /IM node.exe /F')\"",
        "wmic process where name='node.exe' delete",
        "wmic process where \"name='node.exe'\" call terminate",
        "Get-Process node | % { $_.Kill() }",
        "(Get-Process node).Kill()",
        "Get-Process node | % { Stop-Process -Id $_.Id }",
    ]
    allowed = [
        "kill 4242",
        "kill $pid",
        "taskkill /PID 4242 /F",
        "taskkill //PID 4242 //T //F",
        "(Get-Process -Id 4242).Kill()",
        "wmic process where processid=4242 get commandline",
        "Stop-Process -Id 4242 -Force",
        "$p = Start-Process node -PassThru; Stop-Process -Id $p.Id",
        "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Select-Object ProcessId,CommandLine",
        "git commit -m \"fix(kill switch): x\" -- a.txt",
        "bash scripts/local-wp/scratch-mirror.sh drop scroll-in",
        "grep -n skill SKILL.md",
        "git commit -q -m \"fix(hooks): pkill and taskkill /IM are refused\" -- a.py",
        "git commit -q -m \"fix(hooks): refused (pkill, killall; Stop-Process -Name)\" -- a.py",
        "grep -rn 'pkill -f' .claude/hooks",
        "python - <<'EOF'\ns = 'Get-Process node | Stop-Process'\nEOF",
    ]
    failed = 0
    for cmd in refused:
        ok = bool(verdict(cmd))
        failed += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} refused: {cmd[:90]}")
    for cmd in allowed:
        ok = not verdict(cmd)
        failed += not ok
        print(f"  {'ok  ' if ok else 'FAIL'} allowed: {cmd[:90]}")
    print("SELF-TEST " + ("PASSED" if not failed else f"FAILED ({failed})"))
    return 1 if failed else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(_self_test())
    try:
        sys.exit(main())
    except Exception:
        sys.exit(0)
