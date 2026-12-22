// The lines a draft draws on its repeated items' edges (Spec 48 FR-48-82, the line part): a list whose every row carries a
// border on its bottom (or top) edge draws its lines through the block's Separators setting (`supports.sgs.separators`), not through
// Custom CSS on the row. Nothing here names a block:
//   - the line setting is the attribute the framework DB's `block_supports` row names under `sgs.separators` with a row axis, that
//     the setting record places on an item part's `::before` or `::after` (border width, style and colour: `lineSetting`);
//   - an item is a slot of the node's reads whose last step is that part's class under `:nth-of-type(k)`; its line is the border
//     its own element draws on a side, else the one a nested element draws that fills the item's width at that edge (the
//     draft's row link carrying the border while the item is the list element around it);
//   - every item that draws a line draws the same (width within PX_TOL, style, colour), and the sides they draw fix the choice:
//     a line under every item is `after-each`, one above every item `before-each`; a line under every item but the last (or above
//     every item but the first) of a list stacked in one column is `between`. Anything else is a note, nothing written;
//   - Fill reads one row of each look, so the skeleton's inventory (`rowEdges`) lists every row's lines: where the rows read all draw a
//     line under them and the inventory shows the last row draws none, the choice is `between`, not `after-each` (and likewise above);
//     an item no draft element is paired to is stood for by the one row link read directly inside it (`itemSlots`);
//   - widths 375, 768 and 1440 are the mobile, tablet and desktop tiers; a tier equal to the one it falls back to is not written.
// `itemLineDecisions` returns { writes, notes, decided, line } like the other content writers; `line` is what the node now draws
// (`LINES` keeps it per node) so Fill's residual pass settles the draft's border rows on the item as written (`lineHeld`).
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { recordRows } from './setting-record.mjs';

export const LINES = new WeakMap();
const TIERS = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'bottom' ];
const NONE_STYLES = [ 'none', 'hidden' ];

const json = ( v ) => JSON.stringify( v );

// The block's line setting: { attr, edges (whether the block offers the outer-lines choice), part (the item part's class) }, or null.
export function lineSetting( db, block ) {
	const sgs = ( () => {
		try {
			return JSON.parse( db.prepare( "SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = 'sgs'" ).get( block )?.support_value ?? 'null' );
		} catch {
			return null;
		}
	} )();
	const declared = Object.entries( sgs?.separators ?? {} ).filter( ( [ , d ] ) => d && Array.isArray( d.axes ) && d.axes.includes( 'row' ) );
	if ( ! declared.length ) {
		return null;
	}
	// A row the record could not prove but accepts from the blocks it was proved on (a list built by script) places the line too.
	const rows = recordRows( db, block ).rows.filter( ( r ) => ! r.state && 'value' === r.kind && ( ! r.unproved || r.accepted ) && /::(before|after)$/.test( r.part ?? '' ) );
	for ( const [ attr, d ] of declared ) {
		const own = rows.find( ( r ) => r.setting === attr && [ 'border-width', 'border-style', 'border-color' ].every( ( p ) => r.props.includes( p ) ) );
		if ( own ) {
			return { attr, edges: true === d.edges, part: own.part.replace( /::(before|after)$/, '' ) };
		}
	}
	return null;
}

const clear = ( v ) => ! v || /^(transparent|rgba\(0, 0, 0, 0\))$/.test( String( v ).trim() );

// The line an element draws on one side: { w (px), drawn (px), style, hex }, or null. A browser rounds a border width down to whole
// device pixels (a declared 1.5px computes to 1px), so `w` is the px length the draft's code declares where it states one, and
// `drawn` the computed width.
function edgeOf( read, side ) {
	const styles = read?.styles;
	const drawn = parseFloat( styles?.[ `border-${ side }-width` ] );
	const written = /^([\d.]+)px$/.exec( String( read?.declared?.[ `border-${ side }-width` ] ?? '' ).trim() )?.[ 1 ];
	const w = drawn > 0 && undefined !== written ? parseFloat( written ) : drawn;
	const style = String( styles?.[ `border-${ side }-style` ] ?? '' ).trim();
	const c = parseColour( styles?.[ `border-${ side }-color` ] );
	return w > 0 && style && ! NONE_STYLES.includes( style ) && c && ! clear( styles[ `border-${ side }-color` ] ) ? { w, drawn, style, hex: toHex( c ) } : null;
}

// The slots of the reads that are an item (the part's class under `:nth-of-type(k)`): { <copy number>: slot }. An item no draft
// element is paired to (a list element around the draft's row links, which the draft does not have) is stood for by the one element
// read directly inside it, the row link that carries the line.
export function itemSlots( reads, part ) {
	const esc = part.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
	const re = new RegExp( `(?:^|[\\s>])\\.${ esc }:nth-of-type\\((\\d+)\\)$` );
	const inner = new RegExp( `(?:^|[\\s>])\\.${ esc }:nth-of-type\\((\\d+)\\) > [^>]+$` );
	const out = {};
	const stand = {};
	for ( const slot of Object.keys( reads ) ) {
		const k = re.exec( slot )?.[ 1 ];
		k && reads[ slot ] && ! reads[ slot ].missing && ( out[ Number( k ) ] = slot );
		const n = inner.exec( slot )?.[ 1 ];
		n && reads[ slot ] && ! reads[ slot ].missing && reads[ slot ].rect && ( stand[ Number( n ) ] ??= slot );
	}
	return Object.keys( out ).length ? out : stand;
}

// Whether a nested element can stand for its item on one edge: it fills the item's width and sits on that edge (within PX_TOL). An arrow
// button inside a row does neither, so its own border is never the row's line.
function onEdge( item, r, side ) {
	if ( ! item?.rect || ! r?.rect || r.missing ) {
		return false;
	}
	const at = ( x ) => ( 'top' === side ? x.rect.y : x.rect.y + x.rect.h );
	return r.rect.w >= item.rect.w - PX_TOL && Math.abs( at( r ) - at( item ) ) <= PX_TOL;
}

// What an item draws on each side at one width: { top, bottom } (each a line or null). Its own element first; a nested element
// that fills the item's width and sits on that edge (within PX_TOL) stands for the item where the item draws none.
function itemEdges( reads, slot ) {
	const own = reads[ slot ];
	const found = {};
	for ( const side of SIDES ) {
		let line = edgeOf( own, side );
		if ( ! line && own.rect ) {
			for ( const [ s, r ] of Object.entries( reads ) ) {
				if ( s.startsWith( `${ slot } > ` ) && onEdge( own, r, side ) && ( line = edgeOf( r, side ) ) ) {
					break;
				}
			}
		}
		found[ side ] = line;
	}
	return found;
}

const same = ( a, b ) => Math.abs( a.w - b.w ) <= PX_TOL && a.style === b.style && a.hex === b.hex;

// The lines the draft's rows draw on their edges, read from the skeleton's inventory (every row of the list, not only the rows Fill
// reads): [ { top, bottom } ] in document order for the largest group of three or more sibling rows among the elements the node's
// slots name (a row's own border, else the one nested element that fills it), or null. Fill reads one row of each look, so the row
// that alone lacks a line (the last of a list that draws lines between its rows) is seen here.
export function rowEdges( { inventory, finders = [] } ) {
	const els = inventory?.elements ?? [];
	const byKey = new Map( els.map( ( e ) => [ e.key, e ] ) );
	const drawn = ( e, side ) => {
		const r = e.resolved?.[ 375 ];
		const style = String( r?.[ `border-${ side }-style` ] ?? '' ).trim();
		return parseFloat( r?.[ `border-${ side }-width` ] ) > 0 && style && ! NONE_STYLES.includes( style ) && ! clear( r?.[ `border-${ side }-color` ] );
	};
	let best = null;
	for ( const f of finders ) {
		for ( let e = byKey.get( f ); e && ! best; e = byKey.get( e.parentKey ) ) {
			const group = els.filter( ( x ) => x.parentKey === e.parentKey && x.tag === e.tag && ! /^(svg|path)$/.test( x.tag ) );
			group.length >= 3 && ( best = group );
		}
		if ( best ) {
			break;
		}
	}
	return best ? best.map( ( e ) => ( { top: drawn( e, 'top' ), bottom: drawn( e, 'bottom' ) } ) ) : null;
}

// The choice one width's items make: { edges, side, line } or { why }. rows: rowEdges()'s list, whose last (first) row's missing
// line makes a line under (above) every other row `between`.
function patternAt( items, rows = null ) {
	const lines = items.flatMap( ( i ) => SIDES.map( ( s ) => i.edges[ s ] ).filter( Boolean ) );
	if ( ! lines.length ) {
		return { none: true };
	}
	if ( ! lines.every( ( l ) => same( l, lines[ 0 ] ) ) ) {
		return { why: 'the items draw lines of different widths, styles or colours' };
	}
	const has = ( side ) => items.map( ( i ) => !! i.edges[ side ] );
	const [ top, bottom ] = [ has( 'top' ), has( 'bottom' ) ];
	const all = ( a ) => a.every( Boolean );
	const none = ( a ) => ! a.some( Boolean );
	const stacked = items.every( ( i ) => Math.abs( i.x - items[ 0 ].x ) <= PX_TOL );
	const lastBare = !! rows && rows.length > 1 && stacked && rows.slice( 0, -1 ).every( ( r ) => r.bottom ) && ! rows.at( -1 ).bottom && ! rows.some( ( r ) => r.top );
	const firstBare = !! rows && rows.length > 1 && stacked && rows.slice( 1 ).every( ( r ) => r.top ) && ! rows[ 0 ].top && ! rows.some( ( r ) => r.bottom );
	if ( all( bottom ) && none( top ) ) {
		return { edges: lastBare ? 'between' : 'after-each', side: 'bottom', line: lines[ 0 ] };
	}
	if ( all( top ) && none( bottom ) ) {
		return { edges: firstBare ? 'between' : 'before-each', side: 'top', line: lines[ 0 ] };
	}
	if ( items.length > 1 && stacked && none( top ) && all( bottom.slice( 0, -1 ) ) && ! bottom.at( -1 ) ) {
		return { edges: 'between', side: 'bottom', line: lines[ 0 ] };
	}
	if ( items.length > 1 && stacked && none( bottom ) && ! top[ 0 ] && all( top.slice( 1 ) ) ) {
		return { edges: 'between', side: 'top', line: lines[ 0 ] };
	}
	return { why: `the lines sit on ${ top.filter( Boolean ).length } tops and ${ bottom.filter( Boolean ).length } bottoms of ${ items.length } items, a pattern no outer-lines choice draws` };
}

// db; block; attributes: the node's settings; readsAt: { <width>: { <slot>: the read, with `declared` the longhands the draft's code
// states on it } } at 1440, 768 and 375; rows: rowEdges()'s list.
export function itemLineDecisions( { db, block, attributes = {}, readsAt = {}, rows = null } ) {
	const out = { writes: [], notes: [], unmapped: [] };
	const set = lineSetting( db, block );
	if ( ! set ) {
		return out;
	}
	const perWidth = {};
	// The slots that draw an item's edge: the items, and what stands for one on that edge at any width.
	const carriers = { top: new Set(), bottom: new Set() };
	for ( const [ w, tier ] of Object.entries( TIERS ) ) {
		const reads = readsAt[ w ] ?? {};
		const slots = itemSlots( reads, set.part );
		for ( const item of Object.values( slots ) ) {
			for ( const side of SIDES ) {
				carriers[ side ].add( item );
				Object.entries( reads ).forEach( ( [ s, r ] ) => s.startsWith( `${ item } > ` ) && onEdge( reads[ item ], r, side ) && carriers[ side ].add( s ) );
			}
		}
		const items = Object.entries( slots ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( [ , slot ] ) => ( { x: reads[ slot ].rect?.x ?? 0, edges: itemEdges( reads, slot ) } ) );
		if ( items.length ) {
			perWidth[ tier ] = patternAt( items, rows );
		}
	}
	const drawn = Object.entries( perWidth ).filter( ( [ , p ] ) => ! p.none );
	if ( ! drawn.length ) {
		return out;
	}
	const why = drawn.find( ( [ , p ] ) => p.why );
	if ( why ) {
		out.notes.push( `the draft's item lines at ${ why[ 0 ] } are not written to ${ set.attr }: ${ why[ 1 ].why }` );
		return out;
	}
	const [ [ , first ] ] = drawn;
	if ( drawn.some( ( [ , p ] ) => p.edges !== first.edges || p.side !== first.side || ! same( p.line, first.line ) ) ) {
		out.notes.push( `the draft draws its item lines differently by width (${ drawn.map( ( [ t, p ] ) => `${ t }: ${ p.edges }` ).join( ', ' ) }), so ${ set.attr } is not written` );
		return out;
	}
	if ( 'between' !== first.edges && ! set.edges ) {
		out.unmapped.push( { property: `border-${ first.side }`, value: `${ first.line.w }px ${ first.line.style } ${ first.line.hex }`, slot: '', reason: `the draft draws a line ${ 'after-each' === first.edges ? 'under' : 'above' } every item and ${ block } offers no outer-lines choice (supports.sgs.separators.${ set.attr }.edges in the framework DB), so ${ set.attr } is not written` } );
		return out;
	}
	// A tier writes its width only where it differs from the tier it falls back to; a tier that draws no line is 0.
	const width = {};
	let before = null;
	for ( const tier of [ 'desktop', 'tablet', 'mobile' ] ) {
		const p = perWidth[ tier ];
		const now = p ? ( p.none ? '0px' : `${ Math.round( p.line.w * 100 ) / 100 }px` ) : before;
		( null === before || now !== before ) && null !== now && ( width[ tier ] = now );
		before = now;
	}
	const prior = attributes[ set.attr ] && 'object' === typeof attributes[ set.attr ] ? attributes[ set.attr ] : {};
	const value = { ...prior, row: { ...( prior.row ?? {} ), style: first.line.style, width, colour: first.line.hex }, ...( 'between' === first.edges ? {} : { edges: first.edges } ) };
	'between' === first.edges && 'edges' in value && delete value.edges;
	json( value ) !== json( attributes[ set.attr ] ) && out.writes.push( { attr: set.attr, value, merge: 'replace' } );
	out.decided = { [ set.attr ]: value };
	out.line = { attr: set.attr, part: set.part, side: first.side, edges: first.edges, line: first.line, slots: [ ...carriers[ first.side ] ], widths: Object.fromEntries( Object.entries( perWidth ).map( ( [ t, p ] ) => [ t, p.none ? null : p.line ] ) ) };
	return out;
}

// Whether a resting border row (`border-bottom-width`, `-style` or `-color` on an item, or on what stands for it on that edge) is what
// the node's line setting draws: the row's side is the side the line was read on (either side for `between`, which is one line a side apart) and
// every stated value is the line's at that width. `stated`: { <width>: value }.
export function lineHeld( { node, slot, property, stated } ) {
	const held = LINES.get( node );
	const m = /^border-(top|bottom)-(width|style|color)$/.exec( property ?? '' );
	if ( ! held || ! m || ! slot ) {
		return null;
	}
	const [ , side, kind ] = m;
	if ( side !== held.side ) {
		return null;
	}
	if ( ! held.slots.includes( slot ) ) {
		return null;
	}
	const ok = Object.entries( stated ).every( ( [ w, v ] ) => {
		const line = held.widths[ TIERS[ w ] ];
		if ( ! line ) {
			return false;
		}
		if ( 'width' === kind ) {
			return [ line.w, line.drawn ].some( ( own ) => Math.abs( parseFloat( v ) - own ) <= PX_TOL );
		}
		if ( 'style' === kind ) {
			return String( v ).trim() === line.style;
		}
		const c = parseColour( String( v ) );
		return !! c && toHex( c ) === line.hex;
	} );
	return ok && Object.keys( stated ).length ? { attr: held.attr } : null;
}
