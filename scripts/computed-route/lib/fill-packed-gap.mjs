// The gap a block's row must reproduce when the draft groups the row's items differently from the block (Spec 48 FR-48-6). A part
// of the block lays its items out as one flex row or column with one gap setting (a drawer's top row: the logo, a slot of icons and
// the close button). The draft can draw the same items as `[logo] [[icon, icon, close]]`: its row declares one gap (10px, between
// the logo and the group, which `space-between` makes invisible) and an inner group declares another (8px, between the icons and
// the close button). The block has no inner group around the close button, so the gap between its icons slot and its close
// button is the row's own gap setting: reading the row's declared gap writes 10px and the clone draws 10px where the draft draws 8px.
//
// The gap a setting must reproduce is the one the layout shows between the items that sit packed together, not the one a
// declaration states. Each width: the row's items are the part's own child targets and the child nodes whose draft boxes lie inside the
// row's box (a node's box is the union of its own element and its descendants'; where that union runs into another item, the box of
// its descendants alone). Consecutive items on one line are paired and the draft distance between each pair is measured along the
// main axis. A pair farther apart than the declared gap is where free space went (`space-between`, an auto margin); a pair at the
// declared gap agrees with it. Only a pair CLOSER than the declared gap shows the grouping: the gap becomes the distance the packed
// pairs show, when they all show the same one and no pair sits at the declared gap (one setting cannot hold both). A pair whose
// facing sides carry a margin is no evidence of the gap and is left out.
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { READ_WIDTHS } from './read-logic.mjs';

const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const round2 = ( n ) => Math.round( n * 100 ) / 100;

// The layout box of a read, or null where it is missing, out of flow or empty.
const boxOf = ( s ) => {
	const r = s && ! s.missing && false !== s.inFlow ? s.layoutRect || s.rect : null;
	return r && Number.isFinite( r.x ) && Number.isFinite( r.y ) && ( r.w > 0 || r.h > 0 ) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null;
};

const union = ( boxes ) => {
	const x = Math.min( ...boxes.map( ( b ) => b.x ) );
	const y = Math.min( ...boxes.map( ( b ) => b.y ) );
	return { x, y, w: Math.max( ...boxes.map( ( b ) => b.x + b.w ) ) - x, h: Math.max( ...boxes.map( ( b ) => b.y + b.h ) ) - y };
};

const inside = ( b, outer ) => b.x >= outer.x - PX_TOL && b.y >= outer.y - PX_TOL && b.x + b.w <= outer.x + outer.w + PX_TOL && b.y + b.h <= outer.y + outer.h + PX_TOL;
const overlap = ( a, b ) => Math.min( a.x + a.w, b.x + b.w ) - Math.max( a.x, b.x ) > PX_TOL && Math.min( a.y + a.h, b.y + b.h ) - Math.max( a.y, b.y ) > PX_TOL;

// The node indexes below one node, depth first.
const below = ( st, i ) => ( st.nodes[ i ]?.children || [] ).flatMap( ( k ) => [ k, ...below( st, k ) ] );

// The row's items at one width, each { key, box, side margins } with boxes along `main`, or null where one cannot be told.
function itemsAt( st, rec, target, w, rowBox ) {
	const read = ( id ) => st.reads.widths?.[ w ]?.[ id ];
	const own = rec.targets.filter( ( t ) => t.slot.startsWith( `${ target.slot } > ` ) && ! t.slot.includes( '::' ) );
	const depth = Math.min( ...own.map( ( t ) => t.slot.split( ' > ' ).length ), Infinity );
	const items = own.filter( ( t ) => t.slot.split( ' > ' ).length === depth ).map( ( t ) => ( { key: t.id, box: boxOf( read( t.id ) ), styles: read( t.id )?.styles } ) );
	const rootIdOf = ( i ) => st.nodes[ i ]?.targets.find( ( t ) => '' === t.slot )?.id;
	const lone = [];
	for ( const c of rec.children || [] ) {
		const id = rootIdOf( c );
		const mine = boxOf( read( id ) );
		const inner = below( st, c ).map( ( d ) => boxOf( read( rootIdOf( d ) ) ) ).filter( ( b ) => b && inside( b, rowBox ) );
		const withIn = mine && inside( mine, rowBox ) ? [ mine, ...inner ] : inner;
		if ( withIn.length ) {
			lone.push( { key: id, box: union( withIn ), innerBox: inner.length ? union( inner ) : null, styles: read( id )?.styles, held: mine && inside( mine, rowBox ) } );
		}
	}
	const all = [ ...items, ...lone ].filter( ( x ) => x.box );
	// A node whose own element encloses another item (the draft's group around the close button) stands as its descendants alone.
	for ( const x of lone ) {
		if ( all.includes( x ) && all.some( ( y ) => y !== x && y.box && overlap( x.box, y.box ) ) ) {
			x.box = x.innerBox ?? null;
			x.styles = undefined;
		}
	}
	const kept = all.filter( ( x ) => x.box );
	return kept.some( ( x, i ) => kept.some( ( y, j ) => j > i && overlap( x.box, y.box ) ) ) ? null : kept;
}

// The main-axis gap the draft's items show between those that sit packed together, by width: { draft, changed, kept }. `draft` is
// the gap's draft ({ width: value }); `changed` lists { width, from, to, between: [ keyA, keyB ] }; `kept` names a width whose packed
// pairs disagree with each other or with the declared gap. Anything the rule cannot decide leaves the width's value as it was.
function packedMain( { st, rec, target, prop, draft } ) {
	const out = { draft: { ...draft }, changed: [], kept: [] };
	for ( const w of Object.keys( draft ).map( Number ).filter( ( x ) => READ_WIDTHS.includes( x ) ) ) {
		const s = st.reads.widths?.[ w ]?.[ target.id ];
		const rowBox = boxOf( s );
		const display = String( s?.layoutDisplay || s?.styles?.display || '' );
		// A gap that is no px length (`normal`) is null: no distance is closer than it, so the width keeps its value.
		const g = px( draft[ w ] );
		if ( ! rowBox || ! /flex$/.test( display ) ) {
			continue;
		}
		const column = /^column/.test( String( s.styles?.[ 'flex-direction' ] ?? 'row' ) );
		if ( ( column ? 'row-gap' : 'column-gap' ) !== prop ) {
			continue;
		}
		const items = itemsAt( st, rec, target, w, rowBox );
		if ( ! items ) {
			continue;
		}
		const start = ( b ) => ( column ? b.y : b.x );
		const size = ( b ) => ( column ? b.h : b.w );
		const across = ( a, b ) => ( column ? Math.min( a.x + a.w, b.x + b.w ) - Math.max( a.x, b.x ) : Math.min( a.y + a.h, b.y + b.h ) - Math.max( a.y, b.y ) ) > PX_TOL;
		const margin = ( x, side ) => px( x.styles?.[ `margin-${ side }` ] ) ?? 0;
		const sorted = [ ...items ].sort( ( a, b ) => start( a.box ) - start( b.box ) );
		const pairs = [];
		for ( let i = 1; i < sorted.length; i++ ) {
			const a = sorted[ i - 1 ];
			const b = sorted[ i ];
			const [ after, before ] = column ? [ 'bottom', 'top' ] : [ 'right', 'left' ];
			if ( across( a.box, b.box ) && 0 === margin( a, after ) && 0 === margin( b, before ) ) {
				pairs.push( { a: a.key, b: b.key, d: round2( start( b.box ) - start( a.box ) - size( a.box ) ) } );
			}
		}
		const closer = pairs.filter( ( p ) => p.d >= 0 && p.d < g - PX_TOL );
		if ( ! closer.length ) {
			continue;
		}
		const atGap = pairs.filter( ( p ) => Math.abs( p.d - g ) <= PX_TOL );
		const packed = closer.every( ( p ) => Math.abs( p.d - closer[ 0 ].d ) <= PX_TOL );
		if ( atGap.length || ! packed ) {
			out.kept.push( { width: w, declared: draft[ w ], reason: atGap.length ? 'a pair of items sits at the declared gap, the rest closer' : 'the packed pairs show different gaps', pairs } );
			continue;
		}
		out.draft[ w ] = `${ closer[ 0 ].d }px`;
		out.changed.push( { width: w, from: draft[ w ], to: out.draft[ w ], between: [ closer[ 0 ].a, closer[ 0 ].b ] } );
	}
	return out;
}

// The gap a row part's gap read must write: `prop` is the read ('column-gap' or 'row-gap'), `drafts` every draft of the element
// ({ property: { width: value } }). The main-axis gap (the column gap of a row, the row gap of a column) is the one the items show
// packed (`packedMain`). The cross-axis gap, which spaces flex lines, follows it at a width where the draft states one gap for both
// axes (the `gap` shorthand: both reads are the same value), so a setting that holds both (a drawer row's single gap) is not
// split into a pair for want of an axis that paints nothing. Same shape as `packedMain`'s.
export function packedGapDraft( { st, rec, target, prop, draft, drafts = {} } ) {
	if ( ! target || '' === target.slot || ! [ 'column-gap', 'row-gap' ].includes( prop ) ) {
		return { draft: { ...draft }, changed: [], kept: [] };
	}
	const out = packedMain( { st, rec, target, prop, draft } );
	// The other axis' read is the main axis at the widths where this one is the cross axis: its change carries over where this read states the same value.
	const other = packedMain( { st, rec, target, prop: 'row-gap' === prop ? 'column-gap' : 'row-gap', draft: drafts[ 'row-gap' === prop ? 'column-gap' : 'row-gap' ] ?? {} } );
	for ( const c of other.changed.filter( ( x ) => String( draft[ x.width ] ) === String( x.from ) ) ) {
		out.draft[ c.width ] = c.to;
		out.changed.push( c );
	}
	return out;
}
