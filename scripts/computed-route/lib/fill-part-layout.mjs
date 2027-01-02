// The arrangement of a block's own printed parts, where the draft places them differently from the block (Spec 48 FR-48-109). A block that prints
// its own inside (an order row, the order page) has one arrangement; a draft may put the same parts side by side, under one another or joined in
// one card. Each arrangement the block prints is stated in data/part-layouts.json: the element that holds it, where each part is on the live
// page, the block's own holders inside it, and the block's own arrangement per width. lib/part-layout.mjs reads the draft's from the boxes
// part-look located; where every width matches the block's own, nothing is written, so a draft drawn as the block draws keeps the block's CSS.
// Pure: the located parts in, { rules, notes } out, a rule being { sel, css: { width: { property: value } } } for lib/fill-part-css.mjs.
import { arrange, around, gridCss, leaves, lineCss, repeated, settle, signature, statedTree, wrapCss } from './part-layout.mjs';
import { WIDTHS } from './fill-regap.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { SIDE_KEYS, SIDE_OF, heldAtWidth, partOfPath } from './setting-holds.mjs';

const WIDE = [ ...WIDTHS ].sort( ( a, b ) => b - a );
const TOL = 2;
const num = ( v ) => parseFloat( v ) || 0;
const px = ( n ) => ( Math.round( n * 10 ) ? `${ Math.round( n * 10 ) / 10 }px` : '0' );
// Out of sight and still read out: the words the draft leaves out that name what a picture shows.
const QUIET = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', 'clip-path': 'inset(50%)', 'white-space': 'nowrap' };
const inside = ( outer, el ) => outer === el || ( !! outer.key && String( el.key ).startsWith( `${ outer.key }>` ) );
// A tilted part stands in its layout as the box it holds there (`flat`), not as the bounds its turned corners reach.
const at = ( reads, part, w ) => ( reads[ part ]?.[ w ] || [] ).map( ( i ) => ( i.flat ? { ...i, box: i.flat } : i ) );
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

// The draft's two columns as the block's own (`columns`: the setting that prints them, the element that holds both, and each one's `selector` and parts):
// { before, main, side, after, dir }, the tree's kids round them and each column's parts from the top down, where one holds only parts of the main column and
// the other only parts of the side one, side by side ('row') or, on a narrow screen, one after the other ('col'). null for any other arrangement.
export function columnsOf( { columns, tree } ) {
	if ( ! columns || ! tree?.kids ) {
		return null;
	}
	const kids = 'col' === tree.dir ? tree.kids : [ tree ];
	const only = ( n, side ) => leaves( n ).every( ( l ) => columns[ side ].parts.includes( l.name ) );
	const list = ( n ) => ( n.name ? [ n ] : ( 'col' === n.dir && n.kids.every( ( k ) => k.name ) ? n.kids : null ) );
	const at = kids.findIndex( ( k ) => 'row' === k.dir && 2 === k.kids.length && only( k.kids[ 0 ], 'main' ) && only( k.kids[ 1 ], 'side' ) );
	if ( at >= 0 ) {
		const [ main, side ] = kids[ at ].kids.map( list );
		return main && side ? { dir: 'row', before: kids.slice( 0, at ), main, side, after: kids.slice( at + 1 ) } : null;
	}
	const [ from, turn ] = [ 'main', 'side' ].map( ( side ) => kids.findIndex( ( k ) => only( k, side ) ) );
	const past = turn < 0 ? -1 : kids.findIndex( ( k, i ) => i > turn && ! only( k, 'side' ) );
	const end = past < 0 ? kids.length : past;
	const runs = from >= 0 && turn > from && kids.slice( from, end ).every( ( k ) => k.name ) && kids.slice( from, turn ).every( ( k ) => only( k, 'main' ) ) && ! kids.slice( end ).some( ( k ) => only( k, 'main' ) || only( k, 'side' ) );
	return runs ? { dir: 'col', before: kids.slice( 0, from ), main: kids.slice( from, turn ), side: kids.slice( turn, end ), after: kids.slice( end ) } : null;
}

// Writes the two columns at one width and returns the tree with the element that holds both in their place: each column is a line of its own parts,
// so a tall box in one never moves the other's.
function placeColumns( { layout, found, joined, w, put } ) {
	const { columns } = layout;
	const line = ( name, kids ) => {
		const node = { dir: 'col', box: around( kids.map( ( k ) => k.box ) ), kids: kids.flatMap( ( k ) => ( k.name === joined?.card ? sliced( k, joined ) : [ k ] ) ) };
		const css = lineCss( node, columns[ name ].parts );
		put( columns[ name ].selector, w, css.own );
		Object.entries( css.kids ).forEach( ( [ part, d ] ) => put( layout.parts[ part ], w, d ) );
		return { name: columns[ name ].selector, box: node.box, after: kids[ 0 ].after };
	};
	const kids = [ line( 'main', found.main ), line( 'side', found.side ) ];
	const both = { dir: found.dir, kids, box: around( kids.map( ( k ) => k.box ) ) };
	const grid = gridCss( both, both.box );
	put( columns.holder, w, grid.own );
	Object.entries( grid.kids ).forEach( ( [ sel, d ] ) => put( sel, w, d ) );
	return { dir: 'col', kids: [ ...found.before, { name: columns.holder, box: both.box, after: found.main[ 0 ].after }, ...found.after ], box: around( [ ...found.before, both, ...found.after ].map( ( k ) => k.box ) ) };
}

// A joined card's boxes, one under the other in its place.
const sliced = ( n, joined ) => joined.members.map( ( m, i ) => ( { name: m, box: { ...n.box, y: n.box.y + i * n.box.h / joined.members.length, h: n.box.h / joined.members.length }, ...( i ? {} : { after: n.after } ) } ) );

// The margin sides of a layout's parts that a setting this run writes holds: { part: { side: { width: px } } }. The setting is
// their one owner: the arrangement counts such a margin as part of the part's box and states nothing on that side.
export function heldMargins( { db, block, layouts = [], writes = [] } ) {
	const out = {};
	const rows = db.prepare( "SELECT DISTINCT p.setting, a.css_property FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND p.part = ? AND p.state = ''" );
	for ( const [ part, selector ] of layouts.flatMap( ( l ) => Object.entries( l.parts || {} ) ) ) {
		const cls = partOfPath( selector );
		for ( const { setting, css_property: property } of cls && 'ROOT' !== cls ? rows.all( block, cls ) : [] ) {
			const write = /^margin(-(top|right|bottom|left))?$/.test( property ?? '' ) && writes.find( ( w ) => w.attr === setting );
			for ( const side of write ? SIDE_KEYS.filter( ( s ) => 'margin' === property || s === SIDE_OF.exec( property )?.[ 1 ] ) : [] ) {
				for ( const w of WIDTHS ) {
					const v = String( heldAtWidth( write.value, w, side ) ?? '' );
					if ( /^-?[\d.]+(px)?$/.test( v ) ) {
						( ( out[ part ] ??= {} )[ side ] ??= {} )[ w ] = parseFloat( v );
					}
				}
			}
		}
	}
	return out;
}

// The parts' boxes with their held margins, so the space those margins make is not stated again as a gap or another part's margin.
const withMargins = ( parts, held, w ) => Object.fromEntries( Object.entries( parts ).map( ( [ name, part ] ) => {
	const at = ( side ) => held[ name ]?.[ side ]?.[ w ] ?? 0;
	return [ name, held[ name ] ? { ...part, box: { x: part.box.x - at( 'left' ), y: part.box.y - at( 'top' ), w: part.box.w + at( 'left' ) + at( 'right' ), h: part.box.h + at( 'top' ) + at( 'bottom' ) } } : part ];
} ) );

// A `margin` the arrangement states on a part with held sides, restated side by side without them.
function leaveHeld( { layout, css, held } ) {
	for ( const [ name, sides ] of Object.entries( held ) ) {
		for ( const [ w, decl ] of Object.entries( css.get( layout.parts?.[ name ] ) ?? {} ) ) {
			if ( undefined !== decl.margin ) {
				const [ top, right = top, bottom = top, left = right ] = String( decl.margin ).split( ' ' );
				const stated = { top, right, bottom, left };
				delete decl.margin;
				SIDE_KEYS.filter( ( s ) => undefined === sides[ s ]?.[ w ] ).forEach( ( s ) => ( decl[ `margin-${ s }` ] = stated[ s ] ) );
			}
		}
	}
}

// One arrangement at every width: { changed, css: Map( selector -> { width: declarations } ), why, split } (`why` where the draft's cannot be stated, `split`
// where it takes the block's own two columns). `known` the names of the block's settings.
function oneLayout( { layout, reads, known = [], held: margins = {} } ) {
	const css = new Map();
	const put = ( sel, w, decl ) => css.set( sel, { ...( css.get( sel ) || {} ), [ w ]: { ...( css.get( sel )?.[ w ] || {} ), ...decl } } );
	let changed = false;
	let read = 0;
	let split = false;
	for ( const w of WIDE ) {
		const { root, parts: drawnParts } = boxesAt( { layout, reads, w } );
		const parts = withMargins( drawnParts, margins, w );
		const joined = joinedIn( { layout, parts } );
		const names = Object.keys( parts ).filter( ( p ) => ! joined || ! joined.members.slice( 1 ).includes( p ) );
		if ( names.length < 2 ) {
			continue;
		}
		read++;
		const tree = arrange( names.map( ( p ) => ( { name: p, box: parts[ p ].box, keys: parts[ p ].keys } ) ) );
		if ( ! tree ) {
			return { changed: false, css, why: `at ${ w }px the draft draws one part of ${ layout.id } over another, which no arrangement of rows and columns states` };
		}
		settle( tree, at( reads, layout.drawn, w ).filter( ( i ) => ! Object.values( parts ).some( ( p ) => p.keys.some( ( k ) => inside( { key: k }, i ) || inside( i, { key: k } ) ) ) ).map( ( i ) => i.box ) );
		const own = statedTree( stated( layout.own, w ), ( p ) => !! parts[ p ] );
		const resized = Object.entries( layout.sized || {} ).filter( ( [ p, size ] ) => parts[ p ] && Math.abs( drawnParts[ p ].box.w - size ) > TOL );
		const found = columnsOf( { columns: layout.columns, tree } );
		// The widest screen decides: a block in two columns is one column on a narrow one, never the other way round.
		split ||= 'row' === found?.dir && known.includes( layout.columns.setting );
		changed ||= split || !! joined || signature( tree ) !== signature( own ) || resized.length > 0;
		const frame = layout.contentPart ? at( reads, layout.contentPart, w )[ 0 ]?.box : contentBox( root );
		const held = split && found ? placeColumns( { layout, found, joined, w, put } ) : tree;
		const row = layout.row ? at( reads, layout.row, w )[ 0 ] : null;
		if ( row && ! split && ! joined && /flex/.test( row.styles?.display ?? '' ) && /^row/.test( row.styles[ 'flex-direction' ] ?? '' ) && 'wrap' === row.styles[ 'flex-wrap' ] ) {
			placeInRow( { layout, parts, names, row, w, put } );
		} else {
			place( { layout: split ? { ...layout, holders: held === tree ? [ layout.columns.holder, layout.columns.main.selector, layout.columns.side.selector ].map( ( selector ) => ( { selector, parts: [] } ) ) : [] } : layout, parts, tree: held, frame, joined, w, put } );
		}
		resized.forEach( ( [ p ] ) => put( layout.parts[ p ], w, { width: px( drawnParts[ p ].box.w ) } ) );
	}
	css.forEach( released );
	leaveHeld( { layout, css, held: margins } );
	return { changed: changed && read > 0, css, why: null, split };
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

// Writes one width as the draft's own wrapping row (lib/part-layout.mjs::wrapCss): the block's holders step aside.
function placeInRow( { layout, parts, names, row, w, put } ) {
	const inRow = new Set( names.filter( ( p ) => parts[ p ].keys.every( ( k ) => inside( row, { key: k } ) ) ) );
	const flex = wrapCss( { items: names.map( ( p ) => ( { name: p, box: parts[ p ].box } ) ), row, inRow } );
	put( layout.root, w, flex.own );
	( layout.holders || [] ).forEach( ( h ) => put( h.selector, w, { display: 'contents' } ) );
	Object.entries( flex.kids ).forEach( ( [ name, d ] ) => put( layout.parts[ name ] ?? name, w, d ) );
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
	const spread = ( n ) => ( n.name && n.name === joined?.card ? { dir: 'col', box: n.box, after: n.after, kids: sliced( n, joined ) } : ( n.name ? n : { ...n, kids: n.kids.map( spread ) } ) );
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

// Equal boxes in rows: how many stand side by side and the space between. Where every copy stands side by side, no number of columns is stated, only
// that they stand side by side in equal shares, so the row divides itself among however many copies a page holds. A number is written where they wrap.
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
		const by = css.get( layout.root ) || {};
		// A number a wider screen states is taken back, or it would hold here too.
		const counted = Object.values( by ).some( ( d ) => d[ 'grid-template-columns' ]?.startsWith( 'repeat' ) );
		const columns = got.columns === list.length
			? { 'grid-auto-flow': 'column', 'grid-auto-columns': 'minmax(0, 1fr)', ...( counted ? { 'grid-template-columns': 'none' } : {} ) }
			: { 'grid-auto-flow': 'row', 'grid-template-columns': `repeat(${ got.columns }, minmax(0, 1fr))` };
		css.set( layout.root, { ...by, [ w ]: { display: 'grid', ...columns, gap: got.rowGap === got.gap ? px( got.gap ) : `${ px( got.rowGap ) } ${ px( got.gap ) }` } } );
	}
	return { changed, css, why: null };
}

// The space the draft keeps between the last copy of one part and the first copy of another under it. A part that holds the other (a card whose own words
// stand over its button) keeps the gap of its column there. null where they stand side by side or one is not drawn.
// One line of words in a box its row has stretched sits at the top of it, so what is seen under it starts at the foot of the line.
function textHeight( { box, styles } ) {
	const line = num( styles?.[ 'line-height' ] );
	return line && box.h > line && box.h < 2 * line ? line : box.h;
}
function spaceBetween( { pair, reads, w, fromText = false } ) {
	const b = at( reads, pair[ 1 ], w )[ 0 ];
	const all = b?.box ? at( reads, pair[ 0 ], w ).filter( ( i ) => i.box ) : [];
	const holder = all.find( ( i ) => i.key !== b.key && inside( i, b ) );
	if ( holder ) {
		return { space: num( holder.styles?.[ 'row-gap' ] ), margins: 0 };
	}
	const a = all.filter( ( i ) => b.box.y - i.box.y - i.box.h >= -TOL ).sort( ( x, y ) => y.box.y + y.box.h - x.box.y - x.box.h )[ 0 ];
	return a ? { space: b.box.y - a.box.y - ( fromText ? textHeight( a ) : a.box.h ), margins: num( a.styles?.[ 'margin-bottom' ] ) + num( b.styles?.[ 'margin-top' ] ) } : null;
}

// Whether the draft draws the second part straight after the first in one box, so the space between their boxes is the draft's own.
function adjacent( { pair, reads, w } ) {
	const b = at( reads, pair[ 1 ], w )[ 0 ];
	const steps = String( b?.key ?? '' ).split( '>' );
	const [ , tag, index ] = /^(.*):(\d+)$/.exec( steps.at( -1 ) ) ?? [];
	const up = steps.slice( 0, -1 ).join( '>' );
	return !! tag && at( reads, pair[ 0 ], w ).some( ( a ) => new RegExp( `^[a-z0-9-]+:${ Number( index ) - 1 }$` ).test( String( a.key ).slice( up.length + 1 ) ) && String( a.key ).startsWith( `${ up }>` ) );
}

// The gap the draft's holder part keeps between its rows, 0 where it keeps none, or null where it is not read.
function gapOf( { part, reads, w } ) {
	const holder = at( reads, part, w )[ 0 ];
	return holder ? num( holder.styles?.[ 'row-gap' ] ) : null;
}

// The space between two parts that stand one under the other (a form's rows), where the block keeps another: the gap of their holder (less the margins,
// which have settings of their own), or the margin of one of them (`as`), less the holder's gap (`base`: a number, a pair of parts the draft spaces
// by it, or `{ gapOf: part }`, the gap of that part, which a setting of the block writes). `fromText`: the upper part is measured from the foot of
// its line of words, not of a box its row stretches. `neighbours`: only where the draft draws the two parts
// straight after each other. `tol`: the difference from the block's own that is left alone.
function stackOf( { layout, reads } ) {
	const css = new Map();
	const as = layout.as ?? 'gap';
	for ( const w of WIDE ) {
		if ( layout.neighbours && ! adjacent( { pair: layout.stack, reads, w } ) ) {
			continue;
		}
		const got = spaceBetween( { pair: layout.stack, reads, w, fromText: layout.fromText } );
		// The boxes' places are read to the pixel: where the element holding the two (`holder`) states the gap they stand at, that is the space.
		const held = layout.holder ? gapOf( { part: layout.holder, reads, w } ) : null;
		if ( got && null !== held && Math.abs( got.space - got.margins - held ) <= 1 ) {
			got.space = held + got.margins;
		}
		const base = Array.isArray( layout.base ) ? spaceBetween( { pair: layout.base, reads, w } )?.space ?? null : layout.base?.gapOf ? gapOf( { part: layout.base.gapOf, reads, w } ) : layout.base ?? 0;
		const space = ! got || null === base ? null : Math.round( got.space - ( 'gap' === as ? got.margins : base ) );
		if ( null !== space && ( 'gap' !== as || space >= 0 ) && Math.abs( space - layout.own ) > ( layout.tol ?? TOL ) ) {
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

// Two parts side by side. With `own`, the space the block keeps between them (a number, or `{ gapOf: part }`, the gap of that part, which a setting
// of the block writes), the block already stands them one under the other where it should: the draft's space is read at each width that draws them
// side by side and written where it differs. Without it the block prints them side by side at every width, so one under the other is written where
// the draft draws them so. The widths that do not draw both say nothing.
function abreastOf( { layout, reads } ) {
	const drawn = WIDE.flatMap( ( w ) => {
		const [ a, b ] = layout.abreast.map( ( p ) => at( reads, p, w )[ 0 ]?.box );
		return a && b ? [ { w, a, b, under: b.y >= a.y + a.h - TOL } ] : [];
	} );
	const by = {};
	const put = ( w, property, value ) => ( by[ w ] = { ...by[ w ], [ property ]: value } );
	if ( undefined === layout.own && drawn.some( ( d ) => d.under ) ) {
		drawn.forEach( ( { w, under } ) => put( w, 'grid-template-columns', under ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))' ) );
	}
	const spaces = undefined === layout.own ? [] : drawn.filter( ( d ) => ! d.under ).map( ( { w, a, b } ) => (
		{ w, space: Math.round( Math.max( b.x - a.x - a.w, a.x - b.x - b.w ) ), own: layout.own.gapOf ? gapOf( { part: layout.own.gapOf, reads, w } ) : layout.own }
	) ).filter( ( s ) => null !== s.own && s.space >= 0 );
	// The boxes are read to a tenth of a pixel, so a pixel's difference is left alone.
	if ( spaces.some( ( s ) => Math.abs( s.space - s.own ) > 1 ) ) {
		spaces.forEach( ( { w, space } ) => put( w, 'column-gap', px( space ) ) );
	}
	const changed = Object.keys( by ).length > 0;
	return { changed, css: new Map( changed ? [ [ layout.root, by ] ] : [] ), why: null };
}

// A row the draft runs past the sides of its column at some widths (tabs that scroll to the screen's edge): its side margins there, and none elsewhere.
function bleedsOf( { layout, reads } ) {
	const sides = [ 'margin-left', 'margin-right' ];
	const by = Object.fromEntries( WIDE.flatMap( ( w ) => {
		const s = at( reads, layout.bleeds, w )[ 0 ]?.styles;
		return s ? [ [ w, Object.fromEntries( sides.map( ( p ) => [ p, px( Math.min( 0, num( s[ p ] ) ) ) ] ) ) ] ] : [];
	} ) );
	const changed = Object.values( by ).some( ( d ) => sides.some( ( p ) => '0' !== d[ p ] ) );
	return { changed, css: new Map( changed ? [ [ layout.root, by ] ] : [] ), why: null };
}
// A part the block's stylesheet gives its holder's gap (`gap: inherit`): `gapFrom` is [ part, holder ], `parts` the part's live element. Where
// the draft's part has a gap of its own at any width, its gap is stated at every width the draft draws both as flex or grid boxes. The rule is
// about one copy of the block, so it holds for a loop card too (`perCard`).
function gapFromOf( { layout, reads } ) {
	const [ part, holder ] = layout.gapFrom;
	const gaps = ( i ) => ( /flex|grid/.test( i?.styles?.display ?? '' ) ? [ num( i.styles[ 'row-gap' ] ), num( i.styles[ 'column-gap' ] ) ] : null );
	const by = {};
	let differs = false;
	for ( const w of WIDE ) {
		// The holder is the innermost box of its part round the one read (one and the same element where the draft draws no row of its own).
		const holding = ( i ) => at( reads, holder, w ).filter( ( h ) => inside( h, i ) ).sort( ( a, b ) => String( b.key ).length - String( a.key ).length )[ 0 ];
		const pair = at( reads, part, w ).map( ( i ) => [ gaps( i ), gaps( holding( i ) ) ] ).find( ( [ own, held ] ) => own && held );
		if ( pair ) {
			const [ [ row, column ], held ] = pair;
			by[ w ] = { gap: row === column ? px( column ) : `${ px( row ) } ${ px( column ) }` };
			differs ||= row !== held[ 0 ] || column !== held[ 1 ];
		}
	}
	return { changed: differs, css: new Map( differs ? [ [ layout.parts[ part ], by ] ] : [] ), why: null, perCard: true };
}
const KINDS = { bleeds: bleedsOf, repeat: rowsOfEqual, stack: stackOf, abreast: abreastOf, wide: wideOf, shows: shownOf, gapFrom: gapFromOf };

// The reads as the draft draws them with no `extra` (a part it draws for some items only): what stands under it in its own box moves up to where it
// began.
export function withoutExtra( reads, extra ) {
	const out = { ...reads };
	delete out[ extra ];
	for ( const w of WIDE ) {
		const gone = at( reads, extra, w )[ 0 ];
		const hold = gone && { key: String( gone.key ).split( '>' ).slice( 0, -1 ).join( '>' ) };
		const under = ( i ) => hold.key && inside( hold, i ) && ! inside( gone, i ) && i.box.y >= gone.box.y + gone.box.h - TOL;
		const tops = gone ? Object.keys( out ).flatMap( ( p ) => at( reads, p, w ).filter( under ).map( ( i ) => i.box.y ) ) : [];
		const up = tops.length ? Math.min( ...tops ) - gone.box.y : 0;
		up && Object.keys( out ).filter( ( p ) => at( reads, p, w ).some( under ) ).forEach( ( p ) => {
			out[ p ] = { ...out[ p ], [ w ]: at( reads, p, w ).map( ( i ) => ( under( i ) ? { ...i, box: { ...i.box, y: i.box.y - up } } : i ) ) };
		} );
	}
	return out;
}

// What the arrangement with the extra part says otherwise than the one without it, for the page that holds it: [ [ selector, { width: declarations } ] ].
function forThePageHolding( { layout, held, plain } ) {
	const page = `${ layout.root }:has(${ layout.parts[ layout.extra ] })`;
	const out = [];
	held.forEach( ( css, sel ) => {
		const was = plain.get( sel ) || {};
		const names = new Set( WIDE.flatMap( ( w ) => Object.keys( { ...css[ w ], ...was[ w ] } ) ).filter( ( p ) => WIDE.some( ( w ) => css[ w ]?.[ p ] !== was[ w ]?.[ p ] ) ) );
		const own = Object.fromEntries( WIDE.map( ( w ) => [ w, Object.fromEntries( [ ...names ].filter( ( p ) => undefined !== css[ w ]?.[ p ] ).map( ( p ) => [ p, css[ w ][ p ] ] ) ) ] ).filter( ( [ , d ] ) => Object.keys( d ).length ) );
		Object.keys( own ).length && out.push( [ sel === layout.root || /^[:\s]/.test( sel.startsWith( layout.root ) ? sel.slice( layout.root.length ) : '' ) ? sel.replace( layout.root, page ) : `${ page } ${ sel }`, own ] );
	} );
	return out;
}

// layouts: data/part-layouts.json `blocks[ block ]`; `known` the names of the block's settings. `settings` the switches an arrangement needs, by name.
export function partLayouts( { layouts = [], reads = {}, known = [], held: margins = {} } ) {
	const out = { rules: [], notes: [], settings: {} };
	for ( const layout of layouts ) {
		const kind = Object.keys( KINDS ).find( ( k ) => layout[ k ] );
		const named = kind ? [].concat( layout[ kind ] ) : Object.keys( layout.parts || {} ).flatMap( ( p ) => layout.unions?.[ p ] || [ p ] );
		if ( ! named.some( ( p ) => drawnAnywhere( reads, p ) ) ) {
			continue;
		}
		// A part the block prints for some items only (`extra`) moves the others on the page that holds it and on no other.
		const extra = layout.extra && drawnAnywhere( reads, layout.extra );
		const got = ( KINDS[ kind ] ?? oneLayout )( { layout, known, held: margins, reads: extra ? withoutExtra( reads, layout.extra ) : reads } );
		got.split && ( out.settings[ layout.columns.setting ] = true );
		got.why && out.notes.push( got.why );
		if ( got.changed ) {
			got.css.forEach( ( css, sel ) => out.rules.push( { layout: layout.id, sel, css, ...( got.perCard ? { perCard: true } : {} ) } ) );
			out.notes.push( `${ layout.id }: the draft places the parts differently from the block, so its arrangement is written` );
		}
		const held = extra ? oneLayout( { layout, reads, known, held: margins } ) : null;
		held?.why && out.notes.push( held.why );
		held?.changed && forThePageHolding( { layout, held: held.css, plain: got.changed ? got.css : new Map() } ).forEach( ( [ sel, css ] ) => out.rules.push( { layout: layout.id, sel, css } ) );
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
