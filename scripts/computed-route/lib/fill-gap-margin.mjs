// A gap the draft puts between an element's stacked children, painted by the margin one of the block's settings puts under the
// child above (an item whose name sits over its count with a 6px gap, where the block spaces the name from the line below with
// `titleMarginBottom`): same look, different setting (lib/fill-equivalents.mjs's second kind). The row is the element's `row-gap`,
// which no setting of the block paints on that element. Written only where every gap the render shows between the element's
// consecutive children is the draft's gap at every width the draft read it at and each child above has a margin-bottom setting
// of its own, so no gap is left unspaced and a gap the draft's own margins make is never doubled.
import { resolveProperty } from './fill-prop.mjs';
import { refOf } from './tree.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { LOOSE } from './slot-key.mjs';

const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};

// The element's paired children, in the draft's top-to-bottom order at width `w`: the node's targets inside the element's slot
// at the shallowest depth, with a measured box. null where a width is unread for one of them.
function stackAt( st, rec, target, w ) {
	const below = rec.targets.filter( ( t ) => t.id !== target.id && t.slot.startsWith( `${ target.slot } > ` ) && ! t.slot.includes( '::' ) );
	const depth = Math.min( ...below.map( ( t ) => t.slot.split( ' > ' ).length ) );
	const peers = below.filter( ( t ) => t.slot.split( ' > ' ).length === depth );
	const rects = peers.map( ( t ) => ( { t, r: st.reads.widths?.[ w ]?.[ t.id ]?.rect } ) );
	return rects.every( ( x ) => x.r && Number.isFinite( x.r.y ) && Number.isFinite( x.r.h ) ) ? rects.sort( ( a, b ) => a.r.y - b.r.y ) : null;
}

// Whether every write of a read of the child's own margin-bottom is a setting `gapAsChildMargin` already wrote at that child (or at
// another copy of it: one setting holds every copy of a repeated item):
// the gap it wrote is the whole space the draft puts under the child (the measured distance between the boxes, the child's own
// margin included), so the child's own read of its margin (0 beside a 6px row gap) is held by that write and replacing it would
// drop the gap. Returns the held settings' names, or null when any write is not one.
export function heldByGapMargin( st, rec, target, writes ) {
	const ref = refOf( st.flat[ rec.index ] );
	const held = ( w ) => st.out.writes.some( ( o ) => 'equivalent:gap-as-margin' === o.how && o.node === ref && LOOSE( o.slot ) === LOOSE( target.slot ) && o.attr === w.attr && undefined === o.supersededBy );
	return writes?.length && writes.every( held ) ? writes.map( ( w ) => w.attr ) : null;
}

// Returns the resolver's 'written' result, or null where the rule does not apply. h: { baselineFn, apply } as fillEquivalent's.
export function gapAsChildMargin( st, rec, target, prop, draft, h ) {
	if ( 'row-gap' !== prop || '' === target.slot ) {
		return null;
	}
	const cal = st.calFor( rec.name, rec );
	const widths = Object.keys( draft ).map( Number );
	const stacks = widths.map( ( w ) => [ w, stackAt( st, rec, target, w ) ] );
	if ( ! cal || ! widths.length || stacks.some( ( [ , s ] ) => ! s || s.length < 2 ) ) {
		return null;
	}
	// The children above another one: the same elements at every width.
	const above = stacks[ 0 ][ 1 ].slice( 0, -1 ).map( ( x ) => x.t );
	const spaced = stacks.every( ( [ w, s ] ) => {
		const g = px( draft[ w ] );
		return null !== g && s.slice( 0, -1 ).every( ( x, i ) => x.t.id === above[ i ]?.id && Math.abs( s[ i + 1 ].r.y - ( x.r.y + x.r.h ) - g ) <= PX_TOL );
	} );
	if ( ! spaced ) {
		return null;
	}
	const results = above.map( ( t ) => {
		const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'margin-bottom', draft, baseline: h.baselineFn( st, rec, cal, 'margin-bottom' ), slots: [ t.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx: {}, siblings: {} } );
		return { t, res };
	} );
	if ( results.some( ( { res } ) => 'written' !== res.status ) ) {
		return null;
	}
	const ref = refOf( st.flat[ rec.index ] );
	for ( const { t, res } of results ) {
		const before = st.out.writes.length;
		h.apply( st, rec, ref, { slot: t.slot }, 'margin-bottom', { ...res, how: 'equivalent:gap-as-margin' }, t.slot );
		st.out.writes.slice( before ).forEach( ( w ) => Object.assign( w, { from: { index: rec.index, slot: target.slot } } ) );
	}
	return { ...results.at( -1 ).res, condition: 'children-stacked' };
}
