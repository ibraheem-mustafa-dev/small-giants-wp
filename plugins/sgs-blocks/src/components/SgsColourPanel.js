/**
 * THE grouped colour panel "missing half" (amended 2026-08-13,
 * corrected 2026-08-14 per Bean's direct challenge — see below).
 *
 * An earlier change's first ruling only captured the ROW SHAPE (§1 field 9a-c: swatch-left
 * row, states in a popover, never optional). Built to that ruling alone, the
 * result was individual `DesignTokenPicker` rows scattered inline inside each
 * element's OWN `PanelBody` (Icon, Background, …) — Bean rejected it on sight:
 * "those icon colour controls in the icon panel are ugly. Defo doesn't look
 * like the native setup. And, the colour setup is supposed to replace the
 * native setup at the top of the styles panel."
 *
 * ⚠ CORRECTED 2026-08-14 — the FIRST fix mounted into WordPress's own
 * `group="color"` InspectorControls slot (the same slot native's own "Color"
 * ToolsPanel occupies), reasoning that this matched the block's kept
 * `supports.color` declaration. Bean corrected this directly: "we're
 * just supposed to be taking the code and using it for our own custom
 * settings" — i.e. reuse the ROW PATTERN (`DesignTokenPicker` + `states`),
 * do NOT mount into native's own slot. Sharing that slot meant WP's own
 * native Text/Background swatches rendered alongside this panel's rows in
 * the SAME native "Color" ToolsPanel — exactly the confusion an earlier change's
 * amendment was written to remove, just relocated rather than fixed.
 *
 * This component is a fully SGS-OWNED panel, wrapped in its own `PanelBody`
 * titled "Colour", rendering every row its caller passes in `rows`. Consumers
 * must render `<SgsColourPanel>` before any other same-group
 * `<InspectorControls>` block in their `edit()` return, since WordPress
 * concatenates same-group Fills in mount order.
 *
 * ⚠ SUPERSEDED 2026-09-07 — an earlier change is STALE and no longer the ruling. An earlier change
 * (Spec 35 PART O §1 field 4b, 2026-08-15) said colour placement follows the
 * SAME resolver as every other property family — an element-scoped
 * colour belongs in ITS OWN element's TIER 1 panel, only a colour NO element
 * claims falling to a shared property-family panel. That ruling predates the
 * current gradient-colour helper set (`fillRow`/`textRow`, the
 * `gradientCapable` row shape, `sgs_resolve_text_colour_or_gradient()` and
 * friends) built afterwards specifically to let every fill/text/link colour
 * live in ONE shared panel without losing gradient/hover capability per row —
 * An earlier change's per-element split stopped matching the tooling built to serve it.
 *
 * **THE CURRENT RULE (Bean-confirmed 2026-09-07): every fill/text/link
 * colour on a block lives in THIS shared panel.** The only exemptions are
 * border colour, media/section overlay colour, and shadow colour — those
 * stay in their own dedicated composite controls (`SgsBorderControl`,
 * the overlay controls inside a background/media panel, `ShadowControl`)
 * because each pairs a colour with a genuinely non-colour sibling control
 * (style/width, opacity/blend-mode, blur/spread) that this component has no
 * slot for. A colour with no such pairing — including one a caller might be
 * tempted to leave "scoped to its own element panel" for tidiness — belongs
 * here. Do not re-add "element-scoped colour belongs in its own TIER 1
 * panel" placement language without a fresh decision superseding this one.
 *
 * ⚠ TAB: `group="styles"` (2026-08-15) — Bean corrected an earlier change's
 * original placement (default/Settings group): "the background panel which
 * has media uploads belongs in styles" — Styles holds root CSS and visuals,
 * and this framework never uses native colour supports (only their look),
 * so an earlier change's "reserve Styles for genuine native supports" premise was wrong.
 * governs WHICH TAB only; an earlier change (above) governs WHICH PANEL — the two
 * are separate rulings, not one settled together.
 *
 * `supports.color` STAYS declared (the `scripts/audit-block-uniformity.py`
 * `supports_color_missing` gate is a pipeline/DB-contract signal requiring
 * the KEY be present — verified in the gate's own source, it does not
 * inspect the sub-flag values). Its sub-flags (`text`/`background`/
 * `gradients`) must be set to `false` on the consuming block so WordPress
 * generates NO native colour UI at all — this is what actually closes the
 * overlap, not the slot choice alone. See the per-block block.json for the
 * flag change; this component makes no assumption about it.
 *
 * One row per pickable colour setting on the block — each row is exactly the
 * shape (`DesignTokenPicker` with a `states` array), so 9a-c hold
 * automatically for every consumer. A row is never hidden behind a "+" menu
 * (9c) — an entry that doesn't apply (e.g. a background colour when no
 * background shape is selected) is omitted from the `rows` array by the
 * calling block, not disclosed/undisclosed via a ToolsPanel.
 *
 * @param {Object} props
 * @param {Array}  props.rows Colour rows: `[{ key, label, states, gradientCapable }]`,
 *                            where `states` matches `DesignTokenPicker`'s own
 *                            `states` prop shape. Falsy entries are dropped,
 *                            so a caller can inline a condition
 *                            (`shape !== 'none' && { … }`) directly in the
 *                            array literal. `gradientCapable: true` (an earlier change
 *                            Task 1b "text" builder) renders the row with
 *                            `GradientCapableColourControl` instead of
 *                            `DesignTokenPicker` — same swatch/popover/tabs
 *                            shape, with a Solid/Gradient toggle per state,
 *                            for a colour whose CSS mechanism is text-colour
 *                            (`background-clip: text`). Its states carry two
 *                            ADDITIONAL fields on top of the normal
 *                            `value`/`onChange`/`linked` shape —
 *                            `gradientValue`/`onGradientChange`, the
 *                            SIBLING `{attr}Gradient` attribute's pair
 *                            (mirrors `sgs/container`'s shipped
 *                            `backgroundOverlayColour`/`overlayGradient`
 *                            precedent — two attributes, not one shared
 *                            slot). `onGradientChange` is the canonical
 *                            name across BOTH gradient-capable mechanisms
 *                            (D5) and now the ONLY one: the legacy
 *                            `gradientOnChange` spelling and the
 *                            compatibility alias that briefly accepted it
 *                            are both gone, so a state entry using the old
 *                            key silently does nothing. Write
 *                            `onGradientChange`.
 *                            Every existing row (no `gradientCapable`)
 *                            is unaffected.
 *
 *                            THREE MORE OPTIONAL PER-ROW KEYS, all additive
 *                            (2026-09-11, Spec 36 §14.9.6 / FR-41-23 / FR-41-24 —
 *                            the same shape and the same zero-blast-radius
 *                            argument as `heading` above):
 *
 *                            · `heading` — a non-interactive sub-heading
 *                            rendered immediately BEFORE the row's control
 *                            (FR-41-16).
 *                            · `after` — a React node rendered immediately
 *                            AFTER the row's control, inside the same row
 *                            wrapper, in a `.sgs-colour-panel__after` box that
 *                            `assets/css/inspector-controls.css` spaces 16px
 *                            below the colour control. It exists because a hover TREATMENT
 *                            selector and a cross-reference note have to sit
 *                            with the swatch they qualify, in the same panel,
 *                            or the operator meets the control and its
 *                            consequence in two different places (FR-41-23:
 *                            "directly beneath the Hover swatch"). ⛔ It is a
 *                            SLOT, not a component — this panel makes no
 *                            assumption about what goes in it, and a row that
 *                            omits it renders byte-identically to before.
 *                            · `contrastLargeText` — forwarded alongside
 *                            `contrastAgainst`/`contrastLabel` on the
 *                            gradient-capable branch. ⚠ Without this it was
 *                            DROPPED: a caller could set
 *                            `contrastAgainst` + `contrastLargeText: true` on
 *                            a border row and silently get the 4.5:1 TEXT
 *                            threshold instead of WCAG 1.4.11's 3:1
 *                            UI-component threshold — a contrast check
 *                            present in the source and wrong at runtime.
 *                            `SgsBorderControl` already forwards it
 *                            (its own `contrastLargeText = true` default);
 *                            this closes the gap for a border colour rendered
 *                            as a row here instead (FR-41-33).
 *
 *                            ⚠ The contrast trio still reaches
 *                            `GradientCapableColourControl` ONLY. A row that is
 *                            not `gradientCapable` renders `DesignTokenPicker`,
 *                            which carries no contrast check at all — so the
 *                            trio on such a row is inert. Stated here rather
 *                            than left to be discovered.
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import { BaseControl, PanelBody } from '@wordpress/components';
import DesignTokenPicker from './DesignTokenPicker';
import GradientCapableColourControl from './GradientCapableColourControl';

// `initialOpen` (default closed): a block passes true only where Colour is the first panel of its Styles tab, because
// only the first panel of each tab starts open (Spec 49 section 9.1; `scripts/data/first-panels.json`).
export default function SgsColourPanel( { rows, initialOpen = false } ) {
	const visible = ( rows || [] ).filter( Boolean );

	if ( ! visible.length ) {
		return null;
	}

	return (
		<InspectorControls group="styles">
			<PanelBody
				title={ __( 'Colour', 'sgs-blocks' ) }
				initialOpen={ initialOpen }
				className="sgs-colour-panel"
			>
				{ visible.map( ( row ) => {
					const Control = row.gradientCapable
						? GradientCapableColourControl
						: DesignTokenPicker;
					return (
						<div key={ row.key }>
							{ row.heading && (
								<BaseControl.VisualLabel>
									{ row.heading }
								</BaseControl.VisualLabel>
							) }
							<Control
								label={ row.label }
								states={ row.states }
								borderStyle={ row.borderStyle }
								onBorderStyleChange={ row.onBorderStyleChange }
								{ ...( row.gradientCapable
									? {
											contrastAgainst:
												row.contrastAgainst,
											contrastLabel: row.contrastLabel,
											// Spread only when the row actually declares it, so a
											// row that does not is byte-identical to before rather
											// than merely behaviourally equivalent (`undefined`
											// would hit the same default parameter, but "absent"
											// and "explicitly undefined" are distinguishable and
											// the proof should not have to argue the difference).
											...( undefined !==
											row.contrastLargeText
												? {
														contrastLargeText:
															row.contrastLargeText,
												  }
												: {} ),
									  }
									: {} ) }
							/>
							{ row.after && (
								<div className="sgs-colour-panel__after">
									{ row.after }
								</div>
							) }
						</div>
					);
				} ) }
			</PanelBody>
		</InspectorControls>
	);
}
