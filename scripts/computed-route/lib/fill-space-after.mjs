// The space a dissolved wrapper puts after the block before it (Spec 48 section 3.4 step 3).
//
// A wrapper the skeleton unwraps is no block, so a top margin its code sets (a hero's grid held 40px below the breadcrumbs, 28px on
// a phone) has no element of its own in the clone and was lost: the children's spacing reads each child's own margins only. The
// skeleton names the wrapper on the block built from its preceding sibling (`draftSpaceAfter`, lib/skeleton-write-slots.mjs::
// spaceAfter); the wrapper is read as a target of its own (SPACE_AFTER_SLOT, lib/fill-skeleton.mjs). This pass, made on the draft
// reads before Fill resolves anything (fill.mjs, beside stackOverlayLayers), writes the distance the draft renders between the
// block's box and the wrapper's box into the block's `margin-bottom` read at each width where the wrapper's own top margin is
// above zero and that distance exceeds the block's own bottom margin, so the generic resolver writes it to the block's margin
// setting, tiered like any other read, and the spacing plan (lib/fill-resolve-state.mjs::planSpacing) moves it into the parent's
// gap where the parent owns the gaps. The rendered distance is the margin as the draft lays it out, whether the two margins
// collapse (block flow) or add (flex or grid). A width the wrapper adds no top margin at keeps the block's own read. The
// wrapper's reads and target are then removed: it paints nothing the block draws. An unwrapped element that is another block's own
// draft element (a consent field's label) is no lost wrapper: that block keeps its margin, so nothing is folded.
// Mutates `reads` and the records' targets; returns one line per node folded.
import { SPACE_AFTER_SLOT } from './fill-skeleton.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};
const round2 = ( n ) => Math.round( n * 100 ) / 100;
const drawn = ( s ) => !! s && ! s.missing && false !== s.inFlow && !! ( s.layoutRect || s.rect );
const boxOf = ( s ) => s.layoutRect || s.rect;

// The bottom margin the block takes at one width: the rendered distance from its box to the wrapper's, or null when the wrapper
// adds no top margin there, either box is not drawn in the flow, or the distance is no more than the block's own bottom margin.
// The site's trail (`trail`, lib/site-trail.mjs) leaves its host, so all the space below it is its own margin, however the draft
// made it (a margin or the parent's row gap); `kept`: the element after it is a block of the page, which keeps its own margin.
export function spaceAt( own, wrapper, { trail = false, kept = false } = {} ) {
	if ( ! drawn( own ) || ! drawn( wrapper ) || ( ! trail && px( wrapper.styles?.[ 'margin-top' ] ) <= PX_TOL ) ) {
		return null;
	}
	const a = boxOf( own );
	const gap = round2( boxOf( wrapper ).y - ( a.y + a.h ) - ( trail && kept ? px( wrapper.styles?.[ 'margin-top' ] ) : 0 ) );
	return gap > px( own.styles?.[ 'margin-bottom' ] ) + PX_TOL ? gap : null;
}

export function foldSpaceAfter( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		if ( ! rec.targets.some( ( t ) => SPACE_AFTER_SLOT === t.slot ) ) {
			continue;
		}
		const rootId = `${ rec.index }:`;
		const id = `${ rec.index }:${ SPACE_AFTER_SLOT }`;
		const folded = [];
		const after = rec.node?.draftSpaceAfter?.tpl;
		const trail = !! rec.node?.siteTrail;
		const kept = trail && nodes.some( ( n ) => after && n.node?.draftRef?.tpl === after );
		const owned = ! trail && nodes.some( ( n ) => n !== rec && after && n.node?.draftRef?.tpl === after );
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const own = reads.widths[ w ]?.[ rootId ];
			const gap = owned ? null : spaceAt( own, reads.widths[ w ]?.[ id ], { trail, kept } );
			if ( null !== gap ) {
				own.styles[ 'margin-bottom' ] = `${ gap }px`;
				const declared = reads.declared?.[ w ]?.[ rootId ];
				declared && ( declared[ 'margin-bottom' ] = `${ gap }px` );
				folded.push( `${ w }: ${ gap }px` );
			}
			delete reads.widths[ w ]?.[ id ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ id ];
		}
		// The 16px sweep holds no distance between two boxes, so the block's bottom margin has no sweep where it was folded: the
		// resolver tiers the three read widths.
		folded.length && reads.sweep?.[ rootId ] && delete reads.sweep[ rootId ][ 'margin-bottom' ];
		reads.sweep && delete reads.sweep[ id ];
		rec.targets = rec.targets.filter( ( t ) => SPACE_AFTER_SLOT !== t.slot );
		folded.length && lines.push( `node ${ rec.index }: margin-bottom read as the space to the wrapper after it (${ rec.node?.draftSpaceAfter?.tpl ?? '' }) at ${ folded.join( ', ' ) }` );
	}
	return lines;
}
