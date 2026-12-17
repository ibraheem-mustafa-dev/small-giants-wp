# Track S (label s-shop; plan Task 15): the shop pieces MIC needs

Start from `main` once rf7 and rf8 have merged (the main session tells you). MIC's draft has a shop, and these shop items from the 2026-11-24 plan were never started (`i1-branches.out` rows rf7-shop-forms and rf8-plumbing, "Not started"). Evidence: `.claude/plans/2026-11-24-clone-root-fixes.md` RF7 and the Restore map's shop rows only. Each with a test that fails on main.

1. Built 2026-12-17 on the R250b branch, not yet run on a site: Fill writes every shop surface's look through `lib/fill-part-look-modes.mjs::partLookModeWrites` (Spec 48 FR-48-87; the `shop-look` stage built 2026-12-04 is gone), so part-look mode rules write the shop blocks' settings (wishlist hearts, brand overlays, saving badges: `data/part-look-modes.json`) on the nodes of each surface's tree and Solve judges them. The "offline Fill" check below covers it; check the live look with `part-look.mjs --verify` on a scratch copy.
2. A template product card's `variantStyle`, and related-product cards.
3. The buy-box layout write (FR-48-60, `takeColumn`).

Done when: an offline Fill of `mamas-munches-redesign/shop,product` against `baseline-main` writes the part-look settings, the card's `variantStyle`, the related cards and the buy-box layout, with no surface worse.
