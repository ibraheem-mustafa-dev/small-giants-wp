// A look a child block's own settings cannot hold that the block holding it can (Spec 48 FR-48-8: the finished site decides
// which block's setting carries a value the draft shows). Two rules, both for a `no-setting` row on a child block's root,
// each answered through Fill's own resolver on the host (lib/fill-regap.mjs::reresolve), so a value is formatted, snapped
// and type-checked as any other write:
//   childRoot   the host's look renders a block of the child's kind at one of its parts (the child block's root class
//               `wp-block-<namespace>-<name>` on that element, lib/fill-parent-item.mjs::childBlocks), so a host setting
//               painting that part paints the child's root: a mega panel's `asideWidth` sizes the `sgs/mega-aside` it holds,
//               its `groupPadding` pads the `sgs/mega-group`. Written once when every child of that kind the host holds asks
//               the same value at every width; a size only where the draft declares it as a plain length (a content-made
//               size is the dimension pass's, lib/fill-dimensions.mjs). An inherited property is never handed up: the host's
//               setting would cascade it to everything the host holds (a child tiles field's heading font would restyle the
//               whole form), so the row stays a no-setting row for the child's own part settings.
//   soleChild   the child is the host's only child and fills the host's content box at every width, and the host's own
//               element paints none of the look (its initial value): the host's root setting paints the same box, so it
//               holds the child's background and padding (a mega panel's `panelBgGradient` and `panelPadding` for the grid
//               that fills it). The padding moves only where nothing the child paints would then sit inside it: no
//               background of the child's own left behind and no border. An inherited property never moves (the host's
//               own value is not initial, and its other descendants would take it). A property that lays out the child's insides
//               (display, grid and flex properties, gaps, justify-*, align-*, order, place-*: INNER_LAYOUT) never moves: it
//               describes the child's own children, which the host does not hold, so the host's setting would change nothing
//               (a timeline's columns written on the container round it, which has the timeline as its one child). Those rows
//               stay `no-setting` rows for the child's own part settings and the width ladder (lib/fill-width-ladder.mjs).
//   gridCells   the host lays its children out as one flex row and has no grid setting (`sgs/multi-button`), the draft's element is a
//               grid whose every cell holds one child that fills it (no declared width: the grid stretches it), and the children
//               are as many as the tracks, in one row, at every width the host is drawn. The look is a row of children that share
//               the row: the host's direction is a row at every device (its own phone default is a column) and each child takes the
//               block's filling child sizing (`sgsChildSizing` fill: `flex: 1 1 0%`). A child's full width (`widthType` full) would
//               wrap the row onto one line each. The host's `display: grid` and `grid-template-columns` rows are answered by it.
// All run before the width ladder, so a value they answer never becomes a scoped rule.
import { childBlocks } from './fill-parent-item.mjs';
import { rowTarget, rowValues, rectAt, layoutAt, reresolve, commit, perNode, regroup, answer, WIDTHS } from './fill-regap.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { parseColour } from './normalise.mjs';
import { initialOf, isInherited } from './css-families.mjs';
import { PX_TOL, exactPaint } from './css-equivalence/tolerance.mjs';
import { attrRow } from './db.mjs';
import { LEFT_TO_LAYOUT } from './fill-stretched-width.mjs';
import { FILL_SIZE } from './fill-parent-item.mjs';

const SIZE = /^(min-|max-)?(width|height)$/;
const PADDING = /^padding-(top|right|bottom|left)$/;
// The properties that lay out an element's insides (its own children), and the child's placement among its siblings: they are
// the child's, never its host's (see soleChild).
export const INNER_LAYOUT = /^(?:display|grid(?:-.+)?|(?:row-|column-)?gap|flex(?:-.+)?|justify-.+|align-.+|order|place-.+)$/;
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const rootOf = ( rec ) => rec?.targets?.find( ( t ) => '' === ( t.slot ?? '' ) ) ?? null;
const styleAt = ( reads, target, w, prop ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ prop ];
const noSetting = ( row ) => /^no-setting\b/.test( row.reason ?? '' ) && ! row.state && '' === ( row.slot ?? '' );
// The row's per-width values at the widths the draft read the element (a surface read open is read only where it opens).
const readValues = ( row, reads, target ) => Object.fromEntries( Object.entries( rowValues( row, reads, target ) ).filter( ( [ w ] ) => reads.widths?.[ w ]?.[ target.id ] && ! reads.widths[ w ][ target.id ].missing ) );

// The draft's value of `prop` on each child of `kind` the host holds, per width: [ { width: value } ].
const asksOf = ( nodes, reads, host, kind, prop, widths ) => nodes.filter( ( n ) => n.parent === host.index && n.name === kind ).map( ( n ) => {
	const t = rootOf( n );
	return Object.fromEntries( widths.map( ( w ) => [ w, t ? styleAt( reads, t, w, prop ) : undefined ] ) );
} );

// One host write for a row: the resolver's result on the host at `slot`, committed. Returns { answered } or null.
function hostWrite( { row, rec, host, flat, slot, prop, draft, ctx, out, resolver, how, note } ) {
	const hostTarget = rootOf( host );
	if ( ! hostTarget ) {
		return null;
	}
	const node = flat[ host.index ];
	const res = reresolve( { rec: host, node, target: hostTarget, fallback: rootOf( rec ), slot, prop, draft, ctx, resolver } );
	if ( 'equal' === res.status ) {
		out.notes.push( `${ row.node } ${ rec.name } ${ prop }: ${ host.name } already paints it (${ how })` );
		return { answered: Object.keys( draft ).map( Number ) };
	}
	if ( 'written' !== res.status || ! res.writes?.length ) {
		return null;
	}
	commit( out, { rec: host, node, row: { ...row, node: out.refOf( node ), slot }, prop, res: { ...res, included: draft }, how, note } );
	return { answered: Object.keys( draft ).map( Number ) };
}

// childRoot for one row, or null.
export function childRoot( { row, nodes, flat, reads, calFor, ctx, out, resolver } ) {
	const hit = noSetting( row ) && ! isInherited( row.property ) ? rowTarget( { nodes, flat, refOf: out.refOf }, row ) : null;
	const host = hit ? nodes[ hit.rec.parent ] : null;
	if ( ! host ) {
		return null;
	}
	const { rec, target } = hit;
	const prop = row.property;
	const homes = childBlocks( calFor( host.name, host ), host.name ).filter( ( c ) => c.block === rec.name ).map( ( c ) => c.path );
	if ( 1 !== homes.length ) {
		return null;
	}
	const draft = readValues( row, reads, target );
	const widths = Object.keys( draft ).map( Number );
	if ( ! widths.length ) {
		return null;
	}
	if ( SIZE.test( prop ) && ! widths.every( ( w ) => null !== px( reads.declared?.[ w ]?.[ target.id ]?.[ prop ] ) ) ) {
		return null;
	}
	const asks = asksOf( nodes, reads, host, rec.name, prop, widths );
	if ( ! asks.every( ( a ) => widths.every( ( w ) => undefined !== a[ w ] && sameCanonical( prop, a[ w ], draft[ w ] ) ) ) ) {
		return null;
	}
	return hostWrite( { row, rec, host, flat, slot: homes[ 0 ], prop, draft, ctx, out, resolver, how: 'host-child-root', note: `${ host.name } paints every ${ rec.name } it holds at ${ homes[ 0 ] }, so its setting holds the child's ${ prop }` } );
}

// Whether the child fills the host's content box at every width: the same size as the host's box less its border and padding.
function fills( reads, hostTarget, target, widths ) {
	return widths.every( ( w ) => {
		const h = layoutAt( reads, hostTarget, w );
		const c = layoutAt( reads, target, w );
		if ( ! h || ! c ) {
			return false;
		}
		const side = ( kind, s ) => px( styleAt( reads, hostTarget, w, 'padding' === kind ? `padding-${ s }` : `border-${ s }-width` ) ) ?? 0;
		const across = h.w - [ 'left', 'right' ].reduce( ( n, s ) => n + side( 'padding', s ) + side( 'border', s ), 0 );
		const down = h.h - [ 'top', 'bottom' ].reduce( ( n, s ) => n + side( 'padding', s ) + side( 'border', s ), 0 );
		return Math.abs( c.w - across ) <= PX_TOL && Math.abs( c.h - down ) <= PX_TOL;
	} );
}

// Whether a computed value paints nothing: a zero length, a colour with no alpha, or the property's initial value.
export const paintsNothing = ( prop, v ) => {
	if ( undefined === v || null === v ) {
		return false;
	}
	const s = String( v ).trim();
	return 0 === px( s ) || 0 === parseColour( s )?.a || 'transparent' === s || ( undefined !== initialOf( prop ) && exactPaint( prop, s, initialOf( prop ) ) );
};

// Whether the host's own element paints `prop` at none of `widths`.
const hostPaintsNone = ( reads, hostTarget, prop, widths ) => widths.every( ( w ) => paintsNothing( prop, styleAt( reads, hostTarget, w, prop ) ) );

// soleChild for one node's rows: the rows it answers, each with its result. `rows` are the node's no-setting root rows.
export function soleChild( { rows, nodes, flat, reads, ctx, out, resolver } ) {
	const hit = rowTarget( { nodes, flat, refOf: out.refOf }, rows[ 0 ] );
	const host = hit ? nodes[ hit.rec.parent ] : null;
	const hostTarget = rootOf( host );
	if ( ! hostTarget || 1 !== nodes.filter( ( n ) => n.parent === host.index ).length ) {
		return [];
	}
	const { rec, target } = hit;
	const asked = rows.map( ( row ) => ( { row, prop: row.property, draft: readValues( row, reads, target ) } ) ).filter( ( a ) => Object.keys( a.draft ).length );
	const widths = [ ...new Set( asked.flatMap( ( a ) => Object.keys( a.draft ).map( Number ) ) ) ];
	if ( ! widths.length || ! fills( reads, hostTarget, target, widths ) ) {
		return [];
	}
	const movable = asked.filter( ( a ) => ! PADDING.test( a.prop ) && ! INNER_LAYOUT.test( a.prop ) && ! isInherited( a.prop ) && hostPaintsNone( reads, hostTarget, a.prop, Object.keys( a.draft ).map( Number ) ) );
	const moved = [];
	for ( const a of movable ) {
		const r = hostWrite( { row: a.row, rec, host, flat, slot: '', prop: a.prop, draft: a.draft, ctx, out, resolver, how: 'host-sole-child', note: `${ rec.name } is the only child of ${ host.name } and fills its box, so ${ host.name } holds its ${ a.prop }` } );
		r && moved.push( { row: a.row, result: r } );
	}
	// The padding moves only where the child then paints nothing inside it: no background left on the child and no border.
	const movedProps = new Set( moved.map( ( m ) => m.row.property ) );
	const bare = widths.every( ( w ) => [ 'background-color', 'background-image' ].every( ( p ) => movedProps.has( p ) || paintsNothing( p, styleAt( reads, target, w, p ) ?? initialOf( p ) ) )
		&& SIDES.every( ( s ) => 0 === ( px( styleAt( reads, target, w, `border-${ s }-width` ) ) ?? 0 ) ) );
	if ( bare ) {
		for ( const a of asked.filter( ( x ) => PADDING.test( x.prop ) && hostPaintsNone( reads, hostTarget, x.prop, Object.keys( x.draft ).map( Number ) ) ) ) {
			const r = hostWrite( { row: a.row, rec, host, flat, slot: '', prop: a.prop, draft: a.draft, ctx, out, resolver, how: 'host-sole-child', note: `${ rec.name } is the only child of ${ host.name }, fills its box and paints nothing inside its padding, so ${ host.name } holds the padding` } );
			r && moved.push( { row: a.row, result: r } );
		}
	}
	return moved;
}

const TIERS = { desktop: 1440, tablet: 768, mobile: 375 };
const ROW = 'row';
const GRID_ROWS = [ 'display', 'grid-template-columns' ];
const tiered = ( value ) => Object.fromEntries( Object.keys( TIERS ).map( ( t ) => [ t, value ] ) );
const empty = ( v ) => undefined === v || null === v || '' === v || ( 'object' === typeof v && ! Object.keys( v ).length );

// Whether the draft's host at width `w` is a grid of one track for each of its `kids` (the child targets), each child filling its
// own track in one row with no width declared: the cells hold one child each and the grid stretches it.
function cellsAt( reads, hostTarget, kids, w ) {
	const host = reads.widths?.[ w ]?.[ hostTarget.id ];
	const tracks = String( host?.styles?.[ 'grid-template-columns' ] ?? '' ).trim().split( /\s+/ ).map( parseFloat );
	if ( ! /grid$/.test( String( host?.styles?.display ?? '' ) ) || tracks.length !== kids.length || tracks.some( ( t ) => ! Number.isFinite( t ) ) ) {
		return false;
	}
	// Equal tracks only: a filling child shares its row equally, so `auto 1fr auto` or a 60/220 split would not be reproduced.
	if ( ! tracks.every( ( t ) => Math.abs( t - tracks[ 0 ] ) <= PX_TOL * 2 ) ) {
		return false;
	}
	const rects = kids.map( ( t ) => layoutAt( reads, t, w ) );
	if ( rects.some( ( r ) => ! r || ! ( r.w > 0 ) ) ) {
		return false;
	}
	const placed = kids.map( ( t, i ) => ( { r: rects[ i ], t } ) ).sort( ( a, b ) => a.r.x - b.r.x );
	return placed.every( ( p, i ) => Math.abs( p.r.w - tracks[ i ] ) <= PX_TOL * 2 && Math.abs( p.r.y - placed[ 0 ].r.y ) <= PX_TOL * 2 && LEFT_TO_LAYOUT.test( String( reads.declared?.[ w ]?.[ p.t.id ]?.width ?? '' ).trim() ) );
}

// gridCells for one host node's rows: the rows it answers, each with its result. `rows` are the node's no-setting root rows.
export function gridCells( { rows, nodes, flat, reads, db, out } ) {
	const answered = rows.filter( ( r ) => GRID_ROWS.includes( r.property ) );
	const hit = answered.length ? rowTarget( { nodes, flat, refOf: out.refOf }, answered[ 0 ] ) : null;
	if ( ! hit || ! db ) {
		return [];
	}
	const { rec: host, target: hostTarget } = hit;
	const kids = nodes.filter( ( n ) => n.parent === host.index );
	const kidTargets = kids.map( rootOf );
	const drawn = WIDTHS.filter( ( w ) => reads.widths?.[ w ]?.[ hostTarget.id ] && ! reads.widths[ w ][ hostTarget.id ].missing && rectAt( reads, hostTarget, w )?.w > 0 );
	if ( kids.length < 2 || kidTargets.some( ( t ) => ! t ) || ! drawn.length || ! drawn.every( ( w ) => cellsAt( reads, hostTarget, kidTargets, w ) ) ) {
		return [];
	}
	// The blocks must hold the look: the host a flex direction (one plain value on most blocks, a per-device object on a multi-button), each child the filling child sizing.
	const sizing = kids.map( ( k ) => attrRow( db, k.name, 'sgsChildSizing' ) );
	const dirRow = attrRow( db, host.name, 'flexDirection' );
	if ( ! dirRow || sizing.some( ( r ) => ! r || ! String( r.enum_values ?? '' ).includes( `"${ FILL_SIZE }"` ) ) ) {
		return [];
	}
	const node = flat[ host.index ];
	const heldDirection = node.attributes?.flexDirection;
	if ( ! empty( heldDirection ) && ( 'string' === typeof heldDirection ? ROW !== heldDirection : drawn.some( ( w ) => ROW !== heldDirection[ Object.keys( TIERS ).find( ( t ) => TIERS[ t ] === w ) ] ) ) || kids.some( ( k ) => ! empty( flat[ k.index ].attributes?.sgsChildSizing ) && JSON.stringify( flat[ k.index ].attributes.sgsChildSizing ) !== JSON.stringify( tiered( FILL_SIZE ) ) ) ) {
		return [];
	}
	const included = Object.fromEntries( drawn.map( ( w ) => [ w, ROW ] ) );
	const note = `the draft's ${ host.name } is a grid of ${ kids.length } cells, each holding one ${ kids[ 0 ].name } that fills it, where ${ host.name } lays its children out as a flex row: the row at every device, each child sharing it`;
	commit( out, { rec: host, node, row: { ...answered[ 0 ], property: 'flex-direction' }, prop: 'flex-direction', res: { writes: [ { attr: 'flexDirection', value: 'object' === dirRow.attr_type ? tiered( ROW ) : ROW } ], included }, how: 'grid-cells', note } );
	for ( const k of kids ) {
		commit( out, { rec: k, node: flat[ k.index ], row: { ...answered[ 0 ], node: out.refOf( flat[ k.index ] ), property: 'width', slot: '' }, prop: 'width', res: { writes: [ { attr: 'sgsChildSizing', value: tiered( FILL_SIZE ) } ], included: Object.fromEntries( drawn.map( ( w ) => [ w, '100%' ] ) ) }, how: 'grid-cells', note } );
	}
	return answered.map( ( row ) => ( { row, result: { answered: drawn } } ) );
}

// The pass: every no-setting row on a child block's root, childRoot first, then gridCells and soleChild over each node's remaining rows.
export function hostHoldsWrites( { nodes, flat, refOf, reads, db, unmapped, calFor = () => null, snapshot = null, resolver } ) {
	const out = { writes: [], unmapped: [], answered: [], notes: [], refOf };
	const ctx = { reads, db, calFor, snapshot };
	const left = [];
	for ( const row of perNode( unmapped ) ) {
		const r = childRoot( { row, nodes, flat, reads, calFor, ctx, out, resolver } );
		r ? out.answered.push( answer( row, r.answered ) ) : left.push( row );
	}
	const byNode = new Map();
	left.filter( noSetting ).forEach( ( row ) => byNode.set( row.node, [ ...( byNode.get( row.node ) || [] ), row ] ) );
	const done = new Set();
	for ( const rows of byNode.values() ) {
		for ( const m of [ ...gridCells( { rows, nodes, flat, reads, db, out } ), ...soleChild( { rows, nodes, flat, reads, ctx, out, resolver } ) ] ) {
			out.answered.push( answer( m.row, m.result.answered ) );
			done.add( m.row );
		}
	}
	out.unmapped = regroup( left.filter( ( row ) => ! done.has( row ) ) );
	delete out.refOf;
	return out;
}
