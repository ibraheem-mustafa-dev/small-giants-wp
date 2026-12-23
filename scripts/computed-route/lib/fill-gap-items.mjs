// What a gap separates (lib/fill-resolve-state.mjs::planSpacing). A flex or grid gap runs between the items of the element that holds
// it. A node's child blocks are those items in an ordinary container, but not where the block draws the layout itself: a split
// hero's grid lays out a text column and a picture, while its child blocks are the lines inside the column. The draft read names the
// item each child stands in (`layoutItemOf`, lib/fill-read-collect.mjs::collectMany), so the gap is judged from the items:
//   own      each child is an item itself: the children's boxes are measured, as before;
//   inside   each child stands alone inside an item (a form field inside its label): the item's box is measured;
//   shared   two shown children stand in one item: the spaces between them are not the gap, so the draft's own gap stands and the
//            children keep those spaces themselves.
// A read with no item for a child (an older read, a child drawn elsewhere in the draft) decides as `own`.
import { resolveProperty } from './fill-prop.mjs';

// children: node indices in tree order; rects: their boxes at the width, null for one not drawn; held: the gap holder's read.
// Returns { shared, boxes }: the boxes to judge the gap from, each with the child's own margin only where the child is the item.
export function gapItems( children, rects, held ) {
	const stands = children.map( ( c, i ) => ( rects[ i ] && false !== rects[ i ].inFlow && ( rects[ i ].w > 0 || rects[ i ].h > 0 ) ? held?.layoutItemOf?.[ c ] ?? null : null ) );
	const named = stands.filter( Boolean );
	if ( new Set( named.map( ( s ) => s.item ) ).size < named.length ) {
		return { shared: true, boxes: rects };
	}
	return { shared: false, boxes: rects.map( ( r, i ) => ( stands[ i ] && ! stands[ i ].self ? { ...stands[ i ].box, inFlow: r.inFlow } : r ) ) };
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
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'row-gap', draft: { [ width ]: gap }, baseline: () => null, slots: [ at.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx: {}, siblings: {} } );
	return 'written' === res.status ? parseFloat( gap ) : 0;
}
