// The lines a draft draws on its repeated items' edges (Spec 48 FR-48-82, the line part): a list whose every row carries a
// border on its bottom (or top) edge draws its lines through the block's Separators setting (`supports.sgs.separators`), not through
// Custom CSS on the row. Nothing here names a block:
//   - the line setting is the attribute the framework DB's `block_supports` row names under `sgs.separators` with a row axis, that
//     the setting record places on an item part's `::before` or `::after` (border width, style and colour: `lineSetting`);
//   - an item is a slot of the node's reads whose last step is that part's class under `:nth-of-type(k)` (else the widest, outermost
//     element read inside it that fills the row's width); its line is the border
//     its own element draws on a side, else the one a nested element draws that fills the item's width at that edge (the
//     draft's row link carrying the border while the item is the list element around it);
//   - every item that draws a line draws the same (width within PX_TOL, style, colour), and the sides they draw fix the choice:
//     a line under every item is `after-each`, one above every item `before-each`; a line under every item but the last (or above
//     every item but the first) of a list stacked in one column is `between`. Anything else is a note, nothing written;
//   - Fill reads one row of each look, so the skeleton's inventory (`rowEdges`) lists every row's lines: where the rows read all draw a
//     line under them and the inventory shows the last row draws none, the choice is `between`, not `after-each` (and likewise above);
//     an item no draft element is paired to is stood for by the row link or accordion head read inside it (`itemSlots`);
//   - widths 375, 768 and 1440 are the mobile, tablet and desktop tiers; a tier equal to the one it falls back to is not written;
//   - a draft border adds its width to the row's height and a separator does not. Where the line takes that space (the row is not
//     held at a height the border sits inside) and the block has a setting for the space between its items (the record's `gap`
//     on an element other than the item), the gap is the draft's plus the line's width (`linePitch`), and a list whose rows touch
//     draws `after-each` as `end`, whose lines sit in that gap and under the last item, exactly where the draft's borders are;
//   - the gap holds one width fewer than a list with a line on every item has, so the block's own padding takes the line that falls
//     outside the last item (the first, where the lines stand above: `endRoom`);
//   - a block with no such setting takes the line's width into the item's padding on the line's side instead (`after-each` and
//     `before-each` only: every row has a line). Where the draft has no element around its rows, the block's root reads the first
//     row's element, so its border on that side is the row's line and is not written on the root as well (`lineHeld`).
// `itemLineDecisions` returns { writes, notes, decided, line } like the other content writers; `line` is what the node now draws
// (`LINES` keeps it per node) so Fill's residual pass settles the draft's border rows on the item as written (`lineHeld`).
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { recordRows } from './setting-record.mjs';
import { setAttr } from './tree.mjs';

export const LINES = new WeakMap();
const TIERS = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'bottom' ];
const NONE_STYLES = [ 'none', 'hidden' ];

const json = ( v ) => JSON.stringify( v );

// The block's line setting: { attr, edges (whether the block offers the outer-lines choice), part (the item part's class), gap (the
// setting that spaces the items, or null) }, or null.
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
	const all = recordRows( db, block ).rows.filter( ( r ) => ! r.state && 'value' === r.kind && ( ! r.unproved || r.accepted ) );
	const rows = all.filter( ( r ) => /::(before|after)$/.test( r.part ?? '' ) );
	for ( const [ attr, d ] of declared ) {
		const own = rows.find( ( r ) => r.setting === attr && [ 'border-width', 'border-style', 'border-color' ].every( ( p ) => r.props.includes( p ) ) );
		if ( own ) {
			const part = own.part.replace( /::(before|after)$/, '' );
			// The space between the items: the block's `gap` setting where the record places it on an element other than the item.
			const gap = all.some( ( r ) => 'gap' === r.setting && r.props.includes( 'gap' ) && r.part !== part ) ? 'gap' : null;
			// With no gap setting, the item's own padding setting on each side.
			const pad = ( side ) => ( gap ? null : all.find( ( r ) => r.part === part && r.props.some( ( p ) => 'padding' === p || `padding-${ side }` === p ) )?.setting ?? null );
			const pads = { top: pad( 'top' ), bottom: pad( 'bottom' ) };
			// The block's own padding, which holds the width of a line outside the first or last item.
			const room = gap && all.some( ( r ) => 'padding' === r.setting && r.part !== part ) ? 'padding' : null;
			return { attr, edges: true === d.edges, part, gap, ...( room ? { room } : {} ), ...( pads.top || pads.bottom ? { pad: pads } : {} ) };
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
// element is paired to (a list element around the draft's row links, which the draft does not have) is stood for by the widest,
// outermost element read inside it: the row link, or an accordion row's head, that carries the line.
export function itemSlots( reads, part ) {
	const esc = part.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
	const re = new RegExp( `(?:^|[\\s>])\\.${ esc }:nth-of-type\\((\\d+)\\)$` );
	const inner = new RegExp( `(?:^|[\\s>])\\.${ esc }:nth-of-type\\((\\d+)\\) > ` );
	const out = {};
	const stand = {};
	const depth = ( s ) => s.split( ' > ' ).length;
	for ( const slot of Object.keys( reads ) ) {
		const r = reads[ slot ];
		if ( ! r || r.missing ) {
			continue;
		}
		const k = re.exec( slot )?.[ 1 ];
		k && ( out[ Number( k ) ] = slot );
		const n = inner.exec( slot )?.[ 1 ];
		if ( n && r.rect ) {
			const held = stand[ Number( n ) ];
			const better = ! held || r.rect.w > reads[ held ].rect.w + PX_TOL || ( r.rect.w >= reads[ held ].rect.w - PX_TOL && depth( slot ) < depth( held ) );
			better && ( stand[ Number( n ) ] = slot );
		}
	}
	if ( Object.keys( out ).length ) {
		return out;
	}
	// A row whose only element read is a small one inside it (an expander circle) is not stood for: a stand-in fills the row's width.
	const wide = Math.max( ...Object.values( stand ).map( ( s ) => reads[ s ].rect.w ) );
	return Object.fromEntries( Object.entries( stand ).filter( ( [ , s ] ) => reads[ s ].rect.w >= wide - PX_TOL ) );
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
		let on = [ slot, own ];
		if ( ! line && own.rect ) {
			for ( const [ s, r ] of Object.entries( reads ) ) {
				if ( s.startsWith( `${ slot } > ` ) && onEdge( own, r, side ) && ( line = edgeOf( r, side ) ) ) {
					on = [ s, r ];
					break;
				}
			}
		}
		found[ side ] = line && { ...line, slot: on[ 0 ], on: on[ 1 ] };
	}
	return found;
}

// Whether a line adds its width to the row's height: it does unless the element it is on is held at a height (a `height` or
// `min-height` at least as tall as its box) the border sits inside. A slot that took the border from the element round it
// (`lifted`, lib/fill-slot-wrapper.mjs) is inside that element's box, so its border always adds.
function takesSpace( line, lifted ) {
	if ( lifted.has( line.slot ) ) {
		return true;
	}
	const tall = line.on?.rect?.h;
	return ! [ line.on?.styles?.[ 'min-height' ], line.on?.declared?.height ].some( ( v ) => /px$/.test( String( v ?? '' ) ) && parseFloat( v ) >= tall - PX_TOL );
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
export function itemLineDecisions( { db, block, attributes = {}, readsAt = {}, rows = null, lifted = new Set() } ) {
	const out = { writes: [], notes: [], unmapped: [] };
	const set = lineSetting( db, block );
	if ( ! set ) {
		return out;
	}
	const perWidth = {};
	// Per width: the width the lines add to each row (0 where they sit inside it), and the draft's own space between the rows.
	const space = {};
	const draftGap = {};
	// The draft's own item padding on the line's side.
	const draftPad = {};
	// The draft's own list padding on that side; none where the root reads a row for want of an element round them.
	const listPad = {};
	// The draft's column gap where the rows stand in more than one column, so adding to the row gap leaves it.
	const across = {};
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
		const read = Object.entries( slots ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( [ , slot ] ) => ( { x: reads[ slot ].rect?.x ?? 0, edges: itemEdges( reads, slot ) } ) );
		// A row's border taken from the element round it is read on one row only (the slot the block paints every row with), so where
		// the inventory shows the other rows draw it too, a row read without its own element says nothing about the line.
		const stoodFor = !! rows && SIDES.some( ( side ) => rows.slice( 0, -1 ).every( ( r ) => r[ side ] ) && read.some( ( i ) => lifted.has( i.edges[ side ]?.slot ) ) );
		const items = stoodFor ? read.filter( ( i ) => SIDES.some( ( side ) => i.edges[ side ] ) ) : read;
		if ( items.length ) {
			const p = patternAt( items, rows );
			perWidth[ tier ] = p;
			if ( p.line ) {
				const carried = items.map( ( i ) => i.edges[ p.side ] ).filter( Boolean );
				space[ w ] = carried.some( ( l ) => takesSpace( l, lifted ) ) ? p.line.w : 0;
				draftGap[ w ] = parseFloat( reads[ '' ]?.styles?.[ 'row-gap' ] ) || 0;
				draftPad[ w ] = parseFloat( reads[ Object.values( slots )[ 0 ] ]?.styles?.[ `padding-${ p.side }` ] ) || 0;
				const root = reads[ '' ]?.rect;
				const isRow = Object.values( slots ).some( ( s ) => root && reads[ s ].rect && [ 'y', 'height' ].every( ( k ) => Math.abs( reads[ s ].rect[ k ] - root[ k ] ) <= PX_TOL ) );
				listPad[ w ] = isRow ? 0 : parseFloat( reads[ '' ]?.styles?.[ `padding-${ p.side }` ] ) || 0;
				items.some( ( i ) => Math.abs( i.x - items[ 0 ].x ) > PX_TOL ) && ( across[ w ] = parseFloat( reads[ '' ]?.styles?.[ 'column-gap' ] ) || 0 );
			}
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
	const spaced = !! set.gap && Object.values( space ).some( ( v ) => v > 0 );
	// Rows that touch: `end`, with the gap the line's width, puts every line where the draft's border is.
	const edges = spaced && set.edges && 'after-each' === first.edges && Object.values( draftGap ).every( ( g ) => 0 === g ) ? 'end' : first.edges;
	const prior = attributes[ set.attr ] && 'object' === typeof attributes[ set.attr ] ? attributes[ set.attr ] : {};
	const value = { ...prior, row: { ...( prior.row ?? {} ), style: first.line.style, width, colour: first.line.hex }, ...( 'between' === edges ? {} : { edges } ) };
	'between' === edges && 'edges' in value && delete value.edges;
	json( value ) !== json( attributes[ set.attr ] ) && out.writes.push( { attr: set.attr, value, merge: 'replace' } );
	out.decided = { [ set.attr ]: value };
	const bare = ( { slot: _slot, on: _on, ...line } ) => line;
	out.line = { attr: set.attr, part: set.part, side: first.side, edges, line: bare( first.line ), slots: [ ...carriers[ first.side ] ], widths: Object.fromEntries( Object.entries( perWidth ).map( ( [ t, p ] ) => [ t, p.none ? null : bare( p.line ) ] ) ), ...( spaced ? { gap: set.gap, space, draftGap, across } : {} ),
		...( spaced && set.room && 'between' !== edges ? { room: set.room, listPad } : {} ),
		...( set.pad?.[ first.side ] && 'between' !== edges && Object.values( space ).some( ( v ) => v > 0 ) ? { pad: set.pad[ first.side ], space, draftPad } : {} ) };
	return out;
}

// The gap that keeps the rows as far apart as the draft's: per tier, the gap the node holds (a value Fill wrote, else the
// draft's own row gap) plus the line's width. `written`: whether a writer set the gap setting from the draft. Returns
// { attr, value, widths: { <width>: the added px } } or null.
export function linePitch( { line, attributes = {}, written = false } ) {
	if ( line?.pad ) {
		return paddingPitch( { line, attributes, written } );
	}
	if ( ! line?.gap ) {
		return null;
	}
	const prior = attributes[ line.gap ] && 'object' === typeof attributes[ line.gap ] ? attributes[ line.gap ] : {};
	const value = { ...prior };
	const widths = {};
	let held = null;
	for ( const [ w, tier ] of Object.entries( TIERS ).reverse() ) {
		const tokens = String( prior[ tier ] ?? '' ).trim().split( /\s+/ );
		held = written && /^[\d.]+(px)?$/.test( tokens[ 0 ] ) ? tokens : held;
		if ( ! ( line.space[ w ] > 0 ) ) {
			continue;
		}
		const base = held ? parseFloat( held[ 0 ] ) : line.draftGap[ w ];
		// One length sets both axes: rows in several columns keep their column gap as a second length (`row column`).
		const column = held?.[ 1 ] ?? ( undefined === line.across?.[ w ] ? null : ( held?.[ 0 ] ?? `${ line.across[ w ] }px` ) );
		value[ tier ] = [ `${ Math.round( ( base + line.space[ w ] ) * 100 ) / 100 }px`, ...( column ? [ column ] : [] ) ].join( ' ' );
		widths[ w ] = line.space[ w ];
	}
	return Object.keys( widths ).length ? { attr: line.gap, value, widths } : null;
}

/** A slot from its item step down (the part's class, numbered or not), or whole where it names no item of the part. */
function fromItem( slot, part ) {
	const steps = slot.split( ' > ' );
	const at = steps.findIndex( ( step ) => step === `.${ part }` || step.startsWith( `.${ part }:nth-of-type(` ) );
	return at < 0 ? slot : steps.slice( at ).join( ' > ' );
}

// The same for a list with no gap setting: the item's padding on the line's side plus the line's width, per tier.
function paddingPitch( { line, attributes, written } ) {
	const { pad, side } = line;
	const prior = attributes[ pad ] && 'object' === typeof attributes[ pad ] ? attributes[ pad ] : {};
	const value = { ...prior };
	const widths = {};
	let held = null;
	for ( const [ w, tier ] of Object.entries( TIERS ).reverse() ) {
		const own = String( prior[ tier ]?.[ side ] ?? '' );
		held = written && /^[\d.]+px$/.test( own ) ? parseFloat( own ) : held;
		if ( line.space[ w ] > 0 ) {
			value[ tier ] = { ...( prior[ tier ] ?? {} ), [ side ]: `${ Math.round( ( ( held ?? line.draftPad[ w ] ) + line.space[ w ] ) * 100 ) / 100 }px` };
			widths[ w ] = line.space[ w ];
		}
	}
	return Object.keys( widths ).length ? { attr: pad, value, widths, prop: `padding-${ side }`, slots: line.slots } : null;
}

// The list's own padding with the width of the line that falls outside its items added on that side: per tier, the padding the node
// holds there (a value Fill wrote, else the draft's list padding) plus the line's width. A tier with no line under one that has it
// states its own padding. Returns { attr, value, widths: { <width>: the added px }, prop } or null.
export function endRoom( { line, attributes = {}, written = false } ) {
	if ( ! line?.room ) {
		return null;
	}
	const { room, side } = line;
	const prior = attributes[ room ] && 'object' === typeof attributes[ room ] ? attributes[ room ] : {};
	const value = { ...prior };
	const widths = {};
	let held = null;
	for ( const [ w, tier ] of Object.entries( TIERS ).reverse() ) {
		const own = String( prior[ tier ]?.[ side ] ?? '' );
		held = written && /^[\d.]+px$/.test( own ) ? parseFloat( own ) : held;
		const add = line.space[ w ] > 0 ? line.space[ w ] : 0;
		if ( add || Object.keys( widths ).length ) {
			value[ tier ] = { ...( prior[ tier ] ?? {} ), [ side ]: `${ Math.round( ( ( held ?? line.listPad[ w ] ?? 0 ) + add ) * 100 ) / 100 }px` };
			add && ( widths[ w ] = add );
		}
	}
	return Object.keys( widths ).length ? { attr: room, value, widths, prop: `padding-${ side }` } : null;
}

// Writes `endRoom` for every list whose gap took its line's width (the 'line-pitch' writes), onto the node, into `writes`, and as
// `room`, the side held, on the node's `linePitches` entry.
export function endRoomWrites( { writes, linePitches, flat } ) {
	for ( const gap of writes.filter( ( w ) => 'line-pitch' === w.how ) ) {
		const node = flat[ gap.index ];
		const line = LINES.get( node );
		const own = writes.some( ( w ) => w.index === gap.index && w.attr === line?.room && '' === ( w.slot ?? '' ) && w.prop === `padding-${ line.side }` );
		const room = endRoom( { line, attributes: node.attributes || {}, written: own } );
		if ( room ) {
			const { before, after } = setAttr( node, { attr: room.attr, value: room.value, merge: 'replace' } );
			writes.push( { node: gap.node, index: gap.index, block: gap.block, slot: '', prop: room.prop, attr: room.attr, before, after, widths: Object.keys( room.widths ).map( Number ), how: 'line-pitch' } );
			linePitches[ gap.node ] && ( linePitches[ gap.node ].room = room.prop );
		}
	}
}

// Whether a resting border row (`border-bottom-width`, `-style` or `-color` on an item, or on what stands for it on that edge) is what
// the node's line setting draws: the row's side is the side the line was read on (either side for `between`, which is one line a side apart) and
// every stated value is the line's at that width. `stated`: { <width>: value }.
export function lineHeld( { node, slot, property, stated, draft = null } ) {
	const held = LINES.get( node );
	const m = /^border-(top|bottom)-(width|style|color)$/.exec( property ?? '' );
	if ( ! held || ! m ) {
		return null;
	}
	const [ , side, kind ] = m;
	if ( side !== held.side ) {
		return null;
	}
	// A row's slot and a read's slot name one element with or without the steps above the item (the list root), so both are
	// compared from the item's own step down.
	const own = fromItem( slot ?? '', held.part );
	// One draft element can be read under two part names (a row with loose text is the item and its text), and it draws one line.
	if ( ! held.slots.some( ( s ) => fromItem( s, held.part ) === own ) && ! ( draft && held.drafts?.includes( draft ) ) ) {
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
