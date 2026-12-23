---
doc_type: plan
title: The cloning and build tooling in one tenth of the time
status: active
created: 2026-12-23
---

# The cloning and build tooling in one tenth of the time

## Where it stands

- **2026-12-23, Bean:** "go into our full cloning pipeline and the tooling we use to seed our databases, calibrate our saved data, deploy, build, our gates, enforcement scripts etc. I want our cloning pipeline's tooling to take a 1/10th of the time". The goal is wall-clock time of the everyday commands, with the same results and no check dropped.
- **Now:** six helpers profile, design and build one area each (rules `E:/sgs-tmp/sp/rules.md`, reports `E:/sgs-tmp/sp/<name>.md`). They build only what gives identical output; anything that changes a record, a check or a file format comes back as a design first.
- **Next step:** read each report and diff, repeat its old-against-new comparison, join in `E:/sgs-tmp/wt-push-1219`, then time a full clone and a gated deploy (dry run) against the table. The reclone of the three sites waits until the helpers have finished reading the current clones (ports 8141, 8179, 8189).

## Baseline and target

Measured on the 32-thread machine from recorded runs (`scripts/computed-route/tools/run-timings.mjs report`, `~/.sgs-deploy-timings.jsonl`).

| What | Today | Target |
|---|---|---|
| Full clone, Indus (17 December) | 3 h 38 m | 22 min |
| Full clone, Eye Care (17 December) | 2 h 27 m | 15 min |
| Mama's, 8 surfaces from propose (19 December) | 2 h 17 m | 14 min |
| Deploy with gates (23 December) | 575 to 608 s | 60 s |
| of which full gate tier | 476 s | part of the 60 s |
| Build with fast gates | 76 s | part of the 60 s |
| Fast gates alone | 58 s | 6 s |
| Framework database reseed | about 2 min | 12 s |
| Route test suite | about 5.5 min in three parts | 33 s |

Indus stage clock times: Solve 51 min, walk 48, menu current-page read 29, apply 24, gate chain 10, inventory 10, propose 9, Fill 8, looks 7, build 4. The walk is 10 h of work over 48 min.

**Known:** the local WordPress sites are not the limit (0.5 s a page, 16 at once in 1.5 s). Solve on Indus home did five read rounds at four widths for 24 writes in 32 min. Builds on one site wait in turn (Solve 3 h 38 m and apply 2 h 31 m of queueing summed over the surfaces). One PHP render costs 260 ms as a new process and 3 ms in a warm one, byte-identical output (`E:/sgs-tmp/r9/council/tools/`). The PHP suite's part times (`scripts/data/php-suite-times.json`) were recorded before the isolation fix and need a refresh.

## Rules for every change here

- Same output, proved: the old and the new way run on the same real input and their records compare equal, or each difference is named and is the old way's fault.
- No check removed, weakened or run less often. A result may be reused only when everything it reads is unchanged, and that list of inputs is itself checked.
- The time is measured before and after on the same machine with the same load.

## Areas

| Area | Helper | Work folder |
|---|---|---|
| Page reader (`scripts/parity/`, the walk): the largest cost, and Solve is made of it | `walk` | `E:/sgs-tmp/wt-f-chk` |
| Run schedule, Solve, apply, menu current-page read, build turns | `solve` | `E:/sgs-tmp/wt-f-ind` |
| Intake, inventory, propose, Fill, gate chain, header comparison | `fill` | `E:/sgs-tmp/wt-f-mnu` |
| Database reseed, setting records, look builder, generators | `seed` | `E:/sgs-tmp/wt-f-lat` |
| Deploy, build, gates, PHP tests (and the shared PHP render service `seed` uses) | `gates` | `E:/sgs-tmp/wt-ent` |
| Route tests, browser-code tests, commit and edit checks | `tests` | `E:/sgs-tmp/wt-f-bag` |
