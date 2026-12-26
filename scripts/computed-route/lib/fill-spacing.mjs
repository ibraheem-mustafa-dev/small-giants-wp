import { PX_TOL } from './css-equivalence/tolerance.mjs';
// Spacing ownership (Spec 48 §3.4 step 3). Who owns the space between a parent's children is decided per tier, from the
// draft's code first: a flex or grid parent that declares a gap on an axis owns that axis at the declared value, and the
// render confirms it (every rendered gap at least the declared one when the axis is distributed by a `space-*`
// justify-content, otherwise every rendered gap within EQUAL_PX of it). Without a declared gap, or when the render does
// not confirm it, the rendered gaps decide (a gap is the distance between consecutive children's border boxes): when
// every gap along an axis is equal the parent owns it (its gap setting holds that value and the children carry no margin
// on that axis); otherwise the parent's gap is 0 and each child takes its own margin. A declared gap the render does not
// confirm is reported on the decision (`disagree`). A parent that cannot paint a gap on an axis in the draft (a plain block
// box, a grid with one track there) never owns that axis: the draft spaces those children with their own margins, which stay
// on them, and the decision names why (`unpainted`).

// Equal means within this many px (the spread of the gaps).
export const EQUAL_PX = PX_TOL;

const round2 = ( n ) => Math.round( n * 100 ) / 100;
const MARGINS = { 'row-gap': [ 'margin-top', 'margin-bottom' ], 'column-gap': [ 'margin-left', 'margin-right' ] };

// A box that rendered and takes part in flow: not hidden at this tier, not zero-sized, not absolute or fixed.
const flows = ( r ) => !! r && false !== r.inFlow && ( r.w > 0 || r.h > 0 );

// Children grouped into bands along the block direction (a line of a wrapped row, a row of a grid, one box of a stack):
// a box joins the current band while it overlaps it vertically.
function bands( rects ) {
	const sorted = [ ...rects ].sort( ( a, b ) => a.y - b.y || a.x - b.x );
	const out = [];
	for ( const r of sorted ) {
		const cur = out.at( -1 );
		if ( cur && r.y < cur.bottom - EQUAL_PX ) {
			cur.members.push( r );
			cur.bottom = Math.max( cur.bottom, r.y + r.h );
		} else {
			out.push( { members: [ r ], top: r.y, bottom: r.y + r.h } );
		}
	}
	return out;
}

const LAYOUTS = new Set( [ 'flex', 'inline-flex', 'grid', 'inline-grid' ] );
const DISTRIBUTED = /^space-(between|around|evenly)$/;
const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );

// The axis `justify-content` distributes: the main axis of a flex parent (inline for a row, block for a column), the
// inline axis of a grid.
function justifiedAxis( declared ) {
	const column = /^column/.test( String( declared[ 'flex-direction' ] || '' ) ) && /flex/.test( String( declared.display ) );
	return column ? 'row-gap' : 'column-gap';
}

// The gap a flex or grid parent declares on one axis, in px, or null when it declares none (`normal`, no layout, or a
// value that is not a plain length).
export function declaredGap( declared, prop ) {
	if ( ! declared || ! LAYOUTS.has( String( declared.display || '' ).trim() ) ) {
		return null;
	}
	const v = px( declared[ prop ] );
	return null !== v && v > 0 ? v : null;
}

// One axis's decision from its rendered gaps, or null when the axis has none.
function decideRendered( prop, gaps ) {
	const spread = Math.max( ...gaps ) - Math.min( ...gaps );
	const mean = gaps.reduce( ( a, b ) => a + b, 0 ) / gaps.length;
	// A negative gap (boxes overlapping through negative margins) can never be a parent's gap.
	const parent = spread <= EQUAL_PX + 1e-9 && mean >= 0;
	return { prop, owner: parent ? 'parent' : 'children', value: parent ? `${ round2( mean ) }px` : '0px', gaps, margins: MARGINS[ prop ], source: 'rendered' };
}

// One axis's decision: the children's margins where the parent's gap cannot paint, the declared gap when the render confirms
// it, else the rendered gaps; null when the axis has none.
function decide( prop, gaps, declared, gapPaints, own = null ) {
	if ( ! gaps.length ) {
		return null;
	}
	const unpainted = gapPaints( prop );
	if ( unpainted ) {
		return { prop, owner: 'children', value: '0px', gaps, margins: MARGINS[ prop ], source: 'rendered', unpainted };
	}
	const want = declaredGap( declared, prop );
	const distributed = !! declared && LAYOUTS.has( String( declared.display || '' ).trim() ) && justifiedAxis( declared ) === prop && DISTRIBUTED.test( String( declared[ 'justify-content' ] || '' ).trim() );
	if ( null === want ) {
		// A parent that spreads its children with a `space-*` justify-content and declares no gap on that axis owns no gap: the
		// free space between the children is the justify value's, never a gap setting's, so the gap stays 0 and the spread stays.
		return distributed ? { prop, owner: 'parent', value: '0px', gaps, margins: [], source: 'declared', distributed: String( declared[ 'justify-content' ] ).trim() } : decideRendered( prop, gaps );
	}
	const confirmed = distributed ? gaps.every( ( g ) => g >= want - EQUAL_PX ) : gaps.every( ( g ) => Math.abs( g - want ) <= EQUAL_PX + 1e-9 );
	if ( confirmed ) {
		return { prop, owner: 'parent', value: `${ round2( want ) }px`, gaps, margins: MARGINS[ prop ], source: 'declared', ...( distributed ? { distributed: String( declared[ 'justify-content' ] ).trim() } : {} ) };
	}
	// A child's own margin on the axis sits inside the rendered gap beside the parent's gap (the two add in a flex or grid parent):
	// where the rendered gaps are unequal, the parent still owns the declared gap if taking each child's own margin off leaves it
	// at every gap. The children keep those margins, so none moves into the parent's gap.
	if ( ! distributed && own && 'children' === decideRendered( prop, gaps ).owner && own.some( ( m ) => m > EQUAL_PX ) && gaps.every( ( g, i ) => Math.abs( g - own[ i ] - want ) <= EQUAL_PX + 1e-9 ) ) {
		return { prop, owner: 'parent', value: `${ round2( want ) }px`, gaps, margins: [], source: 'declared', ownMargins: own };
	}
	return { ...decideRendered( prop, gaps ), disagree: { declared: `${ round2( want ) }px`, ...( distributed ? { distributed: String( declared[ 'justify-content' ] ).trim() } : {} ) } };
}

// rects: the parent's children's border boxes at one tier, in tree order: { x, y, w, h, inFlow? } for a rendered child,
// null for one not rendered at this tier. unmeasured: how many children have no draft element to measure (the list is
// partial, so nothing is decided; a rect's `margin` ({ top, right, bottom, left } in px) is that child's own margin). declared: the longhands the draft's code declares on the parent at this tier
// (`display`, `column-gap`, `row-gap`, `justify-content`, `flex-direction`), or null. gapPaints( prop ): why a gap on that axis
// paints nothing on the parent as the draft lays it out, or null where it may paint. Returns { owner, count, decisions }: owner is 'none' (fewer than two children render, no gap exists), 'unknown', 'parent', 'children' or
// 'mixed' (one axis each, in a wrapped or grid layout); decisions holds one entry per axis that has gaps: { prop:
// 'row-gap' (between lines) | 'column-gap' (within a line), owner, value (the parent's gap setting: the gap, or 0px when
// the children own it), gaps (px, each), margins (the sides a child would take), source ('declared' | 'rendered'),
// distributed? (the `space-*` justify-content that spreads the axis), disagree? ({ declared, distributed? }: the
// declared gap the render did not confirm), unpainted? (why the parent's gap cannot paint) }.
export function spacingOwnership( rects, { unmeasured = 0, declared = null, gapPaints = () => null } = {} ) {
	const shown = rects.filter( flows );
	if ( unmeasured > 0 ) {
		return { owner: 'unknown', count: shown.length, decisions: [] };
	}
	if ( shown.length < 2 ) {
		return { owner: 'none', count: shown.length, decisions: [] };
	}
	const rows = bands( shown );
	// The child's own margins on each side the gap runs between (a rect's `margin`, in px): the margin pair at every inline gap, and at
	// every block gap between two bands of one box each; null where a gap lies between boxes sharing a band, which no pair describes.
	const side = ( r, k ) => ( Number.isFinite( r?.margin?.[ k ] ) ? r.margin[ k ] : null );
	const sum = ( a, b ) => ( null === a || null === b ? null : a + b );
	const pairs = rows.flatMap( ( b ) => {
		const xs = [ ...b.members ].sort( ( p, q ) => p.x - q.x );
		return xs.slice( 1 ).map( ( r, i ) => ( { gap: round2( r.x - ( xs[ i ].x + xs[ i ].w ) ), own: sum( side( xs[ i ], 'right' ), side( r, 'left' ) ) } ) );
	} );
	const stacked = rows.slice( 1 ).map( ( b, i ) => ( { gap: round2( b.top - rows[ i ].bottom ), own: 1 === b.members.length && 1 === rows[ i ].members.length ? sum( side( rows[ i ].members[ 0 ], 'bottom' ), side( b.members[ 0 ], 'top' ) ) : null } ) );
	const ownOf = ( list ) => ( list.length && list.every( ( x ) => null !== x.own ) ? list.map( ( x ) => x.own ) : null );
	const inline = pairs.map( ( x ) => x.gap );
	const block = stacked.map( ( x ) => x.gap );
	const decisions = [ decide( 'column-gap', inline, declared, gapPaints, ownOf( pairs ) ), decide( 'row-gap', block, declared, gapPaints, ownOf( stacked ) ) ].filter( Boolean );
	if ( ! decisions.length ) {
		return { owner: 'none', count: shown.length, decisions };
	}
	const owners = new Set( decisions.map( ( d ) => d.owner ) );
	return { owner: 1 === owners.size ? [ ...owners ][ 0 ] : 'mixed', count: shown.length, decisions };
}

// The decision for one gap property (row-gap or column-gap) of an ownership result, or null.
export const decisionFor = ( ownership, prop ) => ownership?.decisions.find( ( d ) => d.prop === prop ) || null;

// The block-axis space between a stack of children that no child's own margin accounts for: the margin of a draft wrapper the
// skeleton dissolved (a heading group's `margin-bottom: 28px`, collapsing through to the gap under its last child) is the
// rendered gap and nobody's margin, so a child that keeps only its own read margin leaves the clone's gap short. rects: the
// children's border boxes at one tier in tree order (null for one not rendered); own: each child's own `{ top, bottom }`
// margins in px (null where unread); collapses: whether the parent lays its children out as a block, so the two margins
// between neighbours collapse to the larger, else they add (a grid with one track). Returns [ { at, bottom } ]: the index
// into `rects` of each child whose bottom margin must be `bottom` px for the clone to show the rendered gap. Only a stack
// (every child alone in its band) is read; side by side children share a band, whose gaps are the inline axis's. before: each
// child's `drawnBefore` (lib/fill-read-collect.mjs::collectMany). A space the draft draws something in (the parts a block draws
// itself) is no child's margin, so nothing is carried over it.
export function carriedGaps( rects, own, collapses, before = [] ) {
	const idx = rects.map( ( r, i ) => ( flows( r ) ? i : -1 ) ).filter( ( i ) => i >= 0 );
	const rows = bands( idx.map( ( i ) => rects[ i ] ) );
	if ( idx.length < 2 || rows.length !== idx.length || idx.some( ( i, k ) => k > 0 && rects[ i ].y < rects[ idx[ k - 1 ] ].y ) ) {
		return [];
	}
	const out = [];
	for ( let k = 0; k < idx.length - 1; k++ ) {
		const [ upper, lower ] = [ idx[ k ], idx[ k + 1 ] ];
		const mb = own[ upper ]?.bottom;
		const mt = own[ lower ]?.top;
		if ( null == mb || null == mt || mb < 0 || mt < 0 ) {
			continue;
		}
		const drawn = before[ lower ];
		if ( drawn && drawn.y >= rects[ upper ].y + rects[ upper ].h - 1 && drawn.y + drawn.h <= rects[ lower ].y + 1 ) {
			continue;
		}
		const gap = round2( rects[ lower ].y - ( rects[ upper ].y + rects[ upper ].h ) );
		const shown = collapses ? Math.max( mb, mt ) : mb + mt;
		if ( gap > shown + EQUAL_PX ) {
			out.push( { at: upper, bottom: round2( collapses ? gap : gap - mt ) } );
		}
	}
	return out;
}
