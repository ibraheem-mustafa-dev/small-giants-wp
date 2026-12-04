---
doc_type: plan
status: active
created: 2026-12-04
---

# Border settings: every part per side and per device, hover on every border, all nine styles

**Goal and why:** Bean, 4 December. Design 3 (the Indus footer's gradient line) showed that a gradient border set on one side paints all four, and asked that the shared border settings work like the width already does: each setting per side and per device, a hover colour on every border, and the nine border styles the PHP already accepts instead of three. Bean's earlier choice of three styles (August) was made under time pressure; nine is wanted where it is mechanical, three kept if it causes complications.

**Survey of 4 December** (`plugins/sgs-blocks/src/blocks/*/block.json`): 108 `SgsBorderControl` call sites in 105 files, 26 with Normal/Hover tabs; 153 border style attributes, 100 with an enum, 76 of those already list all nine; 170 border colour attributes, 53 with a Hover sibling; widths are box objects (162 of 176) or tier objects; radii are per-corner objects (214 of 230). 86 PHP files call `sgs_border_element_decls`. The editor twin is `src/utils/border-preview.js` (and `wrapper-border-preview.js`, `button-kit-style.js`).

**Target shape (settled, migration-method step 1).** One shape for every border setting, the width's own:
- a **box** `{top,right,bottom,left}` (desktop) or a **tier object** `{desktop,tablet,mobile}` of boxes; an empty tier inherits the one above, as widths do today;
- **width**: box or tier object (unchanged); the 11 scalar width attributes take the box shape;
- **style**: a keyword string (every side, every device) or the box/tier shape of keywords; type `["string","object"]`, no `enum` (an enum cannot hold an object); each value is checked by `sgs_border_style_allowed()` in PHP and by the control;
- **colour** and **colour Hover**: a colour string (every side, every device) or the box/tier shape of colours, type `["string","object"]`;
- **gradient** and **hover gradient**: a gradient string or a tier object `{desktop,tablet,mobile}` (one paint per device: the masked ring is one paint around the box, so no per-side gradient);
- **radius**: the per-corner tier object (unchanged); the 16 scalar radius attributes take it;
- a string value keeps meaning "every side, every device", so every value saved on every site today stays valid and renders the same: **no saved-content migration and no sweep of any site**, the live shop included. This is the CSS shorthand rule, not a legacy fallback (FP-14 concerns render.php ignoring `$content`).

**How it runs:** `/subagent-driven-development` with the progress file `.claude/memory/sdd-progress.md`; implementers load `/sgs-wp-engine` and follow `.claude/skills/migration-method/SKILL.md` for every change spanning more than 3 files (detector first: survey, fix, check, self-test). Each implementer works in its own worktree `E:\sgs-tmp\wt-border-<n>` on `fix/border-<n>`, merged to `main` and deleted the same session. Heavy runs go through `scripts/computed-route/tools/heavy-slot.mjs run`. Builds from PowerShell with `$env:SGS_BUILD_WORKERS='3'` and `npm run build -- --serial`. Nothing is deployed: each site's next deploy carries it after render-scope and the checks it names.

**Done when:** a block's border can be set per side and per device for width, style, colour and hover colour, with a gradient per device, from the inspector; every border colour has a hover colour; every style control offers the nine styles; a one-side gradient border paints only that side; every value saved today renders byte-identical (render-scope reports no page whose output changes except through the gradient-ring fix, and those pages are listed); the gates below pass.

## Wave 1

### Task 1: The border detector (survey, check, self-test)

Build `plugins/sgs-blocks/scripts/border-settings/survey.py` (migration-method step 2): for every block, each border setting group (prefix; width, style, colour, colour Hover, gradient, hover gradient, radius), its `block.json` type, enum and default, whether it matches the target shape above, whether a Hover sibling exists, which `SgsBorderControl` call site edits it (and whether it passes hover and style options), and how render.php paints it (`sgs_border_element_decls`, another shared helper, or hand-built CSS). `--check` exits non-zero while any group misses the target; `--json` writes the census; `--self-test` proves the check fails on a seeded wrong shape for each rule. Read the framework DB read-only for block attributes where it holds them (FP-1); `block.json` is the source for types and enums. No behaviour change. Report the census counts and every group whose render path is not the shared assembler (those need a decision before Task 4).

## Wave 2 (parallel: different files)

### Task 2: The PHP border assembler reads the target shape, and the gradient ring follows each side

In `plugins/sgs-blocks/includes/helpers-border-style.php` (`sgs_border_element_decls` and its helpers) and `includes/helpers-tokens.php::sgs_border_gradient_css`:
- style, colour and colour Hover accept a string or the box/tier shape: a uniform value prints today's declarations byte-identical; a per-side value prints `border-top-style` etc.; a tier object prints the tablet and mobile values in the assembler's existing `tablet`/`mobile` buckets;
- gradient and hover gradient accept a string or a tier object;
- every colour map entry may name a hover attribute; hover follows the touch contract through `sgs_hover_state_rules()` as today;
- the gradient ring takes each side's own width (today `sgs_border_edge_width` returns the largest side and the ring pads all four): a top-only 5px gradient border paints only the top edge; per tier when the width is tiered; radius still respected;
- style values are checked by `sgs_border_style_allowed()`. Tests in `plugins/sgs-blocks/tests/php/` written first and seen failing: byte-identical output for every shape used today (take the cases from Task 1's census), per-side and per-tier style and colour, hover per side, a tiered gradient, the one-side gradient ring (also measured in Chromium on a temporary page of `local-sandybrown` at 375, 768 and 1440, page deleted after). Run the PHP suite through the heavy slot; `ContainerWrapperTest::test_base_margin_is_important_and_base_padding_is_not` is known failing on main and not this task's.

### Task 3: The border control edits the target shape, with hover and nine styles

In `plugins/sgs-blocks/src/components/SgsBorderControl.js`, `BorderStyleControl.js` and the editor twin `src/utils/border-preview.js` (plus `wrapper-border-preview.js` and `button-kit-style.js` where they paint borders):
- style and colour get the width's linked/unlinked sides and device switcher (reuse `ResponsiveBoxControl`'s mechanics; do not build a second switcher); a uniform choice stores a string, so a block whose value is untouched saves nothing new;
- the colour popover always shows Normal and Hover tabs when the block has a hover attribute (Task 4 gives every block one);
- the style picker offers the nine styles (`ALL_BORDER_STYLES`) by default;
- the gradient toggle stores a string or a tier object per device;
- the editor preview paints what Task 2's PHP paints for each shape. Prove it with the component's unit tests (written first) and a browser check of the block editor on `local-sandybrown`: set a top-only dashed border on one block at tablet, a hover colour, and see the canvas match the front end. `npm run build` passes; `node plugins/sgs-blocks/scripts/audit-inline-styling.js --check` exits 0.

## Wave 3

### Task 4: Every block takes the target shape (the migration)

Using Task 1's detector as the gate (`survey.py --check` must reach 0):
- `block.json`: style and colour (and Hover) types become `["string","object"]`, enums removed; the 11 scalar widths and 16 scalar radii take the target shape with a string still accepted; every border colour without a Hover sibling gains one (and a hover gradient where the block has a gradient);
- every `SgsBorderControl` call site passes the hover attribute and the nine styles;
- every border panel built another way moves onto `SgsBorderControl`, so every block's border panel looks and works the same (Bean, 4 December): a standalone style dropdown in the panel (`<BorderStyleControl` outside the shared control, about 5 files), WordPress's own `BorderBoxControl`/`BorderControl` (about 13 files), border settings edited through a plain select, box or colour control, and blocks whose border settings sit in a kit (choice-flow, decorative-image, filter-search, media, mega-aside to check); Task 1's detector lists them and fails while any remain;
- every render.php painting a border through the assembler passes the hover attribute in its colour map; a block that paints its border by hand is moved onto the assembler or listed for Bean with the reason it cannot be;
- regenerate what reads attributes: `/sgs-update` (framework DB), the setting records (`check.py --changed --restamp`), `plugins/sgs-blocks/scripts/generate-media-attributes.mjs` where a media slot carries a border. Gates: `survey.py --check`, `scripts/migrate-border-element.py --check`, `audit-inline-styling.js --check`, `scripts/check-dead-pattern-attrs.py`, the inspector scan, the PHP suite and the build. Commit in at least three commits (FP-5): detector-clean `block.json` changes, call sites, render maps.

### Task 5: Prove nothing saved today changes, and record it

- `python scripts/render-scope/render-scope.py --before <main before Task 2> --after <head> --mirrors local-mamas,local-indus,local-eye-care`; for the pages it lists, `render-check.py` once on the mirror carrying most of them (render-scope README, "What to do with the answer"). Every difference must be the gradient-ring fix; anything else goes back to its task.
- Block editor check (`build-deploy.py --gate-only` is not needed; open `local-mamas` content in the editor) for block validation errors on pages with border settings.
- Update Spec 02 (the border control and assembler requirement), Spec 35 (inspector standard: border field), `.claude/rules/colour-emission.md` (the border row) and `.claude/catalogues/helpers.md`; the Design 3 entry in `reports/2026-12-01-clone-faults/designs.md` notes the ring fix as built; LEDGER.
