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
//     (lib/fill-capped-place.mjs::filledInColumn) or in block flow (::filledInFlow, a plain container), where a block that does
//     not shrink stretches by itself;
//   - the block's own root paints a content-size keyword for its width (`fit-content`, `max-content`, `min-content`), the look
//     the framework reads from the block alone.
// A block that fills its line by itself (`auto`, a percentage, a length) is left alone, as is a node whose width is already
// written. A block with no width setting is an unmapped row naming it, never a silent `equal`.
import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { apply, unmapped } from './fill-resolve-element.mjs';
import { filledInColumn, filledInFlow } from './fill-capped-place.mjs';

const WIDTHS = [ 375, 768, 1440 ];

// A root width that sizes the box to its content.
export const CONTENT_WIDTH = /^(?:fit|max|min)-content(?:\(.*\))?$/;
// A width the draft's code leaves to the layout.
export const LEFT_TO_LAYOUT = /^(?:|auto|normal|stretch)$/;

// A block-level draft link (or a visual-only button drawn inside a linked card) whose text sits left, centre or right, in a block the
// framework lays out as a flex box that centres its content (`sgs/button`). `text-align` places nothing inside a flex box, so the
// draft's alignment is written through the block's content-alignment setting (the root setting that paints `justify-content`, found
// by the resolver) at the widths the draft is drawn at, beside the text alignment. It applies where the draft root is a link, or is
// the words of a visual-only button inside the block above's linked draft root; the block's own root is that link (its calibrated link
// setting sits at the root) and paints a flex display; and the draft root is `display: block` at every drawn width. A draft that is itself
// a flex box places its content with its own `justify-content`, which the layout rows answer.
const TEXT_TO_JUSTIFY = { left: 'flex-start', start: 'flex-start', center: 'center', right: 'flex-end', end: 'flex-end' };
const FLEX_DISPLAY = /^(?:inline-)?flex$/;

// Whether the skeleton already holds a different value in one of the settings a resolution would write.
function holdsOther( node, res ) {
	return res.writes.some( ( w ) => ! w.unit && undefined !== node.attributes?.[ w.attr ] && JSON.stringify( node.attributes[ w.attr ] ) !== JSON.stringify( w.value ) );
}

export function placeBlockLinkAlign( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	// Only a link: the block's own root carries the address (a calibrated link setting at the root, as sgs/button's url) and the
	// draft root is that link. A hero or container whose draft root is a display:block box never takes its content placement here.
	if ( ! st.db || ! root || ! Object.values( cal?.link ?? {} ).some( ( l ) => '' === l?.path ) ) {
		return [];
	}
	const drawn = WIDTHS.filter( ( w ) => {
		const snap = st.reads.widths?.[ w ]?.[ root.id ];
		return snap && ! snap.missing && Number.isFinite( snap.rect?.w );
	} );
	// The element is a link, or a visual-only button drawn inside a linked card: its words sit in the card's address, not one of their own.
	const card = st.flat[ rec.index ]?.attributes?.visualOnly === true && null != rec.parent ? st.nodes[ rec.parent ]?.targets.find( ( t ) => '' === t.slot ) : null;
	const insideCard = ( w ) => {
		const [ own, above ] = [ st.reads.widths[ w ][ root.id ], card ? st.reads.widths?.[ w ]?.[ card.id ] : null ];
		return !! above && ! above.missing && !! above.href && ( undefined === own.el || undefined === above.el || own.el.startsWith( `${ above.el }.` ) );
	};
	if ( ! drawn.length || ! drawn.every( ( w ) => st.reads.widths[ w ][ root.id ].href || insideCard( w ) ) ) {
		return [];
	}
	const read = ( w, prop ) => String( st.reads.widths[ w ][ root.id ].styles?.[ prop ] ?? '' ).trim();
	const draft = {};
	for ( const w of drawn ) {
		const justify = TEXT_TO_JUSTIFY[ read( w, 'text-align' ) ];
		if ( 'block' !== read( w, 'display' ) || ! FLEX_DISPLAY.test( String( defaultPaint( cal, '', w, 'display' ) ?? '' ).trim() ) || ! justify ) {
			return [];
		}
		draft[ w ] = justify;
	}
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'justify-content', draft, baseline: ( slot, w ) => defaultPaint( cal, slot, w, 'justify-content' ) ?? 'normal', slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
	if ( 'written' !== res.status ) {
		return [];
	}
	const node = st.flat[ rec.index ];
	if ( holdsOther( node, res ) ) {
		return [];
	}
	apply( st, rec, ref, root, 'justify-content', { ...res, how: 'block-link-align', answers: drawn }, '' );
	return res.writes.map( ( w ) => w.attr );
}

// Fill's pass for one node. st: Fill's state (lib/fill-resolve-state.mjs::makeState). Returns the settings judged.
export function placeStretched( st, rec, ref, cal ) {
	return [ ...stretchWidth( st, rec, ref, cal ), ...placeBlockLinkAlign( st, rec, ref, cal ) ];
}

function stretchWidth( st, rec, ref, cal ) {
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
	if ( ! shrinks || ! sizedByLayout || ! drawn.every( ( w ) => filledInColumn( st, rec, root, w ) || filledInFlow( st, rec, root, w ) ) ) {
		return [];
	}
	const draft = Object.fromEntries( drawn.map( ( w ) => [ w, '100%' ] ) );
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'width', draft, baseline: () => 'auto', slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
	if ( 'written' === res.status ) {
		// A width setting the skeleton already holds is the proposal's decision, never written over.
		const node = st.flat[ rec.index ];
		if ( holdsOther( node, res ) ) {
			return [];
		}
		apply( st, rec, ref, root, 'width', { ...res, how: 'stretched-fill', answers: drawn }, '' );
		return res.writes.map( ( w ) => w.attr );
	}
	unmapped( st, rec, ref, { property: 'width', value: JSON.stringify( draft ), reason: `no-setting: ${ rec.name } sizes itself to its content and has no width setting that fills the column its parent lays it out in, where the draft stretches the box across it` } );
	return [];
}
