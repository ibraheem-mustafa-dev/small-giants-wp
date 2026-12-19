#!/usr/bin/env python
"""PostToolBatch hook: before the conversation is compacted, tell Claude to write what is unrecorded into the docs.

Once the main conversation holds SAVE_AT tokens it adds a reminder to save decisions, findings and next steps in the
plan (and LEDGER.md when the status changed), and repeats it every REPEAT tokens until this session has changed one of
those files. Compaction starts it afresh. It reads the size from the transcript's last usage figures, because hook
input carries none. Helpers are skipped: their report is their record. Any error lets the work go on.

SAVE_AT sits below the point where this project's sessions compact (about 366,000 tokens). After changing that point
with /autocompact, set SGS_SAVE_POINT_TOKENS to about four fifths of the new value.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time

SAVE_AT = int(os.environ.get("SGS_SAVE_POINT_TOKENS") or 300_000)
REPEAT = 15_000
CHUNK = 1 << 20
MAX_TAIL = 16 << 20
RECORD = re.compile(r"(?:^|[\\/\s\"'=])\.claude[\\/](?:LEDGER\.md|plans[\\/][^\s\"']+\.md)")


def context_tokens(transcript):
    """Tokens the last main-conversation request held; 0 straight after a compaction or when nothing says."""
    size = os.path.getsize(transcript)
    with open(transcript, "rb") as fh:
        span = CHUNK
        while True:
            start = max(0, size - span)
            fh.seek(start)
            lines = fh.read(size - start).split(b"\n")
            for line in reversed(lines if start == 0 else lines[1:]):
                if b'"usage"' not in line and b'"isCompactSummary"' not in line:
                    continue
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                if entry.get("isCompactSummary"):
                    return 0
                usage = (entry.get("message") or {}).get("usage")
                if entry.get("type") != "assistant" or entry.get("isSidechain") or not usage:
                    continue
                return sum(usage.get(k) or 0 for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
            if start == 0 or span >= MAX_TAIL:
                return 0
            span *= 4


def record_files(cwd):
    """LEDGER.md and every plan, in each worktree of the repository."""
    out = subprocess.run(["git", "worktree", "list", "--porcelain"], cwd=cwd, capture_output=True, text=True, timeout=5).stdout
    for root in (line[9:] for line in out.splitlines() if line.startswith("worktree ")):
        yield os.path.join(root, ".claude", "LEDGER.md")
        plans = os.path.join(root, ".claude", "plans")
        if os.path.isdir(plans):
            yield from (os.path.join(plans, name) for name in os.listdir(plans) if name.endswith(".md"))


def saved(calls, since, cwd):
    """Whether this batch wrote the plan or LEDGER.md: an edit of one, or a command naming one that left it changed."""
    for call in calls:
        given = call.get("tool_input") or {}
        if call.get("tool_name") in ("Edit", "Write") and RECORD.search(str(given.get("file_path", ""))):
            return True
    if any(RECORD.search(str((c.get("tool_input") or {}).get("command", ""))) for c in calls):
        return any(os.path.isfile(f) and os.path.getmtime(f) > since for f in record_files(cwd))
    return False


def state_path(session):
    base = "E:/sgs-tmp" if os.path.isdir("E:/sgs-tmp") else tempfile.gettempdir()
    folder = os.path.join(base, "save-point")
    os.makedirs(folder, exist_ok=True)
    return os.path.join(folder, re.sub(r"[^\w-]", "", session) + ".json")


def reminder(data, now):
    """The text to add to the conversation, or None."""
    if data.get("agent_id"):
        return None
    tokens = context_tokens(data["transcript_path"])
    path = state_path(data["session_id"])
    if tokens < SAVE_AT:
        if os.path.exists(path):
            os.remove(path)
        return None
    state = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            state = json.load(fh)
    if state.get("saved"):
        return None
    if state and saved(data.get("tool_calls") or [], state["since"], data.get("cwd") or "."):
        state["saved"] = True
        text = None
    elif state and tokens < state["at"] + REPEAT:
        return None
    else:
        state = {"since": state.get("since", now), "at": tokens}
        text = (
            f"Save point: this conversation holds about {tokens // 1000}k tokens and will be compacted soon. Before the next piece of work, "
            "write every decision, finding and next step that is not recorded yet into the plan this work belongs to (.claude/plans/), and update "
            ".claude/LEDGER.md if the status changed. Include decisions Bean made in this conversation. Keep it short and replace stale text; "
            "this is not a full /handoff. This reminder repeats until one of those files has changed."
        )
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(state, fh)
    return text


def main():
    try:
        text = reminder(json.loads(sys.stdin.read()), time.time())
        if text:
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolBatch", "additionalContext": text}}))
    except Exception as err:  # the work never stops for this hook
        print(f"save-point: {err}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
