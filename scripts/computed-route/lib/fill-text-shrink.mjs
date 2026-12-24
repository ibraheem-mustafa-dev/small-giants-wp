// A label the draft keeps on one line and cuts with "…" (`cutLine` of its read, lib/fill-read-collect.mjs) switches on the block's
// shrink-to-fit setting, where the block has one: the framework database keys it `input:text-shrink-min` (the button's
// `textShrinkMin`). The words then drop in size only as far as they must to fit, never below 14px, and are cut as the draft cuts
// them where even that does not fit. A deliberate difference from the draft, for buttons only (Spec 48 FR-48-134); the page
// comparison accepts it on a label the live block has shrunk, where the draft cuts it, and nowhere else (scripts/parity/lib/text-shrink.mjs). A draft label
// under 14px at any width has no room to shrink, so nothing is saved; a value the node already holds is kept.
import { setAttr } from './tree.mjs';
import { snapsOf } from './fill-resolve-state.mjs';

export const SHRINK_KEY = 'input:text-shrink-min';
export const SHRINK_FLOOR = 14;

export function textShrink( st, rec, ref ) {
	const attr = st.db?.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = ?' ).get( rec.name, SHRINK_KEY )?.attr_name;
	const node = st.flat[ rec.index ];
	if ( ! attr || node.attributes?.[ attr ] ) {
		return [];
	}
	const cuts = rec.targets.some( ( t ) => {
		const reads = Object.values( snapsOf( st, t.id ) );
		return reads.length > 0 && reads.every( ( s ) => s.cutLine >= SHRINK_FLOOR && /[\p{L}\p{N}]/u.test( s.words ?? '' ) );
	} );
	if ( ! cuts ) {
		return [];
	}
	const { before, after } = setAttr( node, { attr, value: `${ SHRINK_FLOOR }px`, merge: 'replace' } );
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'text-shrink' } );
	return [ attr ];
}
