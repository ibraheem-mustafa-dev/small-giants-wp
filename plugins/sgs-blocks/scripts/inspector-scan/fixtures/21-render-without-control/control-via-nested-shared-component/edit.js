/**
 * NEGATIVE CONTROL for TRANSITIVE shared-component resolution.
 *
 * This edit.js renders <BackgroundPanel> and nothing else. Neither of the two overlay attributes in block.json
 * is named in this file, nor in BackgroundPanel.js, which forwards the
 * whole props object down to <BackgroundMediaPanel> (src/blocks/container/
 * components/BackgroundPanel.js). The names only ever appear TWO levels down, in
 * BackgroundMediaPanel.js, which destructures `backgroundOverlayColour` and
 * `backgroundOverlayGradient` from the attributes it is given.
 *
 * A resolver that expands one level lands on a file naming neither and reports
 * two false defects. That is exactly what happened on the live tree: a QC
 * council measured 20 such findings across the four blocks rendering
 * <BackgroundPanel> (container, hero, trust-bar).
 *
 * RE-AIMED 2026-12-17: this fixture used to name `overlayGradient` and rely on
 * BackgroundPanel -> GradientOverlayControl. The media refactor (Spec 49 8.2)
 * made BackgroundPanel forward to BackgroundMediaPanel and nothing on that path
 * names `overlayGradient` any more, so the rule flagged it, correctly: the premise
 * was stale, the rule was right. The attribute is now the one the chain does
 * name. If the chain changes again this fixture starts flagging and says so.
 * Do NOT name an attribute the chain does not own to make a failure go away.
 *
 * Shared components resolve against the REAL src/ tree, not the fixture copy
 * (see REAL_SRC in core/components.js and the same reasoning in core/selftest.js),
 * so this genuinely exercises the production component graph — and still guards
 * against the nesting being deleted.
 */export default function Edit( { attributes, setAttributes } ) {
	return (
		<InspectorControls>
			<BackgroundPanel attributes={ attributes } setAttributes={ setAttributes } />
		</InspectorControls>
	);
}
