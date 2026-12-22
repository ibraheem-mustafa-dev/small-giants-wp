// The settings Fill wrote on purpose from a draft element other than the one Solve's pair reads for them, which Solve must
// not write over (Spec 48 FR-48-22). Solve compares each live element with the draft element its walker pair names (the
// block's root, or a part's), and a setting Fill moved from another draft element onto the block reads differently there: the
// draft's burger button pulls itself to the screen edge with its own margin of -8px, Fill writes that as the nav block's margin
// (lib/fill-part-margin.mjs), and the nav element's margin is 0, so Solve writes the 0 back. The passes below each put a value
// the draft states on one element onto a setting that paints another:
//   part-margin      a margin on a part, written as the block's own margin where the part is the block's only visible element;
//   held-band        a width wrapper's band and padding, moved onto the held children's band settings;
//   host-sole-child  a sole child's background, padding or size, written on the host block that paints the same box;
//   grid-cells       a draft grid of children that fill their cells, written as the host's flex row and each child's filling sizing.
// A block's overlay stack (`draftOverlay`, lib/fill-overlay-stack.mjs) is one more: its setting holds layers the draft draws as elements
// of their own, which Solve's pair (the block's own element) does not read, so Solve would write the block's ground alone over the stack.
// Their writes go into the surface's origin map as `decided` settings (lib/fill-skeleton.mjs::originMap carries the skeleton's),
// which Solve already refuses to change (solve.mjs::writeRound `owned`, lib/solve-loop-body.mjs::decidedByRef).
export const KEPT_HOWS = [ 'part-margin', 'held-band', 'host-sole-child', 'grid-cells' ];

// { ref: { setting: value } } of the settings those passes wrote, each with the value the node holds once Fill has finished
// (a later pass may have extended it). `flat`: the tree's nodes by index; a setting the node no longer holds is left out.
export function keptByRef( writes, flat, nodes = [], refOf = () => null ) {
	const out = {};
	for ( const rec of nodes ) {
		const setting = rec.node?.draftOverlay?.setting;
		const value = setting ? flat[ rec.index ]?.attributes?.[ setting ] : undefined;
		const ref = undefined === value || null === value ? null : refOf( flat[ rec.index ] );
		ref && ( ( out[ ref ] ??= {} )[ setting ] = structuredClone( value ) );
	}
	for ( const w of writes || [] ) {
		const value = KEPT_HOWS.includes( w.how ) ? flat[ w.index ]?.attributes?.[ w.attr ] : undefined;
		if ( undefined === value || null === value || ! w.node ) {
			continue;
		}
		( out[ w.node ] ??= {} )[ w.attr ] = structuredClone( value );
	}
	return out;
}

// The origin map with each kept setting added to its node's `decided` (a node the map does not name, a hand-authored skeleton's,
// has no origin entry and gets none). Returns the map.
export function withKept( origin, kept ) {
	for ( const [ ref, settings ] of Object.entries( kept ) ) {
		if ( origin[ ref ] ) {
			origin[ ref ].decided = { ...( origin[ ref ].decided || {} ), ...settings };
		}
	}
	return origin;
}
