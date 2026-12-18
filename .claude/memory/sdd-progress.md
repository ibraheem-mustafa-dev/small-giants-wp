# SDD progress: plan .claude/plans/archive/2026-12-04-border-settings-responsive.md

- Task 1: complete (commits cd7007b92..dc3e245b7, review skipped: detector script, no behaviour change)
- Task 2: complete on fix/border-2 (commits 41adb61d6..b181a84f0, review: 4 findings fixed; merges with Task 4)
- Task 3: complete on fix/border-3 (commits 2c16a2fbd..481041cc9, review: fix applied; merges with Task 4)
- Shop plan Task 1: complete (commit bbc8daf38, merged 78e99c83b; review skipped: detector, no behaviour change). Owners settled by Bean on 4 December; Task 2 starts after the border Task 4 merge.
- Task 4: complete, merged on main in 32608d2a5 (parts A to E on fix/border-4, reports E:/sgs-tmp/border-sdd/task-4b..4e-report.md; build with every fast gate passes; browser read at 375/768/1440 and editor read on local-sandybrown; review: one /code-review of all settings merges in plan `plans/archive/2026-12-05-settings-tracks-finish.md` Task 2)
- Task 5: complete (5 December: render-scope, render-check on local-mamas with 29 states differing and none visibly, editor check of local-mamas clean, docs a0246fd93, branches deleted; plan archived)
- Shop plan Task 2: complete (first part 1880fb6af; the rest merged 132ff3692, gates, build, PHP suite and browser read clean)

# SDD progress: Front H first wave (plan .claude/reports/2026-12-17-register/groups-by-cause.md "First wave ... (settled 18 December)")

Briefs and shared instructions: E:/sgs-tmp/wave1/ (COMMON.md, builder-<N>-brief.md); reports E:/sgs-tmp/wave1/b<N>-report.md; run-copy locks E:/sgs-tmp/full-runs/locks/. Dispatched 18 December: builders 1 to 5.
- Builder 3 (skeleton readers): code complete (commits 727a938ab..e1c435f14, review clean: approved, 5 minor notes, the watch item is skeleton-state-copies.mjs::oddCopies firing on a loop with no selected state). Live check pending for 9 items (IN-183, IN-206, IN-118, IN-210, IN-079, IN-174, MM-061, MM-161, MM-178); partly done IN-126, IN-135, IN-009, IN-014; IN-207 handed to Builder 2; IN-228 needs Bean's call (moving the nav's own toggle into the draft's wrapper).
