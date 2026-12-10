---
paths:
  - "scripts/computed-route/**"
  - "scripts/parity/**"
  - "scripts/wp-build-page.js"
  - "sites/*/build/**"
  - "plugins/sgs-blocks/includes/class-sgs-container-wrapper.php"
---

# Cloning rules

Cloning runs on the computed route (Spec 48, `scripts/computed-route/`). The binding principles are in `.claude/rules/framework-principles.md`.

- **Success:** the live page matches the draft, with native block settings written through the framework DB and no cheats. Read the parity walker's output (`scripts/parity/GAP-CHECKLIST.md`) at 1440, 768 and 375.
- **Code first, render confirms** (Spec 48 R-47-4): values and intent come from the draft's code, read through the runtime (never by regex over `.dc.html`, which cannot see runtime-built structure); the render at 375/768/1440 confirms every written value and is the source only for values the draft never states (browser defaults, inheritance). On disagreement the render wins and is reported, except a listed draft defect.
- **Elements pair by draft element ID** (the runtime's `data-dc-tpl` identity, its import hosts and `sc-for` loop membership), never by wrapper-class keying. Word matching only cross-checks an identity pair and never removes one (Spec 48 FR-48-10). Pixel-diff misleads: an empty section scores a false win.
- **Diagnose from the sources first.** Before tracing a clone fault through a stage's output, read what is meant to feed that stage: Spec 48 FR-48-7 (the handoff readers and the fact record every stage reads) and Spec 48A section 3 (each handoff file, its reader and the stages that use it). A finding names the source of the value, the stage that lost it, and the `what-paints.py` output for the block before it says a setting is missing.
- **Iterating:** rerun only the stages a change makes stale (`site-run.mjs --stages ...`, `--only`, `--widths`, the walk's draft cache and `--fresh-draft`), never the whole pipeline: `scripts/computed-route/README.md` "Running only what a change needs" says which stages each kind of change needs. A closing check walks all three widths.
- **Closing:** numbers alone never close fidelity and neither does Bean's eye alone (FP-4, FP-13). Accepted differences live in the client's divergence ledger, which holds only what a clone of the draft needs: a ruling made while hand-finishing a client's site is not added to it (Bean, 2026-12-03, when every client's list was reset; what was on each is in `sites/<client>/build/qa/divergences-record-2026-12-03.md`).
- **Responsive values go in block attributes, never inline CSS:** inline beats `@media` and kills responsiveness (the no-inline-style rule is in the root `CLAUDE.md`).
- **Media is written as slots, through the schema:** the cloner writes a block's media slot (`{prefix}Source` per device, Alt, Decorative, Ratio, Width, Height, Shape) in the shape of `plugins/sgs-blocks/schemas/media-slot.schema.json` (Spec 49 §11, Spec 48 FR-48-39), never the old `Url`, `Id` and `Alt` trio. Never write Fit or Focal when the box does not crop. `alt=""` writes Decorative. (`lib/fill-media.mjs::mediaDecisions` writes through `scripts/computed-route/lib/media/`; the old `Url`, `Id`, `Alt` code is deleted.)
- **Breakpoints** (Spec 48 FR-48-50, Spec 32 FR-32-13): the device-tier system (`…Mobile` / `…Tablet` attrs) is fixed at 768/1024. Where the block has its own breakpoint setting, write the draft's exact threshold there (Bean, 2026-12-09; the code still snaps first until Spec 48 FR-48-50's new order is built). Otherwise a draft threshold within 5% of a tier snaps to it (1060 becomes 1024) and is recorded automatically in the divergence ledger as a `breakpoint-snap` entry with its distance. Otherwise use the block's `sgsCustomCss` residual as a bounded, scoped media query listed in the surface report (the channel scopes every rule to its instance; the route labels each in `sgsCustomCssNote`, Spec 32 FR-32-20). Never coerce a threshold into a tier.
- **A composite with a built-in wrapper** offers the `sgs/container` panels it needs, opt-in per block (Spec 02 "Composite wrapper rule"). A hardcoded default the wrapper injects over transferred CSS is a defect to remove, not a blocker. Universality (FP-9) and no server-side legacy fallback in a migrated composite (FP-14) apply here too.
- **Run browser work on a local mirror** (`--site local-<client>`, `.claude/dev-setup.md` "Local WordPress mirrors"), never on a Hostinger test site (its edge blocks bursts of automated loads with 403s). Where each setting paints is the setting record and each block's default look is the client's site look (`site_look.py`, offline); nothing is calibrated in a browser.
- **The clone owns its test site:** it owns every site-wide setting it builds there, the active header, footer and drawer included, and a pointer goes to the clone's post whichever post it named (Spec 48 R-48-2, FR-48-55 step 7). No route step, push or calibration writes to `eye-care-test` (root `CLAUDE.md` Sites).
- **Design-gate shared-mechanism changes** (wrapper, walker, solver) and get Bean's approval before building.

## Fixing register items

The clone-fault register (`.claude/reports/2026-12-01-clone-faults/`) holds the items still open; its cause groups are headings, not shared roots, and these rules apply to both sessions that work on it (plan `.claude/plans/2026-11-25-land-fixes-and-editor-cleanup.md` Task 10).

- **One builder owns a whole cause group across all three clients** (Bean, 2026-12-10). It first looks for a mechanism shared by the group's causes, builds it, then fixes the remainder. Done means every item in the group passes by script or on Bean's review page, never "code merged". The biggest open group goes first, with at most four or five builders at a time across both sessions.
- **Measure by script, then Bean's page.** Every merged batch is rebuilt on the touched surfaces and read by the states ledger plus `register-status`; Bean's review page gets only what no script can judge, and a confirmed item closes in the register.
- **Check the tooling inventory before calling anything uncheckable.** Read `.claude/catalogues/tooling.md` and the walk reports first (`parity/draft-live-walk.mjs` already opens drawers, mega menus, modals, slides and hover states); a checker's "cannot read this" is a gap for a builder to close in code, never a reason to queue the item for Bean's eye.
- **Announce a reseed to the other session before running it, and never reseed while the other's measurement run is in progress.** A run records the commit and framework-DB seed time it started on, and a run a reseed crossed is not counted.
- **Check `main` by commit subject** (`git log origin/main --grep '<subject>'`), never by hash or `git cherry`, before calling a builder's work unmerged: a cherry-pick gives the same change a new hash.
