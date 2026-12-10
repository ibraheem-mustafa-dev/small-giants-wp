// A box the draft stretches across its parent where the clone's block sizes itself to its content (Spec 48 FR-48-8, EC-017).
// A draft link written `display: flex` inside a column fills the column's line: no width is declared, the browser stretches
// it. Fill read that width as the box's used size (lib/fill-resolve-element.mjs: `used-size`, nothing to write), and a block
// whose own root paints a content-sized width (`sgs/button`: `width: fit-content`, the record of its look) then shrank to its
// text in the clone: a phone card 154px wide beside the draft's 327px.
// After a node's looks are written, a root the draft stretches is judged again from the draft, per device. It takes
// `width: 100%` through the block's width setting (the one a declared `width: 100%` takes) when, at every device the element
// is drawn at:
//   - the draft declares no width (nothing, `auto`, `normal` or `stretch`), so the layout sized it;
//   - the draft's box is as wide as its parent's line and the clone's parent lays its children out in a column
//     (lib/fill-capped-place.mjs::filledInColumn), where a block that does not shrink stretches by itself;
//   - the block's own root paints a content-size keyword for its width (`fit-content`, `max-content`, `min-content`), the look
//     the framework reads from the block alone.
// A block that fills its line by itself (`auto`, a percentage, a length) is left alone, as is a node whose width is already
// written. A block with no width setting is an unmapped row naming it, never a silent `equal`.
import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { apply, unmapped } from './fill-resolve-element.mjs';
import { filledInColumn } from './fill-capped-place.mjs';

const WIDTHS = [ 375, 768, 1440 ];

// A root width that sizes the box to its content.
export const CONTENT_WIDTH = /^(?:fit|max|min)-content(?:\(.*\))?$/;
// A width the draft's code leaves to the layout.
export const LEFT_TO_LAYOUT = /^(?:|auto|normal|stretch)$/;

// Fill's pass for one node. st: Fill's state (lib/fill-resolve-state.mjs::makeState). Returns the settings judged.
export function placeStretched( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	if ( ! st.db || ! root || null === rec.parent || undefined === rec.parent ) {
		return [];
	}
	const drawn = WIDTHS.filter( ( w ) => {
		const snap = st.reads.widths?.[ w ]?.[ root.id ];
		return snap && ! snap.missing && Number.isFinite( snap.rect?.w );
	} );
	if ( ! drawn.length || st.out.writes.some( ( w ) => w.index === rec.index && '' === w.slot && 'width' === w.prop ) ) {
		return [];
	}
	const shrinks = drawn.every( ( w ) => CONTENT_WIDTH.test( String( defaultPaint( cal, '', w, 'width' ) ?? '' ).trim() ) );
	const sizedByLayout = drawn.every( ( w ) => LEFT_TO_LAYOUT.test( String( st.reads.declared?.[ w ]?.[ root.id ]?.width ?? '' ).trim() ) );
	if ( ! shrinks || ! sizedByLayout || ! drawn.every( ( w ) => filledInColumn( st, rec, root, w ) ) ) {
		return [];
	}
	const draft = Object.fromEntries( drawn.map( ( w ) => [ w, '100%' ] ) );
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'width', draft, baseline: () => 'auto', slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
	if ( 'written' === res.status ) {
		// A width setting the skeleton already holds is the proposal's decision, never written over.
		const node = st.flat[ rec.index ];
		if ( res.writes.some( ( w ) => ! w.unit && undefined !== node.attributes?.[ w.attr ] && JSON.stringify( node.attributes[ w.attr ] ) !== JSON.stringify( w.value ) ) ) {
			return [];
		}
		apply( st, rec, ref, root, 'width', { ...res, how: 'stretched-fill', answers: drawn }, '' );
		return res.writes.map( ( w ) => w.attr );
	}
	unmapped( st, rec, ref, { property: 'width', value: JSON.stringify( draft ), reason: `no-setting: ${ rec.name } sizes itself to its content and has no width setting that fills the column its parent lays it out in, where the draft stretches the box across it` } );
	return [];
}
