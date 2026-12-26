// What a gap separates (lib/fill-resolve-state.mjs::planSpacing). A flex or grid gap runs between the items of the element that holds
// it. A node's child blocks are those items in an ordinary container, but not where the block draws the layout itself: a split
// hero's grid lays out a text column and a picture, while its child blocks are the lines inside the column. The draft read names the
// item each child stands in (`layoutItemOf`, lib/fill-read-collect.mjs::collectMany), so the gap is judged from the items:
//   own      each child is all its item holds: the children's boxes are measured, so a dissolved wrapper's padding counts as space;
//   inside   the item draws more than the child (a field's label above its control): the box of what it draws is measured;
//   shared   two shown children stand in one item: the spaces between them are not the gap, so the draft's own gap stands and the
//            children keep those spaces themselves.
// A read with no item for a child (an older read, a child drawn elsewhere in the draft) decides as `own`.
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { carriedGaps } from './fill-spacing.mjs';

// children: node indices in tree order; rects: their boxes at the width, null for one not drawn; held: the gap holder's read.
// Returns { shared, boxes, stands }: the boxes to judge the gap from, each with the child's own margin only where the child is the
// item, and the item each child stands in (null where none was read).
export function gapItems( children, rects, held ) {
	const stands = children.map( ( c, i ) => ( rects[ i ] && false !== rects[ i ].inFlow && ( rects[ i ].w > 0 || rects[ i ].h > 0 ) ? held?.layoutItemOf?.[ c ] ?? null : null ) );
	const named = stands.filter( Boolean );
	if ( new Set( named.map( ( s ) => s.item ) ).size < named.length ) {
		return { shared: true, boxes: rects, stands };
	}
	return { shared: false, stands, boxes: rects.map( ( r, i ) => ( stands[ i ] && ! stands[ i ].self ? { ...stands[ i ].box, inFlow: r.inFlow } : r ) ) };
}

// Each child's box and own margins as far as the parts its block draws reach. A draft wrapper the skeleton unwrapped (a pinned
// track's held stage) and a part drawn beside the child's own element (the prompt above a swipe strip) are inside the block, so
// the space to a neighbour is measured to them, and the own element's margin on that side is inside the box. A part that
// overlaps another child's box belongs to more than this one and is left out. parts: each child's part boxes. Returns { rects, own }.
export function drawnReach( rects, own, parts ) {
	const clear = ( p, i ) => rects.every( ( o, j ) => j === i || ! o || p.y >= o.y + o.h - PX_TOL || p.y + p.h <= o.y + PX_TOL );
	const reach = rects.map( ( r, i ) => {
		if ( ! r ) {
			return { rect: r, own: own[ i ] };
		}
		const mine = ( parts[ i ] || [] ).filter( ( p ) => p && p.h > 0 && clear( p, i ) );
		const y = Math.min( r.y, ...mine.map( ( p ) => p.y ) );
		const end = Math.max( r.y + r.h, ...mine.map( ( p ) => p.y + p.h ) );
		const margins = own[ i ] && { top: y < r.y - PX_TOL ? 0 : own[ i ].top, bottom: end > r.y + r.h + PX_TOL ? 0 : own[ i ].bottom };
		return { rect: { ...r, y, h: end - y }, own: margins };
	} );
	return { rects: reach.map( ( c ) => c.rect ), own: reach.map( ( c ) => c.own ) };
}

// The space each child must carry as its bottom margin (lib/fill-spacing.mjs::carriedGaps), judged where that space is: between the
// children of one item, item by item, when items are shared (the space to the next item is the gap's); between the items' boxes
// when each child stands alone inside its own, whose margins sit inside the item, so the child keeps its own on top.
// own: each child's { top, bottom } margins in px. Returns [ { at, bottom } ].
export function carriedSpaces( { rects, own, shared, boxes, stands, before }, collapses ) {
	if ( shared ) {
		return [ ...new Set( stands.filter( Boolean ).map( ( s ) => s.item ) ) ].flatMap( ( item ) => carriedGaps( rects.map( ( r, i ) => ( stands[ i ]?.item === item ? r : null ) ), own, collapses, before ) );
	}
	const inside = ( i ) => stands[ i ] && ! stands[ i ].self;
	return carriedGaps( boxes, own.map( ( o, i ) => ( o && inside( i ) ? { top: 0, bottom: 0 } : o ) ), collapses, before )
		.map( ( { at, bottom } ) => ( { at, bottom: bottom + ( inside( at ) ? Math.max( 0, own[ at ].bottom ?? 0 ) : 0 ) } ) );
}

// The gap (px) the clone already shows under a child that shares its item with others: the row gap of the draft element laying the
// child out, where another of the node's own elements reads it and a setting of the block paints that gap there (a hero's text column
// and its content gap). 0 where no setting does: the child then carries the whole space as its margin, so each space is written once.
export function innerGap( { st, rec, child, held, holderId, width } ) {
	const by = held?.layoutItemOf?.[ child ]?.by ?? [];
	const at = rec.targets.find( ( t ) => t.id !== holderId && '' !== t.slot && by.includes( t.id ) );
	const gap = at ? String( st.reads.widths[ width ]?.[ at.id ]?.styles?.[ 'row-gap' ] ?? '' ) : '';
	if ( ! /^[\d.]+px$/.test( gap ) || ! parseFloat( gap ) ) {
		return 0;
	}
	const cal = st.calFor( rec.name, rec );
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'row-gap', draft: { [ width ]: gap }, baseline: () => null, slots: [ at.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: [], fontPx: {}, siblings: {} } );
	return 'written' === res.status ? parseFloat( gap ) : 0;
}
