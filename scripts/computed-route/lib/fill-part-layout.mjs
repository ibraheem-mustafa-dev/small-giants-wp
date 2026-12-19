// The arrangement of a block's own printed parts, where the draft places them differently from the block (Spec 48 FR-48-109). A block that prints
// its own inside (an order row, the order page) has one arrangement; a draft may put the same parts side by side, under one another or joined in
// one card. Each arrangement the block prints is stated in data/part-layouts.json: the element that holds it, where each part is on the live
// page, the block's own holders inside it, and the block's own arrangement per width. lib/part-layout.mjs reads the draft's from the boxes
// part-look located; where every width matches the block's own, nothing is written, so a draft drawn as the block draws keeps the block's CSS.
// Pure: the located parts in, { rules, notes } out, a rule being { sel, css: { width: { property: value } } } for lib/fill-part-css.mjs.
import { arrange, around, gridCss, leaves, lineCss, repeated, settle, signature, statedTree } from './part-layout.mjs';
import { WIDTHS } from './fill-regap.mjs';
import { parseColour, toHex } from './normalise.mjs';

const WIDE = [ ...WIDTHS ].sort( ( a, b ) => b - a );
const TOL = 2;
const num = ( v ) => parseFloat( v ) || 0;
const px = ( n ) => ( Math.round( n * 10 ) ? `${ Math.round( n * 10 ) / 10 }px` : '0' );
// Out of sight and still read out: the words the draft leaves out that name what a picture shows.
const QUIET = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', 'clip-path': 'inset(50%)', 'white-space': 'nowrap' };
const inside = ( outer, el ) => outer === el || ( !! outer.key && String( el.key ).startsWith( `${ outer.key }>` ) );
const at = ( reads, part, w ) => reads[ part ]?.[ w ] || [];
const drawnAnywhere = ( reads, part ) => WIDTHS.some( ( w ) => at( reads, part, w ).length );
// The value a width takes from a table stated from the widest down ({ 1440: x, 375: y }: 768 takes 1440's).
const stated = ( table, w ) => table[ WIDE.filter( ( x ) => x >= w && undefined !== table[ x ] ).at( -1 ) ];

// The box of each part of a layout at a width, inside the first element its root part locates that holds the most of them. A part the draft draws
// as several elements (an address's lines) is the box round them; `unions` names a part made of others (the order page's heading row).
export function boxesAt( { layout, reads, w } ) {
	const roots = layout.rootPart ? at( reads, layout.rootPart, w ) : [ null ];
	const find = ( root ) => {
		const of = ( part ) => at( reads, part, w ).filter( ( i ) => ! root || inside( root, i ) );
		const out = {};
		for ( const part of Object.keys( layout.parts ) ) {
			const list = ( layout.unions?.[ part ] || [ part ] ).flatMap( of );
			if ( list.length ) {
				out[ part ] = { name: part, box: around( list.map( ( i ) => i.box ) ), keys: list.map( ( i ) => i.key ), inst: list[ 0 ] };
			}
		}
		return out;
	};
	const all = roots.map( ( root ) => ( { root, parts: find( root ) } ) );
	return all.sort( ( a, b ) => Object.keys( b.parts ).length - Object.keys( a.parts ).length )[ 0 ] ?? { root: null, parts: {} };
}

// The parts the draft draws in one card that the block prints as several boxes (the items, the total and the button of an order): the card, with
// its members from the top down. null where they stand apart.
export function joinedIn( { layout, parts } ) {
	const [ card, ...rest ] = ( layout.joins || [] ).filter( ( p ) => parts[ p ] );
	if ( ! card ) {
		return null;
	}
	const hold = parts[ card ];
	const same = rest.filter( ( p ) => parts[ p ].inst.key === hold.inst.key || inside( hold.inst, parts[ p ].inst ) );
	return same.length ? { card, members: [ card, ...same ], inst: hold.inst } : null;
}

// What each joined box draws of the one card: the first its top line and corners, the last its bottom ones, the sides and the ground on all.
export function cardEdges( { card, count } ) {
	const s = card.styles || {};
	const colour = ( v ) => {
		const c = parseColour( String( v ?? '' ) );
		return c ? ( 0 === c.a ? 'transparent' : toHex( c ) ) : 'currentColor';
	};
	const side = ( n ) => `${ px( num( s[ `border-${ n }-width` ] ) ) } ${ s[ `border-${ n }-style` ] || 'solid' } ${ colour( s[ `border-${ n }-color` ] ) }`;
	const pad = ( n ) => px( num( s[ `padding-${ n }` ] ) );
	const round = ( n ) => px( num( s[ `border-${ n }-radius` ] ) );
	return Array.from( { length: count }, ( _, i ) => {
		const first = 0 === i;
		const last = i === count - 1;
		return {
			'border-top': first ? side( 'top' ) : '0', 'border-right': side( 'right' ), 'border-bottom': last ? side( 'bottom' ) : '0', 'border-left': side( 'left' ),
			'border-radius': `${ first ? `${ round( 'top-left' ) } ${ round( 'top-right' ) }` : '0 0' } ${ last ? `${ round( 'bottom-right' ) } ${ round( 'bottom-left' ) }` : '0 0' }`,
			'background-color': colour( s[ 'background-color' ] ),
			padding: `${ first ? pad( 'top' ) : px( num( s[ 'row-gap' ] ) ) } ${ pad( 'right' ) } ${ last ? pad( 'bottom' ) : '0' } ${ pad( 'left' ) }`,
		};
	} );
}

// The last boxes of a joined card may be ones the block prints only in some states (`sometimes`): where they are absent, the box before closes the card.
function closedWithout( { layout, joined } ) {
	const there = joined.members.filter( ( m ) => ! ( layout.sometimes || [] ).includes( m ) );
	const gone = joined.members.filter( ( m ) => ! there.includes( m ) );
	const last = there.at( -1 );
	if ( ! gone.length || joined.members.at( -1 ) === last || ! last ) {
		return [];
	}
	const edge = cardEdges( { card: joined.inst, count: there.length } ).at( -1 );
	return [ { sel: `${ layout.root }${ gone.map( ( m ) => `:not(:has(${ layout.parts[ m ] }))` ).join( '' ) } ${ layout.parts[ last ] }`, decl: { 'border-bottom': edge[ 'border-bottom' ], 'border-radius': edge[ 'border-radius' ], padding: edge.padding } } ];
}

// One arrangement at every width: { changed, css: Map( selector -> { width: declarations } ), why } (`why` where the draft's cannot be stated).
function oneLayout( { layout, reads } ) {
	const css = new Map();
	const put = ( sel, w, decl ) => css.set( sel, { ...( css.get( sel ) || {} ), [ w ]: { ...( css.get( sel )?.[ w ] || {} ), ...decl } } );
	let changed = false;
	let read = 0;
	for ( const w of WIDE ) {
		const { root, parts } = boxesAt( { layout, reads, w } );
		const joined = joinedIn( { layout, parts } );
		const names = Object.keys( parts ).filter( ( p ) => ! joined || ! joined.members.slice( 1 ).includes( p ) );
		if ( names.length < 2 ) {
			continue;
		}
		read++;
		const tree = arrange( names.map( ( p ) => ( { name: p, box: parts[ p ].box } ) ) );
		if ( ! tree ) {
			return { changed: false, css, why: `at ${ w }px the draft draws one part of ${ layout.id } over another, which no arrangement of rows and columns states` };
		}
		settle( tree, at( reads, layout.drawn, w ).filter( ( i ) => ! Object.values( parts ).some( ( p ) => p.keys.some( ( k ) => inside( { key: k }, i ) || inside( i, { key: k } ) ) ) ).map( ( i ) => i.box ) );
		const own = statedTree( stated( layout.own, w ), ( p ) => !! parts[ p ] );
		const resized = Object.entries( layout.sized || {} ).filter( ( [ p, size ] ) => parts[ p ] && Math.abs( parts[ p ].box.w - size ) > TOL );
		changed ||= !! joined || signature( tree ) !== signature( own ) || resized.length > 0;
		const frame = layout.contentPart ? at( reads, layout.contentPart, w )[ 0 ]?.box : contentBox( root );
		place( { layout, parts, tree, frame, joined, w, put } );
		resized.forEach( ( [ p ] ) => put( layout.parts[ p ], w, { width: px( parts[ p ].box.w ) } ) );
	}
	css.forEach( released );
	return { changed: changed && read > 0, css, why: null };
}

// What a width read with no such declaration returns to, where a wider one states it: a part in a line on one width and in the grid on another.
const FREE = { order: '0', 'align-self': 'auto', 'justify-self': 'auto', margin: '0', width: 'auto' };
function released( byWidth ) {
	WIDE.forEach( ( w, i ) => byWidth[ w ] && WIDE.slice( 0, i ).forEach( ( wider ) => Object.keys( byWidth[ wider ] || {} ).filter( ( p ) => p in FREE && ! ( p in byWidth[ w ] ) ).forEach( ( p ) => {
		byWidth[ w ][ p ] = FREE[ p ];
	} ) ) );
}

// The box inside an element's padding and border, or null where its styles were not read.
function contentBox( root ) {
	if ( ! root?.box ) {
		return null;
	}
	const s = root.styles || {};
	const of = ( side ) => num( s[ `padding-${ side }` ] ) + num( s[ `border-${ side }-width` ] );
	return { x: root.box.x + of( 'left' ), y: root.box.y + of( 'top' ), w: root.box.w - of( 'left' ) - of( 'right' ), h: root.box.h - of( 'top' ) - of( 'bottom' ) };
}

// Writes one width: a holder of the block whose parts the draft also keeps together stays a line of its own, every other holder steps aside
// (display: contents), and the parts are placed on one grid.
function place( { layout, parts, tree, frame, joined, w, put } ) {
	const kept = new Map();
	const sized = { ...tree };
	const fold = ( n ) => {
		if ( n.name ) {
			return n;
		}
		const names = leaves( n ).map( ( l ) => l.name );
		const holder = n !== tree && n.kids.every( ( k ) => k.name ) ? ( layout.holders || [] ).find( ( h ) => h.parts.filter( ( p ) => parts[ p ] ).sort().join() === [ ...names ].sort().join() ) : null;
		if ( holder ) {
			kept.set( holder.selector, { holder, node: n } );
			return { name: holder.selector, box: n.box, after: n.after };
		}
		return { ...n, kids: n.kids.map( fold ) };
	};
	Object.assign( sized, fold( tree ) );
	// Joined boxes take a row each in the place of their card.
	const spread = ( n ) => ( n.name && n.name === joined?.card ? { dir: 'col', box: n.box, after: n.after, kids: joined.members.map( ( m, i ) => ( { name: m, box: { ...n.box, y: n.box.y + i * n.box.h / joined.members.length, h: n.box.h / joined.members.length } } ) ) } : ( n.name ? n : { ...n, kids: n.kids.map( spread ) } ) );
	const whole = joined ? spread( sized ) : sized;
	const flat = ( n ) => ( n.name ? n : { ...n, kids: n.kids.map( flat ).flatMap( ( k ) => ( k.dir === n.dir ? k.kids : [ k ] ) ) } );
	const grid = gridCss( flat( whole ), frame );
	const selOf = ( name ) => layout.parts[ name ] ?? name;
	put( layout.root, w, grid.own );
	// What the draft draws no part for takes the rows after it, across.
	put( `:where(${ layout.root }) > *`, w, { 'grid-column': '1 / -1' } );
	( layout.holders || [] ).forEach( ( h ) => put( h.selector, w, { display: 'contents' } ) );
	kept.forEach( ( { holder, node }, sel ) => {
		const line = lineCss( node, holder.parts, 'stretch' === grid.kids[ sel ]?.[ 'justify-self' ] );
		put( sel, w, line.own );
		Object.entries( line.kids ).forEach( ( [ name, d ] ) => put( selOf( name ), w, d ) );
	} );
	Object.entries( grid.kids ).forEach( ( [ name, d ] ) => put( selOf( name ), w, d ) );
	joined && cardEdges( { card: joined.inst, count: joined.members.length } ).forEach( ( d, i ) => put( selOf( joined.members[ i ] ), w, { ...d, 'align-self': 'stretch' } ) );
	joined && closedWithout( { layout, joined } ).forEach( ( { sel, decl } ) => put( sel, w, decl ) );
}

// Equal boxes in rows: how many stand side by side and the space between.
function rowsOfEqual( { layout, reads } ) {
	const css = new Map();
	let changed = false;
	for ( const w of WIDE ) {
		const list = at( reads, layout.repeat, w ).map( ( i ) => i.box );
		const got = repeated( list );
		if ( ! got ) {
			continue;
		}
		const own = stated( layout.own, w );
		changed ||= ( 'all' === own.columns ? list.length : own.columns ) !== got.columns || Math.abs( own.gap - got.gap ) > TOL;
		css.set( layout.root, { ...( css.get( layout.root ) || {} ), [ w ]: { display: 'grid', 'grid-auto-flow': 'row', 'grid-template-columns': `repeat(${ got.columns }, minmax(0, 1fr))`, gap: got.rowGap === got.gap ? px( got.gap ) : `${ px( got.rowGap ) } ${ px( got.gap ) }` } } );
	}
	return { changed, css, why: null };
}

// The space the draft keeps between the last copy of one part and the first copy of another under it. A part that holds the other (a card whose own words
// stand over its button) keeps the gap of its column there. null where they stand side by side or one is not drawn.
function spaceBetween( { pair, reads, w } ) {
	const b = at( reads, pair[ 1 ], w )[ 0 ];
	const all = b?.box ? at( reads, pair[ 0 ], w ).filter( ( i ) => i.box ) : [];
	const holder = all.find( ( i ) => i.key !== b.key && inside( i, b ) );
	if ( holder ) {
		return { space: num( holder.styles?.[ 'row-gap' ] ), margins: 0 };
	}
	const a = all.filter( ( i ) => b.box.y - i.box.y - i.box.h >= -TOL ).sort( ( x, y ) => y.box.y + y.box.h - x.box.y - x.box.h )[ 0 ];
	return a ? { space: b.box.y - a.box.y - a.box.h, margins: num( a.styles?.[ 'margin-bottom' ] ) + num( b.styles?.[ 'margin-top' ] ) } : null;
}

// The space between two parts that stand one under the other (a form's rows), where the block keeps another: the gap of their holder (less the margins,
// which have settings of their own), or the margin of one of them (`as`), less the holder's gap (`base`: a number, or a pair of parts the draft spaces by it).
function stackOf( { layout, reads } ) {
	const css = new Map();
	const as = layout.as ?? 'gap';
	for ( const w of WIDE ) {
		const got = spaceBetween( { pair: layout.stack, reads, w } );
		const base = Array.isArray( layout.base ) ? spaceBetween( { pair: layout.base, reads, w } )?.space ?? null : layout.base ?? 0;
		const space = ! got || null === base ? null : Math.round( got.space - ( 'gap' === as ? got.margins : base ) );
		if ( null !== space && ( 'gap' !== as || space >= 0 ) && Math.abs( space - layout.own ) > TOL ) {
			css.set( layout.root, { ...( css.get( layout.root ) || {} ), [ w ]: { [ as ]: px( space ) } } );
		}
	}
	return { changed: css.size > 0, css, why: null };
}

// One of several cards side by side that the draft draws right across its room while it is in use, the others gone or still drawn (`beside`).
function wideOf( { layout, reads } ) {
	const css = new Map();
	const [ box, room ] = [ layout.wide, layout.contentPart ].map( ( p ) => at( reads, p, WIDE[ 0 ] )[ 0 ]?.box );
	if ( box && room && box.w >= room.w - TOL ) {
		css.set( layout.root, { [ WIDE[ 0 ] ]: { 'grid-template-columns': 'minmax(0, 1fr)' } } );
		drawnAnywhere( reads, layout.beside ) || css.set( layout.others, { [ WIDE[ 0 ] ]: { display: 'none' } } );
	}
	return { changed: css.size > 0, css, why: null };
}

// Words the block keeps for screen readers that the draft draws (a field's label above it): shown, and the copy of them inside the field taken
// off. `tag` is the element the draft draws them as; a draft that says them inside the field only is located as the field itself.
function shownOf( { layout, reads } ) {
	const drawn = WIDTHS.some( ( w ) => at( reads, layout.shows, w ).some( ( i ) => layout.tag === i.tag ) );
	return { changed: drawn, css: new Map( drawn ? Object.entries( layout.css ).map( ( [ sel, decl ] ) => [ sel, { [ WIDE[ 0 ] ]: decl } ] ) : [] ), why: null };
}
const KINDS = { repeat: rowsOfEqual, stack: stackOf, wide: wideOf, shows: shownOf };

// layouts: data/part-layouts.json `blocks[ block ]`.
export function partLayouts( { layouts = [], reads = {} } ) {
	const out = { rules: [], notes: [] };
	for ( const layout of layouts ) {
		const kind = Object.keys( KINDS ).find( ( k ) => layout[ k ] );
		const named = kind ? [].concat( layout[ kind ] ) : Object.keys( layout.parts || {} ).flatMap( ( p ) => layout.unions?.[ p ] || [ p ] );
		if ( ! named.some( ( p ) => drawnAnywhere( reads, p ) ) ) {
			continue;
		}
		const got = ( KINDS[ kind ] ?? oneLayout )( { layout, reads } );
		got.why && out.notes.push( got.why );
		if ( got.changed ) {
			got.css.forEach( ( css, sel ) => out.rules.push( { layout: layout.id, sel, css } ) );
			out.notes.push( `${ layout.id }: the draft places the parts differently from the block, so its arrangement is written` );
		}
		// What the block prints and the draft does not draw.
		for ( const [ kind, decl ] of [ [ 'hide', { display: 'none' } ], [ 'quiet', QUIET ] ] ) {
			Object.entries( layout[ kind ] || {} ).filter( ( [ part ] ) => ! drawnAnywhere( reads, part ) ).forEach( ( [ part, sel ] ) => {
				out.rules.push( { layout: layout.id, sel, css: { 1440: decl } } );
				out.notes.push( `${ layout.id }: the draft draws no ${ part }, so it is ${ 'hide' === kind ? 'hidden' : 'kept for screen readers only' }` );
			} );
		}
	}
	return out;
}
