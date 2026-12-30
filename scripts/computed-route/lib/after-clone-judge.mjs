// Turns the views the check after a clone read (after-clone-surface.mjs) into its list: one row per fault, on the thing whose own value is
// wrong, with every page, state and width it was seen at. Works on saved views alone, so a changed rule is tried without a browser.
import { DRAWN_PX } from '../../parity/lib/visitor-diff.mjs';
import { blockClass, partCovers } from '../../parity/lib/divergences.mjs';
import { splitRuled } from '../../parity/lib/text-colour-ruling.mjs';
import { ownFaults, pairReadings } from './after-clone-own.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

// The CSS properties a visible difference stands for: what an agreed difference, or a computed value of the walk, is tied to it by.
export const PROPERTIES = {
	'space above': [ 'margin-top', 'margin-bottom', 'padding-top', 'padding-bottom', 'row-gap', 'gap', 'top', 'y' ], 'space before': [ 'margin-left', 'margin-right', 'padding-left', 'padding-right', 'column-gap', 'gap', 'left', 'x', 'justify-content', 'text-align' ],
	'space below': [ 'margin-bottom', 'padding-bottom', 'row-gap', 'gap', 'height', 'min-height', 'h' ], 'space below what is in it': [ 'padding-bottom', 'margin-bottom', 'height', 'min-height', 'h' ], 'space below, to the end of the part': [ 'padding-bottom', 'margin-bottom', 'height', 'min-height', 'h' ],
	height: [ 'height', 'min-height', 'max-height', 'padding-top', 'padding-bottom', 'line-height', 'aspect-ratio', 'h' ], width: [ 'width', 'min-width', 'max-width', 'flex-basis', 'flex-grow', 'padding-left', 'padding-right', 'grid-template-columns', 'w' ],
	'where its lines break': [ 'max-width', 'white-space', 'width', 'w' ], 'level with the others in its row': [ 'margin-top', 'margin-bottom', 'padding-top', 'padding-bottom', 'align-items', 'align-self', 'y' ],
	'how it stands': [ 'display', 'flex-direction', 'flex-wrap', 'grid-template-columns', 'width', 'x', 'y' ], 'the order they stand in': [ 'order', 'text', 'y' ], 'seen only by scrolling to it': [ 'height', 'max-height', 'overflow', 'overflow-y' ],
	'height of the part that is pressed': [ 'height', 'min-height', 'padding-top', 'padding-bottom', 'line-height', 'h' ], 'width of the part that is pressed': [ 'width', 'min-width', 'padding-left', 'padding-right', 'w' ],
	columns: [ 'grid-template-columns', 'columns', 'width', 'flex-basis' ], size: [ 'width', 'height', 'max-width', 'max-height', 'font-size', 'aspect-ratio', 'w', 'h' ], 'line height': [ 'line-height' ], lines: [ 'max-width', 'white-space', 'width', 'w' ], 'lines (the room they have differs)': [ 'max-width', 'width', 'white-space', 'w' ],
	'width of its words': [ 'letter-spacing', 'word-spacing', 'font-family', 'width', 'w' ], ground: [ 'background-color', 'background-image', 'background' ], picture: [ 'background-image', 'background' ], colour: [ 'color', 'fill', 'stroke' ],
	border: [ 'border', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-style', 'border-bottom-style', 'outline' ],
	corners: [ 'border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius' ], shadow: [ 'box-shadow' ], weight: [ 'font-weight' ], font: [ 'font-family' ], slant: [ 'font-style' ],
	spacing: [ 'letter-spacing' ], caps: [ 'text-transform' ], line: [ 'text-decoration-line', 'text-decoration' ], opacity: [ 'opacity' ], fit: [ 'object-fit' ], turn: [ 'transform', 'rotate' ], hinted: [ 'placeholder' ], hint: [ 'placeholder', '::placeholder', 'color' ], value: [ 'value' ], filter: [ 'filter' ], cut: [ 'overflow' ], words: [ 'text', 'content' ], pads: [ 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ],
	'mouse shape': [ 'cursor' ], 'focus ring': [ 'outline', 'outline-width', 'outline-color', 'outline-offset', 'outline-style' ], 'moves when pointed at': [ 'transform', 'translate', 'scale', 'top' ], drawing: [ 'icon', 'src' ], 'picture shown': [ 'src', 'object-position', 'image' ],
	'missing on the clone': [ 'presence', 'display', 'text' ], 'not in the draft': [ 'presence', 'display', 'text' ],
};
const partName = ( cls ) => ( /__([a-z0-9-]+)/.exec( cls ?? '' )?.[ 1 ] ?? '' );
const number = ( v ) => ( /^-?[\d.]+(px)?$/.test( String( v ).trim() ) ? parseFloat( v ) : null );

// An entry about one side of a box covers a size row only while the other side is the draft's own. One about a block's picture (`content`,
// naming no words) covers the other shape another picture has, never the same shape at another size.
const sides = ( row ) => [ row.draft, row.clone ].map( ( v ) => ( String( v ).match( /[\d.]+/g ) ?? [] ).map( Number ) );
const otherShape = ( row ) => {
	const [ d, c ] = sides( row );
	return d.length > 1 && c.length > 1 && Math.abs( ( d[ 0 ] / d[ 1 ] ) / ( c[ 0 ] / c[ 1 ] ) - 1 ) > 0.1;
};
function coversSize( prop, row ) {
	const [ d, c ] = sides( row );
	const other = /height$/.test( prop ) ? 0 : /width$/.test( prop ) ? 1 : null;
	return null === other || d.length < 2 || c.length < 2 || Math.abs( d[ other ] - c[ other ] ) <= DRAWN_PX;
}

// The agreed difference that covers a row at a width, or null. A ruled value covers it only while the clone shows that value.
export function agreed( entries, row, { width, state } ) {
	const props = PROPERTIES[ row.what ] ?? [];
	const part = partName( row.part );
	const hover = /pointing at "[^"]*"$/.test( state );
	for ( const e of entries ) {
		if ( e.textColour ) {
			if ( splitRuled( [ row ], [ e ] ).agreed.length ) {
				return { id: e.id, reason: e.reason };
			}
			continue;
		}
		const m = /^(?:style:|box:)?([\w-]+)(?:\s+"(.+)")?$/.exec( e.property ?? '' );
		const prop = '*' === e.property ? '*' : m?.[ 1 ];
		if ( e.snap ) {
			// Between the draft's own width threshold and the tier it was snapped to, the two lay the thing out in different ways.
			if ( e.node === row.ref && ! looksOnly( row ) && width >= Math.min( e.snap.draft, e.snap.tier ) - 1 && width <= Math.max( e.snap.draft, e.snap.tier ) ) {
				return { id: e.id, reason: e.reason };
			}
			continue;
		}
		const cls = e.block && blockClass( e.block );
		const onNode = '*' === e.node || e.node === row.ref || ( String( e.node ).includes( '/' ) && ( blockClass( e.node ) === row.block || ( e.part && String( row.part ).startsWith( `${ blockClass( e.node ) }__` ) && ( partCovers( e.part, part ) || ( 'flex-wrap' === prop && part === e.part.replace( /s$/, '' ) ) ) ) ) );
		const onBlock = ! e.block || ( ( cls === row.block || String( row.part ).startsWith( `${ cls }__` ) ) && partCovers( e.part, part ) ) || ( e.on && ( e.on === row.block || String( row.part ).includes( e.on ) ) );
		const onPath = undefined === e.path || ( '' === e.path ? ! part : !! row.part && e.path.includes( row.part ) );
		const said = String( row.name ).toLowerCase();
		const named = ! m?.[ 2 ] || m[ 2 ].toLowerCase().split( /\s+/ ).every( ( w ) => said.includes( w ) );
		const byName = !! m?.[ 2 ] && said === m[ 2 ].toLowerCase();
		// An entry about a thing's content covers the thing being there on one side only when it names the thing.
		const there = 'content' === prop && !! m?.[ 2 ] && /^(missing|not in)/.test( row.what );
		const pictured = 'content' === prop && ! m?.[ 2 ] && !! e.block && /^(picture|icon|image|mark|drawing)$/.test( row.kind ) && ( /^(drawing|picture shown)$/.test( row.what ) || ( 'size' === row.what && otherShape( row ) ) );
		// A row that wraps where the draft slides: the sliding row is gone, and what was off its edge stands a line lower or is seen at all.
		const wraps = 'flex-wrap' === prop && ( 'sliding row' === row.kind || 'not in the draft' === row.what || 'cut' === row.what || ( /^space (above|before)$/.test( row.what ) && Math.abs( row.clone - row.draft ) > 20 ) );
		const inState = '*' === e.state || ( 'hover' === e.state ? hover : ! hover );
		// An entry that says neither element nor name rules on a whole page, which a row of one thing is not.
		const tied = '*' !== e.node || e.block || e.on || m?.[ 2 ];
		if ( ! tied || ! onNode || ( ! onBlock && ! byName ) || ! onPath || ! named || ! inState || ( e.widths && ! e.widths.includes( width ) ) || ( '*' !== prop && ! there && ! pictured && ! wraps && ! ( props.includes( prop ) && ( 'size' !== row.what || coversSize( prop, row ) ) ) ) ) {
			continue;
		}
		const want = e.expected?.value;
		if ( e.expected?.rule || String( want ) === String( row.clone ) || ( null !== number( want ) && null !== number( row.clone ) && Math.abs( number( want ) - number( row.clone ) ) <= 1 ) ) {
			return { id: e.id, reason: e.reason };
		}
	}
	return null;
}

const looksOnly = ( r ) => ! /^(space|height|width|size|line height|lines|columns|scrolls|level|how it stands|the order they|where its lines|seen only by scrolling)/.test( r.what );
const same = ( a, b ) => a.what === b.what && a.kind === b.kind && a.name === b.name && a.ref === b.ref && a.part === b.part;
const way = ( [ x, y, w, h ] ) => {
	const f = ( v, plus, minus ) => ( Math.abs( v ) < 0.3 ? '' : `${ v > 0 ? plus : minus } ${ Math.abs( +v.toFixed( 1 ) ) }px` );
	// A thing that grows moves its corner by half of it: that is the growth, said once.
	const grows = Math.abs( w ) >= 0.3 || Math.abs( h ) >= 0.3;
	return [ f( x + ( grows ? w / 2 : 0 ), 'right', 'left' ), f( y + ( grows ? h / 2 : 0 ), 'down', 'up' ), f( w, 'wider by', 'narrower by' ), f( h, 'taller by', 'shorter by' ) ].filter( Boolean ).join( ', ' ) || 'stays';
};

const driftKey = ( surface, r ) => [ surface, r.block, r.part, r.kind ].join( '|' );
// Takes note of how much each nameless thing on the clone grew while the mouse, the keyboard or the typing was elsewhere on the page.
export function noteGrowth( seen, surface, { base, clone } ) {
	base?.clone.items.length === clone.items.length && clone.items.forEach( ( i, k ) => {
		const w = i.w - base.clone.items[ k ].w;
		if ( i.id?.block && ! i.name && Math.abs( w ) > 0.05 ) {
			const key = driftKey( surface, { block: i.id.block, part: i.id.part ?? '', kind: i.kind } );
			const by = seen.get( key ) ?? seen.set( key, new Map() ).get( key );
			( by.get( i.id.ref ) ?? by.set( i.id.ref, [] ).get( i.id.ref ) ).push( w );
		}
	} );
}
// A part drifts by itself where one of it on the page grew by another amount each time that one was looked at: an answer to the mouse is the same every time.
export const drifts = ( seen, r ) => {
	const by = 'moves when pointed at' === r.what && seen.get( driftKey( r.surface, r ) );
	return !! by && [ ...by.values() ].some( ( w ) => Math.max( ...w ) - Math.min( ...w ) >= DRAWN_PX );
};

// What pointing at (or typing in) a thing changes on one side and not the other: its looks, and how far it or anything in it moves.
export function actedFaults( view, leave = null ) {
	const { draft, clone, base } = view;
	const before = ownFaults( base.draft, base.clone, leave ).rows;
	const rows = ownFaults( draft, clone, leave ).rows.filter( ( r ) => looksOnly( r ) && ! before.some( ( b ) => same( b, r ) && String( b.clone ) === String( r.clone ) && String( b.draft ) === String( r.draft ) ) );
	const moves = ( was, now ) => {
		const level = was.items.length === now.items.length;
		const by = ( i ) => {
			const o = level ? was.items[ now.items.indexOf( i ) ] : was.items.find( ( x ) => x.kind === i.kind && x.name === i.name && Math.abs( x.x - i.x ) < 12 && Math.abs( x.y - i.y ) < 12 );
			return o && ! i.moving && ! i.roughly ? [ i.x - o.x, i.y - o.y, i.w - o.w, i.h - o.h ] : null;
		};
		// Things standing side by side that all went the same way sideways are a row that steps along by itself, not an answer to the mouse.
		const steps = now.items.map( ( i ) => [ i, by( i ) ] ).filter( ( [ , m ] ) => m && Math.abs( m[ 0 ] ) > 1 && m.slice( 1 ).every( ( v ) => Math.abs( v ) < 0.3 ) );
		return ( i ) => {
			const m = by( i );
			return m && steps.some( ( [ o, k ] ) => ( o.x >= i.x + i.w || o.x + o.w <= i.x ) && Math.abs( k[ 0 ] - m[ 0 ] ) < PX_TOL ) ? null : m;
		};
	};
	const [ d, c ] = [ moves( base.draft, draft ), moves( base.clone, clone ) ];
	const moved = pairReadings( draft, clone ).pairs.map( ( p ) => [ p, d( p[ 0 ] ), c( p[ 1 ] ) ] );
	// Bringing the keyboard to a thing scrolls the page, and what comes into view then drifts in: only the thing reached answers it, and not where things apart from it went the same way.
	const fold = ( n ) => String( n ?? '' ).toLowerCase().replace( /\s+/g, ' ' ).trim();
	const reached = fold( view.on.name );
	const apart = ( i ) => /^(typing|reaching)/.test( view.state ) && '' !== fold( i.name ) && ! reached.includes( fold( i.name ) ) && ! fold( i.name ).includes( reached );
	const others = moved.filter( ( [ p, a, b ] ) => a && b && apart( p[ 0 ] ) ).map( ( [ , a, b ] ) => [ a, b ] );
	const off = moved
		.filter( ( [ , a, b ] ) => a && b && a.some( ( v, k ) => Math.abs( v - b[ k ] ) > DRAWN_PX ) ).sort( ( a, b ) => b[ 0 ][ 0 ].w * b[ 0 ][ 0 ].h - a[ 0 ][ 0 ].w * a[ 0 ][ 0 ].h );
	const said = new Set();
	for ( const [ [ i, j ], a, b ] of off ) {
		const [ from, to ] = [ way( a ), way( b ) ];
		// A form that is still coming in when its field is typed in moves by itself, not because of the typing.
		if ( /^typing/.test( view.state ) && i.w * i.h > 60000 && 'box' === i.kind ) {
			continue;
		}
		if ( apart( i ) || [ [ a, 0 ], [ b, 1 ] ].some( ( [ m, side ] ) => Math.hypot( m[ 0 ], m[ 1 ] ) > 1 && others.some( ( o ) => Math.hypot( o[ side ][ 0 ] - m[ 0 ], o[ side ][ 1 ] - m[ 1 ] ) < 1 ) ) ) {
			continue;
		}
		if ( from === to || said.has( `${ from }|${ to }` ) || said.size > 1 ) {
			continue;
		}
		said.add( `${ from }|${ to }` );
		rows.push( { kind: i.kind, region: i.region, name: i.name || view.on.name, what: 'moves when pointed at', draft: from, clone: to, at: Math.round( i.y ), ref: j.id?.ref ?? '', block: j.id?.block ?? '', part: j.id?.part ?? '' } );
	}
	// A draft that leaves the ring to the browser has designed none: any ring will do.
	const ring = view.on.ring;
	if ( ring && ring[ 0 ] !== ring[ 1 ] && ( 'none' === ring[ 1 ] || /px/.test( ring[ 0 ] ) ) ) {
		const i = draft.items.find( ( x ) => x.name && view.on.name.startsWith( x.name ) ) ?? draft.items[ 0 ];
		rows.push( { kind: 'control', region: i?.region ?? 'page', name: view.on.name, what: 'focus ring', draft: ring[ 0 ], clone: ring[ 1 ], at: Math.round( i?.y ?? 0 ), ref: '', block: '', part: '' } );
	}
	return rows.map( ( r ) => ( { ...r, ref: r.ref || view.on.ref, block: r.block || view.on.block, part: r.part || view.on.part } ) );
}

// The rows of one view.
// `leave( item, side, items )` gives the entry by which a thing drawn on one side only is agreed (after-clone-agreed.mjs).
export function viewFaults( view, leave = null ) {
	const f = facts( view, leave );
	if ( ! /^signed in/.test( view.state ) ) {
		return f;
	}
	// Each side is signed in as its own practice customer, so names, orders, dates and amounts differ by right: they are handed to a person.
	const own = f.rows.filter( ( r ) => 'words' === r.what || ( /^(missing on|not in)/.test( r.what ) && 'words' === r.kind && /\d|@/.test( `${ r.draft }${ r.clone }` ) ) );
	return { ...f, rows: f.rows.filter( ( r ) => ! own.includes( r ) ), words: own.map( ( r ) => [ r.draft, r.clone ].map( ( w ) => String( w ).replace( /^words [\d. x]+: /, '' ) || 'nothing' ).join( ' -> ' ) ) };
}
function facts( view, leave ) {
	if ( view.base ) {
		return { rows: actedFaults( view, leave ), knockOn: 0, pairs: [] };
	}
	const f = ownFaults( view.draft, view.clone, leave );
	return view.held ? { rows: f.rows.filter( ( r ) => r.box?.some( ( b ) => b?.held ) ), knockOn: 0 } : f;
}

// The same thing met again: by its block and part where it has them, else by its words.
const thing = ( r ) => ( r.ref ? [ r.ref, r.part || r.name, r.kind ] : [ r.surface, r.region, r.block, r.part, r.kind, r.name ] ).join( '|' );
const value = ( r ) => `${ r.draft } -> ${ r.clone }`;

// One row per fault from rows of many views ({ …row, surface, state, width }): first the same thing and value kind across states and
// widths, then the same change on the same part of the same block on other pages. `at` lists every place.
export function oneEach( rows ) {
	const byThing = new Map();
	for ( const r of rows ) {
		const k = `${ thing( r ) }|${ r.what }`;
		const g = byThing.get( k ) ?? byThing.set( k, { ...r, places: [], rest: false } ).get( k );
		const at = g.places.find( ( p ) => p.surface === r.surface && p.width === r.width && p.draft === r.draft && p.clone === r.clone );
		at ? at.states.includes( r.state ) || at.states.push( r.state ) : g.places.push( { surface: r.surface, width: r.width, states: [ r.state ], draft: r.draft, clone: r.clone, y: r.at, name: r.name, ref: r.ref } );
		if ( ! g.rest && 'rest' === r.state ) {
			Object.assign( g, { ...r, places: g.places, rest: true } );
		}
	}
	const byChange = new Map();
	for ( const g of byThing.values() ) {
		const k = g.block && ( g.part || g.what.length ) ? [ g.block, g.part, g.kind, g.what, value( g ) ].join( '|' ) : `${ thing( g ) }|${ g.what }`;
		const f = byChange.get( k );
		f ? ( f.places.push( ...g.places ), f.things.push( g.name ), f.refs.push( g.ref ) ) : byChange.set( k, { ...g, things: [ g.name ], refs: [ g.ref ] } );
	}
	return [ ...byChange.values() ];
}
