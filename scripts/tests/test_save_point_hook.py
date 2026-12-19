"""The save-point hook (.claude/hooks/save-point.py): when it reminds, when it stops, and what it ignores."""
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest import mock

HOOK = pathlib.Path(__file__).resolve().parents[2] / ".claude" / "hooks" / "save-point.py"
spec = importlib.util.spec_from_file_location("save_point", HOOK)
hook = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hook)


def used(tokens, **extra):
    return {"type": "assistant", "message": {"usage": {"input_tokens": 2, "cache_creation_input_tokens": 1000, "cache_read_input_tokens": tokens - 1002}}, **extra}


class SavePoint(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.log = os.path.join(self.dir.name, "t.jsonl")
        state = mock.patch.object(hook, "state_path", lambda s: os.path.join(self.dir.name, s + ".json"))
        state.start()
        self.addCleanup(state.stop)

    def run_at(self, *entries, calls=(), now=100.0, **extra):
        with open(self.log, "w", encoding="utf-8") as fh:
            fh.writelines(json.dumps(e) + "\n" for e in entries)
        return hook.reminder({"session_id": "s", "transcript_path": self.log, "cwd": self.dir.name, "tool_calls": list(calls), **extra}, now)

    def test_silent_below_the_point_and_speaks_at_it(self):
        self.assertIsNone(self.run_at(used(hook.SAVE_AT - 1)))
        self.assertIn("300k", self.run_at(used(hook.SAVE_AT)))

    def test_repeats_only_after_more_growth(self):
        self.run_at(used(300_000))
        self.assertIsNone(self.run_at(used(310_000)))
        self.assertTrue(self.run_at(used(315_000)))
        self.assertIsNone(self.run_at(used(320_000)))

    def test_an_edit_of_the_plan_or_ledger_ends_it(self):
        for path in ("E:\\wt\\.claude\\plans\\a.md", "C:/repo/.claude/LEDGER.md"):
            self.run_at(used(1000))
            self.run_at(used(300_000))
            self.assertIsNone(self.run_at(used(301_000), calls=[{"tool_name": "Edit", "tool_input": {"file_path": path}}]))
            self.assertIsNone(self.run_at(used(360_000)))

    def test_other_edits_and_reads_do_not_end_it(self):
        self.run_at(used(300_000))
        self.run_at(used(301_000), calls=[
            {"tool_name": "Edit", "tool_input": {"file_path": "/r/.claude/specs/48.md"}},
            {"tool_name": "Read", "tool_input": {"file_path": "/r/.claude/LEDGER.md"}},
        ])
        self.assertTrue(self.run_at(used(320_000)))

    def test_a_command_counts_only_when_the_file_changed(self):
        record = os.path.join(self.dir.name, "LEDGER.md")
        open(record, "w").close()
        call = [{"tool_name": "Bash", "tool_input": {"command": "cat .claude/LEDGER.md"}}]
        with mock.patch.object(hook, "record_files", lambda cwd: [record]):
            self.run_at(used(300_000), now=100.0)
            os.utime(record, (50, 50))
            self.run_at(used(301_000), calls=call)
            self.assertTrue(self.run_at(used(320_000), calls=call))
            os.utime(record, (150, 150))
            self.assertIsNone(self.run_at(used(321_000), calls=call))
            self.assertIsNone(self.run_at(used(360_000)))

    def test_compaction_starts_it_afresh(self):
        self.run_at(used(300_000))
        self.assertIsNone(self.run_at(used(360_000), {"type": "user", "isCompactSummary": True}))
        self.assertTrue(self.run_at(used(300_000)))

    def test_helpers_are_left_alone(self):
        self.assertIsNone(self.run_at(used(350_000), agent_id="a1"))
        self.assertIsNone(self.run_at(used(1000), used(350_000, isSidechain=True)))

    def test_finds_the_figures_behind_a_large_result(self):
        self.assertTrue(self.run_at(used(300_000), {"type": "user", "message": {"content": "x" * (3 << 20)}}))


if __name__ == "__main__":
    unittest.main()
