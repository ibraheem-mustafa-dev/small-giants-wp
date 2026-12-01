# `.claude/` working area

One home per job:

| Job | Home |
|---|---|
| Current status, what's next, notes on work in progress | `LEDGER.md` — replaced each handoff, never appended, ≤ 24,576 bytes; never lists parked work |
| Parked work (built when a client needs it) | the spec of its area, as an FR with `Status: not built (parked ...)` and its trigger, or its plan with `status: parked` named from that spec |
| What the system must do, and each requirement's built/not-built status | `specs/` — every FR carries its own `Status:` line; roster and old-number map in [`specs/README.md`](specs/README.md) |
| How a piece of work will be done, and anything deferred from it | `plans/` (finished plans in `plans/archive/`) |
| Rules | `../CLAUDE.md`, plus path-scoped `rules/*.md` |
| Lessons | Claude Code auto memory (its `MEMORY.md` index loads every session) |
| Build, deploy, SSH, DB column meanings | `dev-setup.md` |
| How the deploy works: its files, stage order, speed mechanisms (gate tiers, cache, motion QA tiers, timings) and how to add to each | `deploy-architecture.md` |
| The `wp sgs` command reference | `wp-sgs-cli.md` |
| Generated catalogues (every gate/script, every helper/component) | `catalogues/` |
| The prompt pasted into Claude Design to export a draft, and the `CLAUDE.md`, `WHAT-WE-BUILD.md` (the list of what we have, in design words; generated) and `handoff-schema/` uploaded with it | `claude-design-handoff/` (Bean keeps a desktop copy) |
| Why something was decided | the doc it changed, and the commit message |
| History | git |

`archive/` holds frozen, read-only files: `archive/decisions.md` (look up an old `D<N>` citation) and `archive/parking.md`. Never write to them.

`/handoff` updates `LEDGER.md` and every plan, spec and doc the session touched, then runs `python .claude/hooks/handoff-preflight.py --check`.
