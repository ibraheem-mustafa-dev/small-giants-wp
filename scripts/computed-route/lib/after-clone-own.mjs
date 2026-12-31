// The own-value rule of the check after a clone: two full readings of one page in one state (parity/lib/visitor-read.mjs with `full`)
// become the faults themselves, each on the thing whose own value is wrong.
//
// A place on the page is never a fault: a thing is judged by what it stands against. Going down the page that is the space to the thing
// above it (or to the top of the box it lies in), going across it is the space to the thing before it. A space that changed is somebody
// else's fault, and not listed, where the thing still keeps
//   the space to the lowest thing of the row above (a taller neighbour pushed the next row down),
//   its line with a larger thing beside it (top, middle or bottom; left, middle or right),
//   the space to the box's far edge, or the middle, while the box or something in it changed size for a reason listed elsewhere.
// A size is its own only where nothing inside it, beside it or around it accounts for the change. What is missing is listed once, as the
// outermost missing part, and the space round it is not listed as well.
import { DRAWN_PX, pairPlaces, pairWords, reads } from '../../parity/lib/visitor-diff.mjs';
import { apart, isMark } from './after-clone-looks.mjs';
import { thingOf } from './after-clone-fit.mjs';
import { roomsAt } from './after-clone-room.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const TOL = DRAWN_PX;
// A space longer than this is told by the things at its ends only while nothing else stands in it.
const FAR = 100;
// The most room between two things that stand one right under the other.
const NEXT = 40;
const near = ( a, b, by = TOL ) => Math.abs( a - b ) <= by;
const KINDS = [ 'field', 'picture', 'icon', 'box', 'sliding row' ];
const AXES = { y: [ 'y', 'h' ], x: [ 'x', 'w' ] };
// A gradient's first stop at 0% and last at 100% are where they stand unsaid.
const stops = ( v ) => ( v.includes( 'gradient(' ) ? v.replace( /to bottom(?=,)/g, '180deg' ).replace( /\(180deg, /g, '(' ).replace( /(gradient\((?:[^,()]+, )?(?:rgba?\([^)]*\)|#\w+|\w+)) 0%/g, '$1' ).replace( / 100%\)/g, ')' ) : v );
// Colours are written one way, a gradient that is clear all through draws nothing, and one of a single colour is that colour.
const inks = /rgba?\([^)]*\)|\btransparent\b/g;
const painted = ( v ) => {
	const one = v.replace( /color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/g, ( all, r, g, b, a ) => `${ a ? 'rgba' : 'rgb' }(${ [ r, g, b ].map( ( n ) => Math.round( n * 255 ) ).join( ', ' ) }${ a ? `, ${ a }` : '' })` );
	return ! one.includes( 'gradient(' ) ? one : one.split( /, (?=[a-z-]*(?:gradient\(|picture))/ ).map( ( layer ) => {
		const drawn = layer.replace( /rgba\(\d+, \d+, \d+, 0\)/g, 'transparent' );
		const all = new Set( drawn.match( inks ) );
		return ! /gradient\(/.test( drawn ) || 1 !== all.size ? drawn : all.has( 'transparent' ) ? '' : `all ${ [ ...all ][ 0 ] }`;
	} ).filter( ( layer ) => layer && 'none' !== layer ).join( ', ' );
};
// A shadow or colour caught in the last moments of a change is the one it is changing to.
const solid = ( v ) => ( 'string' === typeof v ? painted( stops( v ) ).replace( /rgba\((\d+), (\d+), (\d+), 0?\.9[89]\d*\)/g, 'rgb($1, $2, $3)' ).replace( /-?\d+\.\d+px/g, ( n ) => ( Math.abs( parseFloat( n ) - Math.round( parseFloat( n ) ) ) < 0.15 ? `${ Math.round( parseFloat( n ) ) }px` : n ) ) : v );
const say = ( s ) => String( s ).toLowerCase().replace( /\s+/g, ' ' ).trim();
const round = ( v ) => ( 'number' === typeof v ? +v.toFixed( 1 ) : v );

// A thing's box for layout. Words stand on their line boxes, so a change of line height is one value and not a space above and below.
const lined = ( i ) => {
	if ( ! i.lead ) {
		return i;
	}
	const h = i.lines * i.lead;
	return { ...i, y: i.y + i.h / 2 - h / 2, h };
};

const holds = ( a, b, by = 1 ) => a.x <= b.x + by && a.y <= b.y + by && a.x + a.w >= b.x + b.w - by && a.y + a.h >= b.y + b.h - by;
const area = ( i ) => i.w * i.h;
const over = ( a, b, k ) => {
	const [ at, size ] = AXES[ k ];
	return Math.min( a[ at ] + a[ size ], b[ at ] + b[ size ] ) - Math.max( a[ at ], b[ at ] );
};

// The pairs that move with a thing: what rolls in a panel goes by what rolls with it, a panel by what stands in it, and the page by the page, where
// there are any such words. `side` is the side the thing is on.
const layerOf = ( i ) => ( i.rolls ? `rolls ${ i.region }` : 'dialog' === i.region ? 'dialog' : '' );
function movingWith( pairs, side = 0 ) {
	const layers = new Map();
	pairs.forEach( ( p ) => ( layers.get( layerOf( p[ side ] ) ) ?? layers.set( layerOf( p[ side ] ), [] ).get( layerOf( p[ side ] ) ) ).push( p ) );
	return ( i ) => layers.get( layerOf( i ) ) ?? pairs;
}

// How far down the clone sits from the draft at a height, by the nearest paired words.
const driftOf = ( pairs, own = movingWith( pairs ) ) => ( item ) => {
	let best = null;
	for ( const [ d, c ] of own( item ) ) {
		const far = Math.abs( d.y + d.h / 2 - item.y - item.h / 2 ) + Math.abs( d.x + d.w / 2 - item.x - item.w / 2 ) * 0.3;
		best = ! best || far < best.far ? { far, by: c.y - d.y } : best;
	}
	return best?.by ?? 0;
};

const edges = ( w, i ) => Math.hypot( Math.max( 0, w.x - i.x - i.w, i.x - w.x - w.w ), Math.max( 0, w.y - i.y - i.h, i.y - w.y - w.h ) );
// Where a thing would stand on the other side: moved down with the words near it, and across too where the words beside it moved across
// (a card in another column).
function standsAt( pairs, side ) {
	const known = pairs.map( ( p ) => ( side ? [ p[ 1 ], p[ 0 ] ] : p ) );
	const own = movingWith( known );
	const drift = driftOf( known, own );
	return ( i ) => {
		let best = null;
		for ( const [ a, b ] of own( i ) ) {
			const far = edges( a, i );
			best = ! best || far < best.far ? { far, x: b.x - a.x, y: b.y - a.y } : best;
		}
		return best && best.far < 200 && Math.abs( best.x ) > 20 ? { x: i.x + best.x, y: i.y + best.y } : { x: i.x, y: i.y + drift( i ) };
	};
}

// A price one side writes in two pieces (the sign, then the figure) reads as one word.
const CURRENCY = /^\p{Sc}$/u;
function wholePrices( items ) {
	const gone = new Set();
	const out = items.map( ( i ) => {
		const next = 'words' === i.kind && CURRENCY.test( i.name ) && items.find( ( o ) => 'words' === o.kind && o !== i && /^[\d.,]+/.test( o.name ) && Math.abs( o.x - i.x - i.w ) < 3 && Math.abs( o.y - i.y ) < i.h / 2 );
		if ( ! next ) {
			return i;
		}
		gone.add( next );
		return { ...next, name: i.name + next.name, x: i.x, w: next.x + next.w - i.x, ...( undefined === next.inX ? {} : { inX: i.inX } ) };
	} );
	return out.filter( ( i ) => ! gone.has( i ) );
}

// The same words, whether a price is written with its pence or without ("£38.00", "£38") and whether a dot between two pieces was read or drawn.
const plain = ( v ) => say( v ).replace( /(\d)\.00\b/g, '$1' ).replace( /\s*·\s*/g, ' ' ).trim();
const pairAlike = ( a, b ) => {
	const keyed = ( list ) => list.map( ( i ) => ( { name: plain( i.name ) || i.name, region: i.region, i } ) );
	const { pairs, left, right } = pairWords( keyed( a ), keyed( b ) );
	return { pairs: pairs.map( ( p ) => p.map( ( k ) => k.i ) ), left: left.map( ( k ) => k.i ), right: right.map( ( k ) => k.i ) };
};

// Words several things say (a button on each card) are paired in reading order. One paired far from its own place, with other words standing
// there, was only next in the order: the words in its place are what it became.
function unstray( { pairs, left, right } ) {
	const times = new Map();
	const key = ( i ) => plain( i.name );
	[ ...pairs.map( ( p ) => p[ 0 ] ), ...left ].forEach( ( i ) => times.set( key( i ), ( times.get( key( i ) ) ?? 0 ) + 1 ) );
	const repeated = ( p ) => times.get( key( p[ 0 ] ) ) > 1;
	const stands = standsAt( pairs.filter( ( p ) => ! repeated( p ) ), 0 );
	const far = ( [ d, c ] ) => Math.hypot( stands( d ).x - c.x, stands( d ).y - c.y );
	const stray = pairs.filter( ( p ) => repeated( p ) && far( p ) > 200 && right.some( ( o ) => o.region === p[ 0 ].region && over( { ...p[ 0 ], ...stands( p[ 0 ] ) }, o, 'x' ) > PX_TOL && over( { ...p[ 0 ], ...stands( p[ 0 ] ) }, o, 'y' ) > PX_TOL ) );
	return { pairs: pairs.filter( ( p ) => ! stray.includes( p ) ), left: [ ...left, ...stray.map( ( p ) => p[ 0 ] ) ], right: [ ...right, ...stray.map( ( p ) => p[ 1 ] ) ] };
}

// One side writes a line in pieces (a date, then what follows it) the other writes whole: the pieces are one where they look alike.
// A mark between two pieces (a dot) is not read as words, so the pieces may stand a mark's width and its two spaces apart.
function wholeLines( items, others ) {
	const flat = ( v ) => say( v ).replace( / /g, '' );
	const bare = ( v ) => flat( v ).replace( /[^\p{L}\p{N}\p{Sc}]/gu, '' );
	const words = items.filter( ( i ) => 'words' === i.kind );
	const own = new Set( words.map( ( i ) => flat( i.name ) ) );
	const whole = others.filter( ( i ) => 'words' === i.kind && ! own.has( flat( i.name ) ) ).map( ( i ) => i.name );
	const wanted = new Set( whole.map( flat ) );
	const wantedBare = new Set( whole.map( bare ).filter( Boolean ) );
	// The two sides show two orders, so an order's number in the line is any number.
	const anyNo = ( v ) => v.replace( /\d{3,}/g, '#' );
	const numbered = new Set( [ ...wanted ].filter( ( v ) => /\d{3}/.test( v ) ).map( anyNo ) );
	const gone = new Map();
	// A piece that starts at the end of the last one's line and runs on under it: its box starts where the whole line does, and holds the last piece.
	const runsOn = ( o, end, i ) => o.h > end.h * 1.5 && Math.abs( o.y - end.y ) < 3 && Math.abs( o.x - i.x ) < 3;
	for ( const i of words ) {
		let [ run, text ] = [ [ i ], flat( i.name ) ];
		while ( ! gone.has( i ) && run.length < 6 ) {
			const end = run.at( -1 );
			const next = words.find( ( o ) => ! gone.has( o ) && ! run.includes( o ) && ( runsOn( o, end, i ) || ( o.x - end.x - end.w > -2 && o.x - end.x - end.w < Math.max( 8, end.h * 1.2 ) && Math.abs( o.y + o.h / 2 - end.y - end.h / 2 ) < 3 ) ) && [ 'size', 'weight', 'font', 'colour', 'line', 'slant' ].every( ( p ) => reads( p, o[ p ], i[ p ] ) ) );
			if ( ! next ) {
				break;
			}
			run = [ ...run, next ];
			text += flat( next.name );
			if ( wanted.has( text ) || numbered.has( anyNo( text ) ) || ( bare( next.name ) && bare( i.name ) && wantedBare.has( bare( text ) ) ) ) {
				const y = Math.min( ...run.map( ( o ) => o.y ) );
				// A comma that starts a piece standing against the last one belongs to its word.
				const name = run.map( ( o, n ) => ( n ? `${ /^[,.;:!?)]/.test( o.name ) && o.x - run[ n - 1 ].x - run[ n - 1 ].w < 1 ? '' : ' ' }${ o.name }` : o.name ) ).join( '' );
				const x = Math.min( ...run.map( ( o ) => o.x ) );
				const line = { ...i, name, x, y, w: Math.max( ...run.map( ( o ) => o.x + o.w ) ) - x, h: Math.max( ...run.map( ( o ) => o.y + o.h ) ) - y, ...( i.lines ? { lines: Math.max( ...run.map( ( o ) => o.lines ?? 1 ) ) } : {} ) };
				run.forEach( ( o ) => gone.set( o, null ) );
				gone.set( i, line );
			}
		}
	}
	return items.map( ( i ) => ( gone.has( i ) ? gone.get( i ) : i ) ).filter( Boolean );
}

// A box known only by a sign in it (an arrow) has no name to be known by.
const nameless = ( i ) => ! i.name || ! /[\p{L}\p{N}]/u.test( i.name );
const paint = ( i ) => [ i.ground, i.picture, i.border, i.corners, i.shadow ].join( '|' );
// Boxes with nothing of their own to be known by (a track and the bar in it): the same paint and height, near one another, is the same box.
function pairPaint( left, right, stands ) {
	const pairs = [];
	for ( const d of [ ...left ] ) {
		const { x, y } = stands( d );
		const fit = d.name ? null : right.filter( ( c ) => ! c.name && near( c.h, d.h ) && Math.abs( c.y - y ) < 40 && Math.min( x + d.w, c.x + c.w ) > Math.max( x, c.x ) && paint( c ) === paint( d ) ).sort( ( a, b ) => Math.hypot( a.x - x, a.y - y, a.w - d.w ) - Math.hypot( b.x - x, b.y - y, b.w - d.w ) )[ 0 ];
		if ( fit ) {
			pairs.push( [ d, fit ] );
			left.splice( left.indexOf( d ), 1 );
			right.splice( right.indexOf( fit ), 1 );
		}
	}
	return pairs;
}

// Small boxes of the same look and size on one line of the page (a slider's two arrows), as many on each side, wherever along the line they stand.
function pairLine( left, right, drift ) {
	const pairs = [];
	const small = ( i ) => nameless( i ) && i.w < 120 && i.h < 120 && ! i.moving;
	const mates = ( list, i, y ) => list.filter( ( o ) => small( o ) && o.region === i.region && near( o.w, i.w, 1 ) && near( o.h, i.h, 1 ) && Math.abs( o.y - y ) < 24 && paint( o ) === paint( i ) ).sort( ( a, b ) => a.x - b.x );
	for ( const d of [ ...left ].filter( small ) ) {
		if ( ! left.includes( d ) ) {
			continue;
		}
		const [ a, b ] = [ mates( left, d, d.y ), mates( right, d, d.y + drift( d ) ) ];
		if ( a.length === b.length && b.length ) {
			a.forEach( ( x, n ) => {
				pairs.push( [ x, b[ n ] ] );
				left.splice( left.indexOf( x ), 1 );
				right.splice( right.indexOf( b[ n ] ), 1 );
			} );
		}
	}
	return pairs;
}

// Pairs what is left of a kind by what it is: the same picture, icon drawing or name, then (boxes) the same paired things inside.
function pairWhat( kind, left, right, inside, beside ) {
	const pairs = [];
	const take = ( test ) => {
		for ( let i = 0; i < left.length; i++ ) {
			const fit = right.map( ( c, j ) => [ test( left[ i ], c ), j ] ).filter( ( [ s ] ) => s > 0 ).sort( ( a, b ) => b[ 0 ] - a[ 0 ] )[ 0 ];
			if ( fit ) {
				pairs.push( [ left.splice( i--, 1 )[ 0 ], right.splice( fit[ 1 ], 1 )[ 0 ] ] );
			}
		}
	};
	const here = ( d, c ) => d.region === c.region;
	if ( 'box' === kind || 'sliding row' === kind ) {
		take( ( d, c ) => {
			const [ a, b ] = [ inside.draft( d ), inside.clone( c ) ];
			const both = a.filter( ( x ) => b.includes( x ) ).length;
			const share = both / Math.max( a.length + b.length - both, 1 );
			return both && share >= 0.6 ? share + Math.min( area( d ), area( c ) ) / Math.max( area( d ), area( c ) ) * 0.1 : 0;
		} );
	} else {
		take( ( d, c ) => ( here( d, c ) && d.sig && c.sig && apart( d.sig, c.sig ) < 0.06 && ( ( d.name && say( d.name ) === say( c.name ) ) || beside( d, c ) ) ? 1 - Math.abs( Math.log( ( d.w + 1 ) / ( c.w + 1 ) ) ) / 100 : 0 ) );
		'icon' !== kind && take( ( d, c ) => ( here( d, c ) && d.name && say( d.name ) === say( c.name ) ? 1 : 0 ) );
	}
	return pairs;
}

// A box whose only paint is one line, along its top or bottom edge or filling it (at most 4px tall), as that line; null for any other box.
const ruled = ( i ) => {
	if ( 'box' !== i.kind || i.picture || ( i.shadow ?? 'none' ) !== 'none' ) {
		return null;
	}
	const sides = ( i.border ?? '' ).split( ' / ' );
	const drawn = sides.filter( ( s ) => s && '0' !== s );
	const line = /^([\d.]+) (\w+) (.+)$/.exec( drawn[ 0 ] ?? '' );
	if ( 1 === drawn.length && line && ( '0' !== sides[ 0 ] || '0' !== sides[ 2 ] ) ) {
		const h = +line[ 1 ];
		return { ...i, name: '', y: '0' !== sides[ 0 ] ? i.y : i.y + i.h - h, h, ground: line[ 3 ], border: 'solid' === line[ 2 ] ? '0 / 0 / 0 / 0' : line[ 2 ], corners: '0 0 0 0' };
	}
	return ! drawn.length && i.h <= 4 && i.w > 20 ? i : null;
};

// The letters of a reference the site gives out ("ORD-10452"), or undefined for any other words.
const codeOf = ( i ) => /^(\p{L}{1,6}[-#])\d+$/u.exec( i.name.trim() )?.[ 1 ].toLowerCase();

// A part one side marks as a dialog and the other writes straight into the page (a filter panel that stands beside the goods) is one part: where only
// one side has a dialog at all, and at least half of its words (counts aside) stand at the same distance from the left on the other side, what stands in that place
// there is that dialog too, so the panel is compared with the panel and never with the goods beside it.
function samePart( draft, clone ) {
	for ( const [ one, other ] of [ [ draft, clone ], [ clone, draft ] ] ) {
		const panel = one.items.filter( ( i ) => 'dialog' === i.region );
		const said = panel.filter( ( i ) => 'words' === i.kind && /\p{L}/u.test( i.name ) );
		if ( ! said.length || other.items.some( ( i ) => 'dialog' === i.region ) ) {
			continue;
		}
		const same = said.flatMap( ( i ) => {
			const o = other.items.find( ( x ) => 'words' === x.kind && say( x.name ) === say( i.name ) && near( x.x, i.x, 4 ) );
			return o ? [ [ i, o ] ] : [];
		} );
		if ( same.length < said.length / 2 ) {
			continue;
		}
		const [ x, end ] = [ Math.min( ...panel.map( ( i ) => i.x ) ), Math.max( ...panel.map( ( i ) => i.x + i.w ) ) ];
		const above = Math.min( ...same.map( ( p ) => p[ 0 ].y ) ) - Math.min( ...panel.map( ( i ) => i.y ) );
		const below = Math.max( ...panel.map( ( i ) => i.y + i.h ) ) - Math.max( ...same.map( ( p ) => p[ 0 ].y ) );
		const [ y, foot ] = [ Math.min( ...same.map( ( p ) => p[ 1 ].y ) ) - above, Math.max( ...same.map( ( p ) => p[ 1 ].y ) ) + below ];
		other.items.filter( ( o ) => o.region === same[ 0 ][ 1 ].region && o.x >= x - 4 && o.x + o.w <= end + 4 && ( o.rolls || ( o.y >= y - 4 && o.y + o.h <= foot + 4 ) ) ).forEach( ( o ) => {
			o.region = 'dialog';
		} );
	}
}

// Every pair of the two readings, what only one side draws, and what neither a glance nor scrolling shows on one side or both (`out`: words, and
// the cards, pictures and icons no words out of sight say already).
export function pairReadings( draft, clone ) {
	samePart( draft, clone );
	const worded = ( i ) => /^(field|words)$/.test( i.kind );
	const unseenIn = ( r ) => r.items.filter( ( i ) => worded( i ) && 'all' === i.cut && ! i.kept && i.name );
	const bare = ( i ) => say( i.name ).replace( /[^\p{L}\p{N}\p{Sc}]/gu, '' );
	const outside = [ draft, clone ].map( ( r ) => unseenIn( r ).map( bare ).filter( Boolean ) );
	// Words a visitor scrolls to on one side and only the page's own script brings into view on the other cannot be compared here.
	const split = ( i, other ) => i.away && worded( i ) && outside[ other ].some( ( w ) => w === bare( i ) || ! bare( i ) || ( bare( i ).length > 3 && w.includes( bare( i ) ) ) || ( w.length > 3 && bare( i ).includes( w ) ) );
	const shown = ( r, other ) => wholePrices( r.items.filter( ( i ) => ! ( worded( i ) && 'all' === i.cut ) && ! split( i, other ) ) );
	const [ D0, C0 ] = [ shown( draft, 1 ), shown( clone, 0 ) ];
	const texts = outside.flat();
	const unsaid = ( i ) => ! worded( i ) && ! ( bare( i ) && texts.some( ( w ) => bare( i ).includes( w ) || w.includes( bare( i ) ) ) );
	const things = [ draft, clone ].flatMap( ( r ) => r.items.filter( ( i ) => 'all' === i.cut && ! i.kept && i.w * i.h > 0 && unsaid( i ) ) );
	const out = [ ...new Set( [ ...unseenIn( draft ), ...unseenIn( clone ) ].map( ( i ) => i.name ) ), ...new Set( things.map( thingOf ) ) ];
	const [ D, C ] = [ wholeLines( D0, C0 ), wholeLines( C0, D0 ) ];
	const of = ( list, kind ) => list.filter( ( i ) => kind === i.kind );
	const words = unstray( pairAlike( of( D, 'words' ), of( C, 'words' ) ) );
	const drift = driftOf( words.pairs );
	// Words that say something else in the same place are one pair, whose words differ, where they are written in much the same way.
	const said = pairPlaces( words.left, words.right, drift );
	const shares = ( d, c ) => say( d.name ).split( ' ' ).some( ( w ) => w.length > 2 && say( c.name ).split( ' ' ).includes( w ) );
	// A price and a plain number never are.
	const priced = ( i ) => ( /^[\p{Sc}\d.,\s]+$/u.test( i.name ) ? /\p{Sc}/u.test( i.name ) : null );
	const alike = ( [ d, c ] ) => ! [ d, c ].map( priced ).every( ( v, n, all ) => null !== v && v !== all[ 1 - n ] ) && near( parseFloat( d.size ), parseFloat( c.size ), 4 ) && [ 'size', 'weight', 'font', 'colour' ].filter( ( p ) => ! reads( p, d[ p ], c[ p ] ) ).length < ( shares( d, c ) ? 2 : 1 );
	// A reference the site gave out (letters, then a number) is another one on each side: the same thing, however it is written.
	const code = codeOf;
	const given = words.left.map( ( d ) => [ d, words.right.filter( ( c ) => code( d ) && code( c ) === code( d ) && c.region === d.region ) ] ).filter( ( [ d, c ] ) => 1 === c.length && 1 === words.left.filter( ( o ) => code( o ) === code( d ) ).length ).map( ( [ d, c ] ) => [ d, c[ 0 ] ] );
	const other = [ ...given, ...said.pairs.filter( ( p ) => alike( p ) && ! given.some( ( g ) => g[ 0 ] === p[ 0 ] || g[ 1 ] === p[ 1 ] ) ) ];
	const lone = ( list, side ) => list.filter( ( i ) => ! other.some( ( p ) => p[ side ] === i ) );
	const pairs = [ ...words.pairs, ...other ];
	const left = lone( words.left, 0 );
	const right = lone( words.right, 1 );
	// The same words cut up differently (a link or a break inside a sentence) are no difference.
	const pieces = [];
	const joined = ( list, all, by, side ) => list.filter( ( i ) => {
		const whole = say( i.name ).length > 2 && all.find( ( o ) => o.region === i.region && say( o.name ).length > say( i.name ).length && say( o.name ).includes( say( i.name ) ) && Math.abs( o.y - i.y - by( i ) ) < 60 );
		whole && pieces.push( side ? [ whole, i ] : [ i, whole ] );
		return ! whole;
	} );
	const only = { draft: joined( left, of( C, 'words' ), drift, 0 ), clone: joined( right, of( D, 'words' ), ( i ) => -drift( i ), 1 ) };
	const index = new Map( pairs.flatMap( ( p, n ) => [ [ p[ 0 ], n ], [ p[ 1 ], n ] ] ) );
	const stands = standsAt( pairs, 0 );
	const back = standsAt( pairs, 1 );
	const placed = ( from, to, more ) => {
		const seen = new Map( from.map( ( d ) => [ { ...d, ...stands( d ) }, d ] ) );
		const p = pairPlaces( [ ...seen.keys() ], to, () => 0, more && ( ( d, c ) => more( seen.get( d ), c ) ) );
		return { pairs: p.pairs.map( ( [ d, c ] ) => [ seen.get( d ), c ] ), left: p.left.map( ( d ) => seen.get( d ) ), right: p.right };
	};
	// Beside the same words: a picture without a name is the same one only there.
	const around = ( i, side ) => pairs.map( ( p, n ) => [ n, p[ side ] ] ).filter( ( [ , w ] ) => 'words' === w.kind ).map( ( [ n, w ] ) => [ n, edges( w, i ) ] ).sort( ( a, b ) => a[ 1 ] - b[ 1 ] ).slice( 0, 3 ).map( ( [ n ] ) => n );
	const beside = ( d, c ) => {
		const b = around( c, 1 );
		return around( d, 0 ).filter( ( n ) => b.includes( n ) ).length > 1;
	};
	const within = ( list ) => ( b ) => list.filter( ( i ) => i !== b && index.has( i ) && holds( b, i ) ).map( ( i ) => index.get( i ) );
	const share = ( a, b ) => a.filter( ( x ) => b.includes( x ) ).length / Math.max( new Set( [ ...a, ...b ] ).size, 1 );
	const kept0 = new Map();
	const held = ( b, list ) => kept0.get( b ) ?? kept0.set( b, within( list )( b ) ).get( b );
	for ( const kind of KINDS ) {
		const [ from, to ] = [ of( D, kind ), of( C, kind ) ];
		const first = 'box' === kind ? [ ...pairPaint( from, to, stands ), ...pairLine( from, to, drift ) ] : [];
		// Of two boxes in about one place (a card and the picture area in it), the one that holds the same things.
		const p = placed( from, to, 'box' === kind ? ( d, c ) => ( held( d, D ).length || held( c, C ).length ? share( held( d, D ), held( c, C ) ) : 0 ) : null );
		// Two boxes in one place that hold other things are two boxes.
		const strangers = 'box' !== kind ? [] : p.pairs.filter( ( [ d, c ] ) => {
			const [ a, b ] = [ held( d, D ), held( c, C ) ];
			return a.length && b.length ? ! a.some( ( x ) => b.includes( x ) ) || ( share( a, b ) < 0.5 && ( to.some( ( o ) => share( a, held( o, C ) ) >= 0.8 ) || from.some( ( o ) => share( held( o, D ), b ) >= 0.8 ) ) ) : ( a.length || b.length ) && plain( d.name ) !== plain( c.name );
		} );
		p.pairs = [ ...first, ...p.pairs.filter( ( q ) => ! strangers.includes( q ) ) ];
		p.left.push( ...strangers.map( ( q ) => q[ 0 ] ) );
		p.right.push( ...strangers.map( ( q ) => q[ 1 ] ) );
		const more = pairWhat( kind, p.left, p.right, { draft: within( D ), clone: within( C ) }, beside );
		for ( const q of [ ...p.pairs, ...more ] ) {
			index.set( q[ 0 ], pairs.length ).set( q[ 1 ], pairs.length );
			pairs.push( q );
		}
		only.draft.push( ...p.left );
		only.clone.push( ...p.right );
	}
	// A thing with no words that stands at the same place in the same box on both sides, in the same size, is one thing, however it is painted.
	const boxed = pairs.filter( ( p ) => 'box' === p[ 0 ].kind && 'box' === p[ 1 ].kind ).sort( ( a, b ) => area( a[ 0 ] ) - area( b[ 0 ] ) );
	for ( const d of only.draft.filter( ( i ) => ! worded( i ) && ! bare( i ) ) ) {
		const home = boxed.find( ( p ) => area( p[ 0 ] ) > area( d ) && holds( p[ 0 ], d ) );
		const place = ( i, b ) => [ i.x - b.x, i.y + i.h / 2 - b.y - b.h / 2 ];
		const c = home && only.clone.find( ( o ) => o.kind === d.kind && ! bare( o ) && near( o.w, d.w, 2 ) && near( o.h, d.h, 2 ) && holds( home[ 1 ], o ) && place( o, home[ 1 ] ).every( ( v, k ) => near( v, place( d, home[ 0 ] )[ k ], 2 ) ) );
		if ( c ) {
			pairs.push( [ d, c ] );
			only.draft.splice( only.draft.indexOf( d ), 1 );
			only.clone.splice( only.clone.indexOf( c ), 1 );
		}
	}
	// What is still alone on both sides with the same words, kind and size is one thing, wherever the readings put it: as many on each side, taken in
	// reading order. Things with no words must also be painted alike and stand near the same words.
	// Two boxes of one size in one place are one box, whatever each holds.
	const one = ( d, c ) => 'box' === d.kind && near( stands( d ).x, c.x, 2 ) && near( stands( d ).y, c.y, 2 );
	const twin = ( d, c ) => d.kind === c.kind && d.region === c.region && near( d.w, c.w, 1 ) && near( d.h, c.h, 1 ) && ( bare( d ) ? bare( d ) === bare( c ) || one( d, c ) : ! bare( c ) && [ 'ground', 'border', 'picture', 'src' ].every( ( p ) => solid( d[ p ] ?? '' ) === solid( c[ p ] ?? '' ) ) && beside( d, c ) );
	for ( const d of [ ...only.draft ] ) {
		const all = [ only.draft.filter( ( o ) => twin( o, d ) || o === d ), only.clone.filter( ( c ) => twin( d, c ) ) ];
		if ( only.draft.includes( d ) && all[ 0 ].length === all[ 1 ].length ) {
			const [ from, to ] = all.map( ( l ) => l.sort( ( a, b ) => a.y - b.y || a.x - b.x ) );
			from.forEach( ( o, n ) => {
				pairs.push( [ o, to[ n ] ] );
				only.draft.splice( only.draft.indexOf( o ), 1 );
				only.clone.splice( only.clone.indexOf( to[ n ] ), 1 );
			} );
		}
	}
	// A line ruled as one edge of a box with no other paint, and one drawn as a thin box, are one line where they stand at the same height.
	for ( const d of only.draft.filter( ruled ) ) {
		const [ a, at ] = [ ruled( d ), stands( d ) ];
		const c = only.clone.find( ( o ) => ruled( o ) && near( o.x, at.x, 2 ) && near( o.w, d.w, 2 ) && near( ruled( o ).y, a.y - d.y + at.y, 2 ) );
		if ( c ) {
			pairs.push( [ a, ruled( c ) ] );
			only.draft.splice( only.draft.indexOf( d ), 1 );
			only.clone.splice( only.clone.indexOf( c ), 1 );
		}
	}
	// A picture file on one side and a drawing on the other, in the same place.
	for ( const [ a, b ] of [ [ 'picture', 'icon' ], [ 'icon', 'picture' ] ] ) {
		for ( const q of placed( of( only.draft, a ), of( only.clone, b ) ).pairs ) {
			pairs.push( q );
			only.draft.splice( only.draft.indexOf( q[ 0 ] ), 1 );
			only.clone.splice( only.clone.indexOf( q[ 1 ] ), 1 );
		}
	}
	// A small sign one side draws as a picture and the other with a box's edges (a tick, a dot), in the same place, is one sign.
	const signs = [];
	for ( const [ from, to, turn ] of [ [ only.draft, only.clone, false ], [ only.clone, only.draft, true ] ] ) {
		for ( const i of from.filter( ( x ) => 'icon' === x.kind && x.w < 40 && x.h < 40 ) ) {
			const at = ( turn ? back : stands )( i );
			const edged = to.find( ( o ) => 'box' === o.kind && ! o.name && o.w < 40 && o.h < 40 && Math.hypot( o.x + o.w / 2 - at.x - i.w / 2, o.y + o.h / 2 - at.y - i.h / 2 ) < 8 );
			if ( edged ) {
				signs.push( turn ? [ edged, i ] : [ i, edged ] );
				from.splice( from.indexOf( i ), 1 );
				to.splice( to.indexOf( edged ), 1 );
			}
		}
	}
	// A sign one side writes and the other draws, in the same place. A bracket is part of the words, never a sign.
	const marks = [];
	for ( const [ from, to, turn ] of [ [ only.draft, only.clone, false ], [ only.clone, only.draft, true ] ] ) {
		for ( const w of from.filter( ( i ) => isMark( i ) && ! /[\p{Ps}\p{Pe}]/u.test( i.name ) ) ) {
			const at = ( turn ? back : stands )( w );
			const drawn = to.filter( ( i ) => 'icon' === i.kind && Math.abs( i.x + i.w / 2 - at.x - w.w / 2 ) < 16 && Math.abs( i.y + i.h / 2 - at.y - w.h / 2 ) < 16 );
			// Two drawings laid over one another, one of them shown at a time, are one sign.
			if ( drawn.length ) {
				marks.push( turn ? [ drawn[ 0 ], w ] : [ w, drawn[ 0 ] ] );
				from.splice( from.indexOf( w ), 1 );
				drawn.forEach( ( i ) => to.splice( to.indexOf( i ), 1 ) );
			}
		}
	}
	// A row of stars written as words on one side and drawn as one icon after another on the other.
	for ( const [ from, to, turn ] of [ [ only.draft, only.clone, false ], [ only.clone, only.draft, true ] ] ) {
		const rows = from.filter( ( i ) => 'words' === i.kind && /^[★☆]{2,}$/.test( i.name.trim() ) );
		// Rows laid over one another (grey stars under gold ones) are one row, the top one.
		const under = rows.filter( ( i, n ) => rows.some( ( o, m ) => m > n && near( o.x, i.x, 2 ) && near( o.y, i.y, 2 ) && near( o.w, i.w, 2 ) ) );
		under.forEach( ( i ) => from.splice( from.indexOf( i ), 1 ) );
		for ( const w of rows.filter( ( i ) => ! under.includes( i ) ) ) {
			const at = ( turn ? back : stands )( w );
			const drawn = to.filter( ( i ) => 'icon' === i.kind && i.x > at.x - 12 && i.x < at.x + w.w + 12 && Math.abs( i.y + i.h / 2 - at.y - w.h / 2 ) < 16 );
			if ( drawn.length >= Math.min( 3, w.name.trim().length ) ) {
				const x = Math.min( ...drawn.map( ( i ) => i.x ) );
				const y = Math.min( ...drawn.map( ( i ) => i.y ) );
				const row = { ...drawn[ 0 ], x, y, w: Math.max( ...drawn.map( ( i ) => i.x + i.w ) ) - x, h: Math.max( ...drawn.map( ( i ) => i.y + i.h ) ) - y, name: w.name, row: true };
				marks.push( turn ? [ row, { ...w, row: true } ] : [ { ...w, row: true }, row ] );
				from.splice( from.indexOf( w ), 1 );
				drawn.forEach( ( i ) => to.splice( to.indexOf( i ), 1 ) );
			}
		}
	}
	// A row that slides is read by its scroll bar's reach. The same row on both sides is known by most of what lies along it, in view or not; one the
	// other side slides by moving its cards (they are out of sight or past the edge there too) has no reach to read, so it is not missing.
	const along = ( row, r ) => new Set( r.items.filter( ( i ) => 'words' === i.kind && bare( i ) && i.y >= row.y - 1 && i.y + i.h <= row.y + row.h + 1 ).map( bare ) );
	const past = ( row, r ) => r.items.filter( ( i ) => 'words' === i.kind && bare( i ).length > 2 && i.y >= row.y - 1 && i.y + i.h <= row.y + row.h + 1 && ( i.x >= row.x + row.w || i.x + i.w <= row.x ) );
	const rowsOf = ( list ) => list.filter( ( i ) => 'sliding row' === i.kind );
	for ( const d of rowsOf( only.draft ) ) {
		const c = rowsOf( only.clone ).find( ( o ) => share( [ ...along( d, draft ) ], [ ...along( o, clone ) ] ) >= 0.6 );
		if ( c ) {
			pairs.push( [ d, c ] );
			only.draft.splice( only.draft.indexOf( d ), 1 );
			only.clone.splice( only.clone.indexOf( c ), 1 );
		}
	}
	for ( const [ list, mine, other, width ] of [ [ only.draft, draft, clone, clone.screen?.[ 0 ] ], [ only.clone, clone, draft, draft.screen?.[ 0 ] ] ] ) {
		for ( const row of rowsOf( list ) ) {
			const beyond = past( row, mine ).map( ( i ) => other.items.filter( ( o ) => 'words' === o.kind && bare( o ) === bare( i ) ) ).filter( ( same ) => same.length );
			const unseen = beyond.filter( ( same ) => same.every( ( o ) => 'all' === o.cut || o.away || o.x + o.w <= 0 || o.x >= ( width ?? Infinity ) ) );
			unseen.length && unseen.length >= beyond.length / 2 && list.splice( list.indexOf( row ), 1 );
		}
	}
	// The same goes for a card, picture or icon a visitor scrolls to, where the other side keeps things of that kind out of sight in that part.
	const hidden = [ clone, draft ].map( ( r ) => new Set( r.items.filter( ( i ) => 'all' === i.cut && ! i.kept ).map( ( i ) => `${ i.kind }|${ i.region }` ) ) );
	// Which of a row's things are in view as it steps along depends on the moment, wherever the row moves on both sides or shows the same words on both.
	const facing = [ clone, draft ].map( ( o ) => o.items );
	[ only.draft, only.clone ].forEach( ( list, side ) => list.filter( ( i ) => i.moving && facing[ side ].some( ( o ) => o.kind === i.kind && o.region === i.region && ( o.moving || ( worded( i ) && bare( o ) === bare( i ) ) ) ) ).forEach( ( i ) => list.splice( list.indexOf( i ), 1 ) ) );
	// A band that says the same words again and again along one line on both sides runs round: which copy is in view depends on the moment, so words
	// one side shows are not missing while the other's band holds them out of sight (`out` names them).
	const rounds = ( i, r ) => r.items.filter( ( o ) => 'words' === o.kind && o.region === i.region && bare( o ) === bare( i ) && near( o.w, i.w, 3 ) ).some( ( o, n, all ) => all.some( ( x ) => x !== o && near( x.y, o.y, 2 ) && Math.abs( x.x - o.x ) > o.w ) );
	// The mark drawn right beside such words goes with them.
	[ only.draft, only.clone ].forEach( ( list, side ) => list.filter( ( i ) => 'words' === i.kind && bare( i ) && outside[ side ? 0 : 1 ].includes( bare( i ) ) && rounds( i, draft ) && rounds( i, clone ) ).forEach( ( i ) => {
		list.filter( ( o ) => o === i || ( ! worded( o ) && ! bare( o ) && o.region === i.region && o.h <= NEXT && over( o, i, 'y' ) > PX_TOL && edges( o, i ) <= NEXT ) ).forEach( ( o ) => list.splice( list.indexOf( o ), 1 ) );
	} ) );
	[ only.draft, only.clone ].forEach( ( list, side ) => list.filter( ( i ) => i.away && ! worded( i ) && hidden[ side ].has( `${ i.kind }|${ i.region }` ) ).forEach( ( i ) => {
		list.splice( list.indexOf( i ), 1 );
		unsaid( i ) && ! out.includes( thingOf( i ) ) && out.push( thingOf( i ) );
	} ) );
	// What the other side still held see-through when it was read (`unread`: the words of each such part) was not read there, so nothing says it is
	// missing: neither its words nor the card, picture or icon that stands with them.
	const unread = { draft: [], clone: [] };
	for ( const [ side, list, dim ] of [ [ 'clone', only.draft, clone.unread ], [ 'draft', only.clone, draft.unread ] ] ) {
		for ( const part of dim ?? [] ) {
			const texts = part.map( ( name ) => bare( { name } ) );
			const said = list.filter( ( i ) => worded( i ) && bare( i ) && texts.some( ( t ) => t === bare( i ) || ( bare( i ).length > 3 && t.includes( bare( i ) ) ) ) );
			if ( said.length ) {
				const [ x, y ] = [ Math.min( ...said.map( ( i ) => i.x ) ) - 40, Math.min( ...said.map( ( i ) => i.y ) ) - 40 ];
				const about = { x, y, w: Math.max( ...said.map( ( i ) => i.x + i.w ) ) + 40 - x, h: Math.max( ...said.map( ( i ) => i.y + i.h ) ) + 40 - y };
				const beside = list.filter( ( i ) => ! worded( i ) && over( i, about, 'x' ) > 0 && over( i, about, 'y' ) > 0 );
				[ ...said, ...beside ].forEach( ( i ) => list.splice( list.indexOf( i ), 1 ) );
				unread[ side ].push( ...said.map( ( i ) => i.name ) );
			}
		}
	}
	return { pairs, marks, signs, pieces, only, words: words.pairs.length, out, unread };
}

// The lowest row of small marks whose place is only estimated (a slider's dots) between the thing above (`before`; `top`: its foot on each side)
// and a node. A row clear of both stands between them only where it is the last thing over the node and what comes under the node (`after`) lies across
// the two (dots in the middle of the page over a short heading at its edge). Any other belongs to another column.
function marksOver( n, before, after, pairs, top ) {
	const last = ( i, s ) => !! after && over( i, after[ s ], 'x' ) > PX_TOL && ! pairs.some( ( p ) => {
		const o = p[ 'd' === s ? 0 : 1 ];
		return ! o.roughly && ! holds( o, n[ s ] ) && ( ( over( o, i, 'x' ) > PX_TOL && over( o, n[ s ], 'y' ) > PX_TOL ) || ( o.y + o.h > i.y + i.h + 3 && o.y + o.h <= n[ s ].y + 1 ) );
	} );
	const facing = ( i, s ) => ! before || [ n, before ].some( ( m ) => over( i, m[ s ], 'x' ) > PX_TOL ) || last( i, s );
	const marks = pairs.filter( ( [ d, c ] ) => ( d.roughly || c.roughly ) && d.y > top[ 0 ] - 1 && c.y > top[ 1 ] - 1 && d.y + d.h < n.d.y + 1 && c.y + c.h < n.c.y + 1 && facing( d, 'd' ) && facing( c, 'c' ) );
	const low = marks.sort( ( a, b ) => b[ 0 ].y + b[ 0 ].h - a[ 0 ].y - a[ 0 ].h || a[ 0 ].x - b[ 0 ].x )[ 0 ];
	return low && marks.filter( ( [ d, c ] ) => near( d.y, low[ 0 ].y, 1 ) && near( c.y, low[ 1 ].y, 1 ) ).length > 1 ? low : null;
}

// The regions in which a panel stands scrolled on either side: a thing that rolls with it has gone over its top.
const scrolledIn = ( ...sides ) => new Set( sides.flatMap( ( { items } ) => {
	const rolling = items.filter( ( i ) => i.rolls && 'all' !== i.cut );
	const showing = rolling.filter( ( i ) => ! i.away );
	return rolling.filter( ( i ) => i.away && showing.some( ( o ) => o.region === i.region && over( o, i, 'x' ) > PX_TOL && o.y > i.y + i.h - 1 ) ).map( ( i ) => i.region );
} ) );

// The layout of the paired things: each with its box, and what stands before and after it in that box on each axis. `agreed`: the things on one
// side only that a ruling leaves out; a space that holds nothing else of one side keeps them (`left`).
function layout( pairs, only, agreed, draft, clone ) {
	const rolled = scrolledIn( draft, clone );
	const fixed = ( [ d, c ] ) => ( d.held || c.held ? 'held' : rolled.has( c.region ) && ( d.rolls || c.rolls ) ? `rolls ${ c.region } ${ !! d.rolls } ${ !! c.rolls }` : false );
	const root = { d: draft.root, c: clone.root, root: true, kind: 'page', n: -1 };
	// What rolls in a panel that stands scrolled is measured from the first of it, whatever the panel stands scrolled to.
	const tops = new Map();
	const topOf = ( n ) => {
		if ( ! /^rolls/.test( n.fixed ) ) {
			return root;
		}
		return tops.get( n.fixed ) ?? tops.set( n.fixed, { root: true, kind: 'page', n: -1, ...Object.fromEntries( [ 'd', 'c' ].map( ( s ) => {
			const mates = nodes.filter( ( m ) => m.fixed === n.fixed );
			const y = Math.min( ...mates.map( ( m ) => m[ s ].y ) );
			return [ s, { ...root[ s ], y, h: Math.max( ...mates.map( ( m ) => m[ s ].y + m[ s ].h ) ) - y } ];
		} ) ) } ).get( n.fixed );
	};
	const nodes = pairs.filter( ( [ d, c ] ) => ! d.roughly && ! c.roughly && ! d.moving && ! c.moving && 'all' !== d.cut && 'all' !== c.cut )
		.map( ( p, n ) => ( { n, pair: p, kind: p[ 0 ].kind, d: lined( p[ 0 ] ), c: lined( p[ 1 ] ), fixed: fixed( p ) } ) );
	const boxes = nodes.filter( ( n ) => /^(box|field|picture)$/.test( n.kind ) ).sort( ( a, b ) => area( a.d ) - area( b.d ) );
	for ( const n of nodes ) {
		n.in = boxes.find( ( b ) => b !== n && b.fixed === n.fixed && area( b.d ) > area( n.d ) && holds( b.d, n.pair[ 0 ] ) && holds( b.c, n.pair[ 1 ] ) ) ?? topOf( n );
	}
	const groups = new Map();
	nodes.forEach( ( n ) => groups.set( n.in, [ ...( groups.get( n.in ) ?? [] ), n ] ) );
	const seenOf = ( list ) => ( { d: list.draft.filter( ( i ) => ! i.roughly && 'all' !== i.cut ), c: list.clone.filter( ( i ) => ! i.roughly && 'all' !== i.cut ) } );
	const [ lonely, ruled1 ] = [ seenOf( only ), seenOf( agreed ) ];
	for ( const [ box, kids ] of groups ) {
		kids.sort( ( a, b ) => a.d.y - b.d.y || a.d.x - b.d.x );
		for ( const n of kids ) {
			n.order = kids.indexOf( n );
			for ( const [ k, [ at, size ] ] of Object.entries( AXES ) ) {
				const cross = 'y' === k ? 'x' : 'y';
				const end = ( i ) => i[ at ] + i[ size ];
				const facing = kids.filter( ( m ) => m !== n && m.fixed === n.fixed && over( m.d, n.d, cross ) > PX_TOL && over( m.c, n.c, cross ) > PX_TOL );
				const before = facing.filter( ( m ) => end( m.d ) <= n.d[ at ] + 1 && end( m.c ) <= n.c[ at ] + Math.max( 1, n.c[ size ] / 2 ) ).sort( ( a, b ) => end( b.d ) - end( a.d ) )[ 0 ] ?? null;
				const after = facing.filter( ( m ) => m.d[ at ] >= end( n.d ) - 1 && m.c[ at ] >= end( n.c ) - Math.max( 1, m.c[ size ] / 2 ) ).sort( ( a, b ) => a.d[ at ] - b.d[ at ] )[ 0 ] ?? null;
				// Down the page a space is counted to the line boxes and to the letters: where either is as drawn, the space is.
				const either = ( f ) => {
					const [ a, b ] = [ [ f( 'd', lay ), f( 'c', lay ) ], [ f( 'd', raw ), f( 'c', raw ) ] ];
					return near( ...b ) && ! near( ...a ) ? b : a;
				};
				const lay = ( m, s ) => m[ s ];
				const raw = ( m, s ) => ( m.pair ? m.pair[ 'd' === s ? 0 : 1 ] : m[ s ] );
				const lead = either( ( s, on ) => on( n, s )[ at ] - ( before ? end( on( before, s ) ) : box[ s ][ at ] ) );
				const trail = either( ( s, on ) => ( after ? on( after, s )[ at ] : end( box[ s ] ) ) - end( on( n, s ) ) );
				// Something only one side draws stands in the space: the space is that thing's.
				const between = ( list, s, from, to ) => list[ s ].filter( ( i ) => holds( box[ s ], i ) && over( i, n[ s ], cross ) > PX_TOL && i[ at ] + i[ size ] / 2 > from && i[ at ] + i[ size ] / 2 < to );
				const inFront = ( list ) => [ 'd', 'c' ].map( ( s ) => between( list, s, before ? end( before[ s ] ) : box[ s ][ at ], n[ s ][ at ] ) );
				const behind = ( list ) => [ 'd', 'c' ].some( ( s ) => between( list, s, end( n[ s ] ), after ? after[ s ][ at ] : end( box[ s ] ) ).length );
				const [ alone, left ] = [ inFront( lonely ), inFront( ruled1 ) ];
				// How far from the thing the nearest of them ends.
				const free = Math.min( ...[ ...alone, ...left ].flatMap( ( list, j ) => list.map( ( i ) => n[ 'dc'[ j % 2 ] ][ at ] - end( i ) ) ) );
				// What they take up of the space, on each side.
				const from = ( s ) => ( before ? end( before[ s ] ) : box[ s ][ at ] );
				// A long space with other things in it says nothing about the two things at its ends.
				// So does one longer than the window (what a part held in place while the page rolls stands in), and one that says a thing lies far over its neighbour.
				// Where a row of marks stands in it, the space is counted from their foot: what ends above them says nothing about it.
				const marks = 'y' === k && Math.max( ...lead ) > FAR ? marksOver( n, before, after, pairs, [ n.d.y - lead[ 0 ], n.c.y - lead[ 1 ] ] ) : null;
				const start = ( s ) => ( marks ? Math.max( from( s ), end( marks[ 'd' === s ? 0 : 1 ] ) ) : from( s ) );
				const long = marks ? [ 'd', 'c' ].map( ( s ) => n[ s ][ at ] - start( s ) ) : lead;
				const crossed = ( 'y' === k && Math.min( ...lead ) > ( draft.screen?.[ 1 ] ?? 900 ) ) || ( Math.min( ...lead ) < -NEXT && Math.abs( lead[ 1 ] - lead[ 0 ] ) > FAR ) || Math.max( ...long ) > FAR && [ draft, clone ].some( ( r, j ) => r.items.some( ( i ) => {
					const [ s, own ] = [ 'dc'[ j ], n.pair?.[ j ] ];
					return i !== own && ! i.roughly && ! i.held === ! own.held && 'all' !== i.cut && over( i, n[ s ], cross ) > PX_TOL && end( i ) > start( s ) + 3 && end( i ) <= n[ s ][ at ] + 1 && ! holds( i, own ) && ( ! box.pair || holds( box.pair[ j ], i ) );
				} ) );
				const taken = [ 0, 1 ].map( ( j ) => Math.max( 0, ...[ alone[ j ], left[ j ] ].flat().map( ( i ) => Math.min( end( i ), n[ 'dc'[ j ] ][ at ] ) - Math.max( i[ at ], from( 'dc'[ j ] ) ) ) ) );
				// The space from the marks' foot, where it changed, is the one the node has; what is over the marks is named by itself.
				const under = marks && Math.abs( long[ 1 ] - long[ 0 ] ) > TOL ? marks : null;
				const top = under ? under.map( ( i, j ) => i.y - from( 'dc'[ j ] ) ) : null;
				n[ k ] = { before, after, lead: under ? long : lead, under, top: top && Math.abs( top[ 1 ] - top[ 0 ] ) > TOL ? top : null, trail, grew: n.c[ size ] - n.d[ size ], gap: Number.isFinite( free ), free, taken, crossed, left: alone.flat().length ? null : left, gapAfter: behind( lonely ) || behind( ruled1 ) };
			}
		}
	}
	return { nodes, groups, root };
}

const off = ( [ d, c ] ) => c - d;
const kept = ( v ) => Math.abs( off( v ) ) <= TOL;

// Whether every space from the thing on to its box's start (or end) is what the draft has.
function chained( n, k, way ) {
	for ( let x = n, i = 0; x && i < 400; x = x[ k ][ way ], i++ ) {
		if ( ! kept( x[ k ][ 'before' === way ? 'lead' : 'trail' ] ) ) {
			return false;
		}
	}
	return true;
}
const lastOf = ( n, k ) => {
	let x = n;
	for ( let i = 0; x[ k ].after && i < 400; i++ ) {
		if ( ! kept( x[ k ].trail ) ) {
			return null;
		}
		x = x[ k ].after;
	}
	return x;
};

// Whether the box is given its width from outside: it keeps both spaces round it. A height is given only by a neighbour (`twins`): a page or a
// box that is taller with every space round it kept is taller because of something in it.
const filled = ( box, k ) => 'x' === k && ( !! box.root || ( chained( box, k, 'before' ) && chained( box, k, 'after' ) ) );
const twins = ( box, kids ) => ( box.root ? [] : ( kids.get( box.in ) ?? [] ).filter( ( m ) => m !== box && near( m.d.h, box.d.h, 1.5 ) && near( m.c.h, box.c.h, 1.5 ) && near( m.d.y, box.d.y, 1.5 ) && near( m.c.y, box.c.y, 1.5 ) ) );

// Whether a box as tall as its neighbours has its height from one of them: one whose own content accounts for the change, or else the one with
// the smallest space in the draft that changed by as much, the others having had room to spare.
function heightFrom( n, kids, only ) {
	const mates = twins( n.in, kids );
	if ( mates.some( ( m ) => ( kids.get( m ) ?? [] ).some( ( x ) => ! near( x.y.grew, 0 ) ) || holdsLone( m, only ) ) ) {
		return ! ( kids.get( n.in ) ?? [] ).some( ( x ) => ! near( x.y.grew, 0 ) );
	}
	const same = mates.flatMap( ( m ) => ( kids.get( m ) ?? [] ).filter( ( x ) => near( off( x.y.lead ), off( n.y.lead ), 1 ) ) );
	return same.some( ( x ) => x.y.lead[ 0 ] < n.y.lead[ 0 ] - PX_TOL || ( near( x.y.lead[ 0 ], n.y.lead[ 0 ], 0.5 ) && x.in.order < n.in.order ) );
}

// Whether what one side alone draws in the space accounts for the change: the space is wider on its side, by at least half of what it takes up.
const explains = ( { lead, taken: [ d, c ] } ) => ( d && c ) || ( off( lead ) < 0 ? d && -off( lead ) >= d / 2 : c && off( lead ) >= c / 2 );

// The heading over the group of choices a thing is one of (the ticks of a filter, or its small buttons, with their words); '' for any other thing.
// A choice further down a list that scrolls is in the group of the ones above it.
export function choiceOf( i, items ) {
	const seat = i.away ? items.filter( ( o ) => ! o.away && o.kind === i.kind && near( o.x, i.x, 2 ) && near( o.h, i.h, 1 ) && o.y < i.y ).sort( ( a, b ) => b.y - a.y )[ 0 ] : i;
	const tick = ( o ) => 'field' === o.kind && !! o.name && o.w <= 24 && o.h <= 24;
	for ( const g of seat ? items.filter( ( o ) => 'box' === o.kind && o.w <= 480 && area( o ) > area( seat ) && holds( o, seat ) ).sort( ( a, b ) => area( a ) - area( b ) ) : [] ) {
		const inIt = items.filter( ( o ) => o !== g && ! o.away && holds( g, o ) );
		const small = inIt.filter( ( o ) => 'box' === o.kind && !! o.name && o.h <= 60 && o.w <= g.w * 0.75 );
		const choices = inIt.filter( ( o ) => tick( o ) || ( small.includes( o ) && small.filter( ( b ) => near( b.h, o.h, 1 ) ).length > 2 ) );
		const head = inIt.filter( ( o ) => 'words' === o.kind ).sort( ( a, b ) => a.y - b.y || a.x - b.x )[ 0 ];
		if ( choices.length > 2 && head && choices.every( ( o ) => o.y >= head.y + head.h - 1 ) ) {
			const mid = seat.y + seat.h / 2;
			return choices.some( ( o ) => o === seat || ( 'words' === seat.kind && mid > o.y && mid < o.y + o.h && seat.h <= o.h + 8 ) ) ? head.name : '';
		}
	}
	return '';
}

// Why a changed space before a thing is not its own; '' when it is.
function spaceOwner( n, k, kids, only ) {
	const [ at, size ] = AXES[ k ];
	const cross = 'y' === k ? 'x' : 'y';
	const me = n[ k ];
	const mates = kids.get( n.in ) ?? [];
	const end = ( i ) => i[ at ] + i[ size ];
	if ( me.crossed ) {
		return 'other things stand in the space';
	}
	if ( me.gap && explains( me ) ) {
		return 'something only one side draws stands in the space';
	}
	// The row above, by its lowest thing.
	const over1 = mates.filter( ( m ) => m !== n && end( m.d ) <= n.d[ at ] + 1 && end( m.c ) <= n.c[ at ] + 1 );
	if ( 'y' === k && over1.length ) {
		const low = ( s ) => Math.max( ...over1.map( ( m ) => end( m[ s ] ) ) );
		if ( near( n.d[ at ] - low( 'd' ), n.c[ at ] - low( 'c' ) ) ) {
			return 'the row above changed';
		}
	}
	// A larger thing beside it that it keeps its line with.
	const bigger = ( m ) => m.d[ size ] > n.d[ size ] + 1 || ( near( m.d[ size ], n.d[ size ], 1 ) && m.order < n.order );
	const lines = [ ( i ) => i[ at ], ( i ) => i[ at ] + i[ size ] / 2, end ];
	const beside = mates.filter( ( m ) => m !== n && over( m.d, n.d, k ) > PX_TOL && over( m.d, n.d, cross ) <= PX_TOL && bigger( m ) );
	if ( beside.some( ( m ) => lines.some( ( f ) => near( f( m.d ) - f( n.d ), f( m.c ) - f( n.c ) ) ) ) ) {
		return 'it keeps its line with a larger neighbour';
	}
	// Several things, one over another, whose middle keeps to the neighbour's middle.
	const stack = 'y' === k ? beside.find( ( m ) => {
		const own = mates.filter( ( o ) => o !== m && over( o.d, n.d, cross ) > PX_TOL && over( o.d, m.d, cross ) <= PX_TOL && over( o.d, m.d, k ) > PX_TOL );
		const mid = ( s ) => ( Math.min( ...own.map( ( o ) => o[ s ][ at ] ) ) + Math.max( ...own.map( ( o ) => end( o[ s ] ) ) ) ) / 2 - m[ s ][ at ] - m[ s ][ size ] / 2;
		// The middle accounts for where the group starts, never for a space between two things of it.
		return own.length > 1 && ! own.includes( me.before ) && near( mid( 'd' ), mid( 'c' ) );
	} ) : null;
	if ( stack ) {
		return 'the group it is in keeps the middle of a neighbour';
	}
	const last = lastOf( n, k );
	if ( last ) {
		const tail = off( last[ k ].trail );
		const boxGrew = n.in.c[ size ] - n.in.d[ size ];
		const sizes = mates.some( ( m ) => ! near( m[ k ].grew, 0 ) );
		if ( Math.abs( tail ) <= TOL ) {
			// Held to the far edge: the box was given another size from outside, or something else in it changed size.
			if ( Math.abs( boxGrew ) > TOL ? filled( n.in, k ) || ( 'y' === k && heightFrom( n, kids, only ) ) : sizes || last[ k ].gapAfter ) {
				return 'it keeps the space to the far edge';
			}
		} else if ( near( tail, off( me.lead ), 1 ) && ( sizes || Math.abs( boxGrew ) > TOL ) ) {
			return 'it keeps the middle of its box';
		}
	}
	return '';
}
// Whether a thing stands after its neighbour on one line on one side and under it on the other because a thing above both, narrower on that
// side, sets how much room the line has: too little for the two of them.
function wrapped( n, mates ) {
	return [ [ 'd', 'c' ], [ 'c', 'd' ] ].some( ( [ one, two ] ) => {
		const first = mates.find( ( m ) => m !== n && over( m[ one ], n[ one ], 'y' ) > Math.min( m[ one ].h, n[ one ].h ) / 2 && m[ one ].x + m[ one ].w <= n[ one ].x + 1 && m[ two ].y + m[ two ].h <= n[ two ].y + 1 && near( n[ two ].x, m[ two ].x, 2 ) );
		return !! first && mates.some( ( m ) => m !== n && m !== first && near( m[ one ].x, first[ one ].x, 2 ) && near( m[ two ].x, first[ two ].x, 2 ) && m[ two ].w < m[ one ].w - TOL && n[ one ].x + n[ one ].w - first[ one ].x > m[ two ].w && n[ one ].x + n[ one ].w <= m[ one ].x + m[ one ].w + 2 );
	} );
}

// Which of the things round a changed space it belongs to, where it is not the lower one's own: a row of small
// marks whose place is only estimated (a slider's dots) stands in it, or the thing above keeps the space inside its own wrapper (`room`, visitor-read.mjs).
function spaceBetween( n, pairs ) {
	if ( n.y.under ) {
		return { pair: n.y.under, below: true, lead: n.y.lead };
	}
	const [ from, to ] = n.y.lead;
	const by = to - from;
	const top = [ n.d.y - from, n.c.y - to ];
	const low = marksOver( n, n.y.before, n.y.after, pairs, top );
	if ( low ) {
		const under = [ n.d.y - low[ 0 ].y - low[ 0 ].h, n.c.y - low[ 1 ].y - low[ 1 ].h ];
		const over1 = [ low[ 0 ].y - top[ 0 ], low[ 1 ].y - top[ 1 ] ];
		const most = ( v ) => ( v[ 1 ] - v[ 0 ] ) / by > 0.8;
		return most( under ) ? { pair: low, below: true, lead: under } : most( over1 ) ? { pair: low, lead: over1 } : null;
	}
	// The thing with the most room under it holds the row above open.
	const above = n.y.before?.pair;
	const row = above ? pairs.filter( ( p ) => p.every( ( i, k ) => Number.isFinite( i.room?.[ 1 ] ) && over( i, above[ k ], 'y' ) > PX_TOL ) ) : [];
	const rooms = [ 0, 1 ].map( ( k ) => Math.max( ...row.map( ( p ) => p[ k ].room[ 1 ] ) ) );
	return row.length && Math.abs( rooms[ 1 ] - rooms[ 0 ] - by ) < 0.3 ? { pair: row.find( ( p ) => p[ by > 0 ? 1 : 0 ].room[ 1 ] === rooms[ by > 0 ? 1 : 0 ] ), node: n.y.before, below: true, lead: rooms } : null;
}
// Whether a row is about something in a box, and by how much what it says makes the thing it is about taller.
const within1 = ( r, n ) => r.box && [ n.d, n.c ].some( ( b, j ) => r.box[ j ] && holds( b, { x: r.box[ j ][ 0 ], y: r.box[ j ][ 1 ], w: r.box[ j ][ 2 ], h: r.box[ j ][ 3 ] }, 2 ) );
const tallBy = ( r ) => ( /^(space (above|below)|height)/.test( r.what ) ? r.clone - r.draft : r.box?.every( Boolean ) ? r.box[ 1 ][ 3 ] - r.box[ 0 ][ 3 ] : r.box?.[ 0 ] ? -r.box[ 0 ][ 3 ] : r.box?.[ 1 ]?.[ 3 ] ?? 0 );
// Whether nothing stands between two things one under the other.
const b0 = ( m, n, s, kids ) => ! kids.some( ( o ) => o !== m && o !== n && over( o[ s ], n[ s ], 'x' ) > PX_TOL && o[ s ].y >= m[ s ].y + m[ s ].h - 1 && o[ s ].y + o[ s ].h <= n[ s ].y + 1 );
const evidence = ( i ) => ( { ref: i.id?.ref ?? '', block: i.id?.block ?? '', part: `${ i.id?.part ?? '' }${ i.id?.pseudo ?? '' }` } );

// The looks compared between two paired things, and where a looks row says the same as another already listed.
const PLACE = new Set( [ 'kind', 'name', 'region', 'x', 'y', 'w', 'h', 'inX', 'inY', 'around', 'roughly', 'moving', 'n', 'id', 'above', 'held', 'lead', 'lines', 'sig', 'src', 'hidden', 'room', 'run', 'at', 'ratio', 'ink', 'turn', 'away', 'kept', 'press', 'rolls' ] );

// Every fault of one page in one state: { rows, words, knockOn }. A row is { kind, region, name, what, draft, clone, at, ref, block, part, why? };
// `knockOn` counts the changed spaces and sizes something else accounts for.
export function ownFaults( draft, clone, leave = null ) {
	// What is agreed to have nothing on the other side goes first, with everything in it, so that none of it is taken for something else there.
	const left = [];
	const without = ( reading, side, facing ) => {
		const there = new Set( leave ? facing.items.map( ( i ) => plain( i.name ) ) : [] );
		const agreedOn = leave ? reading.items.map( ( i ) => [ i, leave( i, side, reading.items ) ] ).filter( ( [ , e ] ) => e?.apart ) : [];
		const met = agreedOn.filter( ( [ i ] ) => there.has( plain( i.name ) ) ).map( ( [ i ] ) => i );
		const gone = agreedOn.filter( ( [ i ] ) => ! met.some( ( o ) => o === i || ( 'box' === i.kind && holds( i, o ) ) ) );
		const items = reading.items.filter( ( i ) => {
			const e = gone.find( ( [ o ] ) => o === i || ( 'box' === o.kind && area( o ) > area( i ) && holds( o, i ) ) )?.[ 1 ];
			e && left.push( { i, side, e } );
			return ! e;
		} );
		return gone.length ? { ...reading, items } : reading;
	};
	[ draft, clone ] = [ without( draft, 'draft', clone ), without( clone, 'clone', draft ) ];
	const { pairs, marks, signs, pieces, only, words, out, unread } = pairReadings( draft, clone );
	const ruledOut = ( side ) => left.filter( ( l ) => side === l.side ).map( ( l ) => l.i );
	const { nodes, groups, root } = layout( [ ...pairs, ...marks.filter( ( [ d ] ) => d.row ) ], only, { draft: ruledOut( 'draft' ), clone: ruledOut( 'clone' ) }, draft, clone );
	const rows = [];
	let knockOn = 0;
	// A box with no words is named by the first words in it. Where the other side's holds none, they only happen to lie over it (a long list that rolls
	// under a switch), so the words beside it name it.
	const heldBy = ( d, c ) => ( d && c && ! ( c.name || nameIn( c, clone ) ) ? '' : nameIn( d ?? c, d ? draft : clone ) );
	const add = ( [ d, c ], what, from, to, extra = {} ) => {
		const i = c ?? d;
		const row = { kind: ( d ?? c ).kind, region: ( d ?? c ).region, name: ( ( d ?? c ).name || heldBy( d, c ) ).slice( 0, 90 ), what, draft: round( from ), clone: round( to ), at: Math.round( ( d ?? c ).y ), box: [ d, c ].map( ( z ) => z && [ z.x, z.y, z.w, z.h ].map( Math.round ) ), ...evidence( i ), ...extra };
		Object.defineProperty( row, 'of', { value: d ?? c } );
		row.name || ( row.near = ( d && c && wordsByBoth( d, c, pairs ) ) || ( d && c && nameIn( d, draft ) ? wordsBy( c, clone ) : wordsBy( d ?? c, d ? draft : clone ) ) );
		rows.push( row );
		return row;
	};
	const by = new Map( nodes.flatMap( ( n ) => [ [ n.pair[ 0 ], n ], [ n.pair[ 1 ], n ] ] ) );

	// Looks: every value but place and size.
	const looks = [];
	// A picture whose box has its own shape is drawn whole whichever way it is told to fit.
	const whole = ( i ) => i.ratio && Math.abs( i.w / i.h / i.ratio - 1 ) < 0.02;
	// A picture laid behind an element and one placed in it look the same: what is behind the first cannot be read, and a picture that is not there has its own row.
	const behindPicture = ( prop, d, c ) => ( 'ground' === prop && [ d.ground, c.ground ].includes( 'under its picture' ) ) || ( 'picture' === prop && [ d.picture, c.picture ].includes( '' ) && [ d.picture, c.picture ].some( ( v ) => /^picture/.test( v ) ) );
	// A disc looks the same however it is turned; what is on it is compared by itself.
	const disc = ( i ) => 'box' === i.kind && ! i.picture && near( i.w, i.h, 1 ) && String( i.corners ).split( ' ' ).every( ( v ) => +v >= i.w / 2 - 1 ) && 1 === new Set( String( i.border ).split( ' / ' ) ).size;
	for ( const [ d, c ] of pairs ) {
		// In a panel that scrolls, what shows of a thing is how far the panel is scrolled.
		const rolling = d.rolls || c.rolls;
		for ( const prop of new Set( [ ...Object.keys( d ), ...Object.keys( c ) ] ) ) {
			const loose = d.roughly || c.roughly || d.moving || c.moving;
			if ( PLACE.has( prop ) || undefined === d[ prop ] || undefined === c[ prop ] || ( 'hint' === prop && ( ! d.hint || ! c.hint ) ) || ( 'fit' === prop && whole( d ) && whole( c ) ) || behindPicture( prop, d, c ) || ( loose && /^(cut|corners|shadow|opacity)$/.test( prop ) ) || ( 'cut' === prop && rolling ) || reads( prop, d[ prop ], c[ prop ] ) || solid( d[ prop ] ) === solid( c[ prop ] ) ) {
				continue;
			}
			looks.push( { pair: [ d, c ], prop, from: d[ prop ] ?? '', to: c[ prop ] ?? '' } );
		}
		if ( d.sig && c.sig && 'unread' !== d.sig && 'unread' !== c.sig && apart( d.sig, c.sig ) >= ( 'icon' === d.kind ? 0.09 : 0.07 ) ) {
			looks.push( { pair: [ d, c ], prop: 'icon' === d.kind ? 'drawing' : 'picture shown', from: d.src || 'another drawing', to: c.src || 'another drawing', by: apart( d.sig, c.sig ) } );
		}
		if ( /^(box|picture)$/.test( d.kind ) && ! ( disc( d ) && disc( c ) ) && ! d.moving && ! c.moving && undefined !== d.turn && undefined !== c.turn && Math.min( Math.abs( d.turn - c.turn ), 360 - Math.abs( d.turn - c.turn ) ) > 0.5 ) {
			looks.push( { pair: [ d, c ], prop: 'turn', from: `${ d.turn } degrees`, to: `${ c.turn } degrees` } );
		}
		if ( 'words' === d.kind && ! ( codeOf( d ) && codeOf( d ) === codeOf( c ) ) && say( d.name ).replace( /\s*·\s*/g, ' ' ) !== say( c.name ).replace( /\s*·\s*/g, ' ' ) ) {
			looks.push( { pair: [ d, c ], prop: 'words', from: d.name, to: c.name } );
		}
		// Hidden under something held to the window (a bar, a panel): what lies under it is only where the page stands. A bar one side draws has its own row.
		const under = [ [ d, draft, only.draft ], [ c, clone, only.clone ] ].some( ( [ i, r, list ] ) => i.hidden && ! i.held && ( list.some( ( o ) => o.held && 'box' === o.kind ) || r.items.some( ( o ) => o.held && 'box' === o.kind && 'all' !== o.cut && over( o, i, 'x' ) > PX_TOL && over( o, i, 'y' ) > PX_TOL ) ) );
		// Only where it stands in one place on both sides: elsewhere the other place is what differs.
		if ( !! d.hidden !== !! c.hidden && ! under && ! rolling && near( d.x, c.x, 3 ) && near( d.y, c.y, 3 ) ) {
			looks.push( { pair: [ d, c ], prop: 'covered by something else', from: !! d.hidden, to: !! c.hidden } );
		}
	}
	// A panel that scrolls shows more of itself on one side: said once, on the first thing a visitor must scroll to there and not on the other side.
	// One that stands scrolled shows what it is scrolled to.
	const scrolledTo = scrolledIn( draft, clone );
	for ( const [ d, c ] of pairs.filter( ( [ a, b ] ) => !! a.away !== !! b.away && ! a.moving && ! b.moving && near( a.x, b.x, 3 ) && near( a.y, b.y, 3 ) ).sort( ( a, b ) => a[ 0 ].y - b[ 0 ].y || a[ 0 ].x - b[ 0 ].x ) ) {
		scrolledTo.has( d.region ) || looks.push( { pair: [ d, c ], prop: 'seen only by scrolling to it', from: !! d.away, to: !! c.away } );
		scrolledTo.add( d.region );
	}
	// A box takes its mouse shape to everything in it: said once, on the outermost.
	const shaped = looks.filter( ( l ) => 'mouse shape' === l.prop );
	const inIt = ( o, i ) => o !== i && o.x <= i.x + 1 && o.y <= i.y + 1 && o.x + o.w >= i.x + i.w - 1 && o.y + o.h >= i.y + i.h - 1 && o.w * o.h > i.w * i.h;
	shaped.filter( ( l ) => shaped.some( ( o ) => 'box' === o.pair[ 0 ].kind && o.from === l.from && o.to === l.to && inIt( o.pair[ 0 ], l.pair[ 0 ] ) ) ).forEach( ( l ) => looks.splice( looks.indexOf( l ), 1 ) );
	// Part of a line that looks another way than the line does on the other side (a link inside a sentence).
	for ( const [ d, c ] of pieces ) {
		for ( const prop of [ 'size', 'weight', 'font', 'slant', 'caps', 'colour', 'line' ] ) {
			undefined !== d[ prop ] && undefined !== c[ prop ] && ! reads( prop, d[ prop ], c[ prop ] ) && solid( d[ prop ] ) !== solid( c[ prop ] ) && looks.push( { pair: [ d, c ], prop, from: d[ prop ], to: c[ prop ] } );
		}
	}
	for ( const [ d, c ] of marks ) {
		if ( d.row && ! near( d.w, c.w, 2 ) ) {
			looks.push( { pair: [ d, c ], prop: 'size', from: `a row ${ round( d.w ) } wide`, to: `a row ${ round( c.w ) } wide` } );
		}
		if ( ! reads( 'colour', d.colour, c.colour ) ) {
			looks.push( { pair: [ d, c ], prop: 'colour', from: d.colour, to: c.colour } );
		}
		if ( ! d.row && d.ink && c.ink && ( ! near( d.ink.w, c.ink.w, 1.5 ) || ! near( d.ink.h, c.ink.h, 1.5 ) ) ) {
			looks.push( { pair: [ d, c ], prop: 'size', from: `${ d.ink.w } x ${ d.ink.h }`, to: `${ c.ink.w } x ${ c.ink.h }` } );
		}
		if ( ! d.row && d.ink && c.ink && apart( d.ink.sig, c.ink.sig ) > 0.3 ) {
			looks.push( { pair: [ d, c ], prop: 'drawing', from: d.name || 'another drawing', to: c.name || 'another drawing', by: apart( d.ink.sig, c.ink.sig ) } );
		}
	}
	for ( const [ d, c ] of signs ) {
		const drawn = ( i ) => `${ 'icon' === i.kind ? 'an icon' : 'a box' } ${ Math.round( i.w ) } x ${ Math.round( i.h ) }`;
		looks.push( { pair: [ d, c ], prop: 'drawing', from: drawn( d ), to: drawn( c ) } );
	}
	const changed = ( p, prop ) => looks.some( ( l ) => l.pair[ 0 ] === p[ 0 ] && l.prop === prop );
	const FONT = [ 'size', 'weight', 'font', 'slant', 'caps', 'spacing', 'words' ];
	const fontOff = ( p ) => FONT.some( ( f ) => changed( p, f ) );

	// Sizes, from the smallest box out: a box answers for its own only when nothing in it, beside it or round it does.
	const sized = new Map();
	const smallFirst = [ ...nodes ].sort( ( a, b ) => area( a.d ) - area( b.d ) );
	for ( const n of smallFirst ) {
		const inner = groups.get( n ) ?? [];
		const [ dw, dh ] = [ n.x.grew, n.y.grew ];
		const [ d, c ] = n.pair;
		const own = {};
		if ( d.row ) {
			own.y = near( dh, 0 ) ? null : [ 'height', n.d.h, n.c.h ];
			sized.set( n, own );
			continue;
		}
		if ( 'words' === n.kind ) {
			if ( ! near( d.lead, c.lead, 0.3 ) && ! changed( n.pair, 'size' ) ) {
				own.y = [ 'line height', d.lead, c.lead ];
			} else if ( d.lines !== c.lines ) {
				// Words run to another number of lines because of their font or the room they have.
				const room = Math.abs( n.in.c.w - n.in.d.w ) > TOL || Math.abs( c.w - d.w ) > 0.2 * d.w;
				own.y = fontOff( n.pair ) ? null : [ room ? 'lines (the room they have differs)' : 'lines', d.lines, c.lines ];
			}
			if ( Math.abs( dw ) > 1 && d.lines === c.lines && 1 === d.lines && ! fontOff( n.pair ) && ! ( codeOf( d ) && d.name !== c.name ) ) {
				own.x = [ 'width of its words', d.w, c.w ];
			}
			// The same words on as many lines, broken elsewhere: the longest line is another length. The room its box gives them is the box's own.
			if ( Math.abs( dw ) > Math.max( 1, parseFloat( d.size ) / 2 || 0 ) && d.lines === c.lines && d.lines > 1 && ! fontOff( n.pair ) && Math.abs( n.in.c.w - n.in.d.w ) <= TOL ) {
				own.x = [ 'where its lines break', d.w, c.w ];
			}
			sized.set( n, own );
			continue;
		}
		if ( Math.abs( dh ) > TOL ) {
			// A thing alone in the box that moved to its new middle does not account for its height; one between others with less space round it does.
			const byInside = inner.some( ( k ) => ! near( k.y.grew, 0 ) || ( ! kept( k.y.lead ) && ( k.y.before || k.y.after || ! near( off( k.y.lead ), off( k.y.trail ), 1 ) ) ) ) || holdsLone( n, only );
			const mid = inner.length && inner.filter( ( k ) => ! k.y.before ).every( ( k ) => near( k.y.grew, 0 ) && ! kept( k.y.lead ) && lastOf( k, 'y' ) && near( off( k.y.lead ), off( lastOf( k, 'y' ).y.trail ), 1 ) );
			const beside = twins( n, groups );
			const stretched = beside.some( ( m ) => ( groups.get( m ) ?? [] ).some( ( k ) => ! near( k.y.grew, 0 ) ) || holdsLone( m, only ) || sized.get( m )?.y );
			own.y = stretched ? null : inner.length && ! mid && byInside ? null : [ 'height', d.h, c.h ];
			own.y && inner.length && ! mid && ( own.y = inner.some( ( k ) => wrapped( k, inner ) ) ? null : kept( below( n, inner ) ) ? [ 'height', d.h, c.h ] : [ 'space below what is in it', ...below( n, inner ) ] );
		}
		if ( Math.abs( dw ) > TOL ) {
			const full = filled( n, 'x' ) && Math.abs( n.in.c.w - n.in.d.w ) > TOL;
			const hugged = pushes( n, groups );
			const ratio = 'picture' === n.kind || 'icon' === n.kind;
			own.x = full || hugged ? null : [ 'width', d.w, c.w ];
			// A picture or icon drawn larger in both directions is one size.
			if ( ratio && own.x && own.y ) {
				own.y = null;
				own.x = [ 'size', `${ round( d.w ) } x ${ round( d.h ) }`, `${ round( c.w ) } x ${ round( c.h ) }` ];
			}
		}
		sized.set( n, own );
	}
	// Two things that share out a row's width between them changed by what the other gave: the narrower one says it.
	for ( const kids of groups.values() ) {
		const wide = kids.filter( ( n ) => sized.get( n ).x && 'width' === sized.get( n ).x[ 0 ] );
		for ( const n of wide ) {
			const mate = wide.find( ( m ) => m !== n && sized.get( m ).x && over( m.d, n.d, 'y' ) > PX_TOL && near( m.x.grew, -n.x.grew, 1.5 ) && ( m.d.w < n.d.w || ( m.d.w === n.d.w && m.order < n.order ) ) );
			mate && ( sized.get( n ).x = null );
		}
	}
	// Things side by side that together keep the sides of another thing that changed (the tabs over a form's fields): that one says it.
	const wider = [ ...sized.keys() ].filter( ( n ) => 'width' === sized.get( n ).x?.[ 0 ] );
	for ( const kids of groups.values() ) {
		for ( const n of kids.filter( ( m ) => wider.includes( m ) && sized.get( m ).x ) ) {
			const row = kids.filter( ( m ) => over( m.d, n.d, 'y' ) > PX_TOL && over( m.c, n.c, 'y' ) > PX_TOL );
			const ends = ( s ) => [ Math.min( ...row.map( ( m ) => m[ s ].x ) ), Math.max( ...row.map( ( m ) => m[ s ].x + m[ s ].w ) ) ];
			const same = ( m, s ) => near( m[ s ].x, ends( s )[ 0 ], 3 ) && near( m[ s ].x + m[ s ].w, ends( s )[ 1 ], 3 );
			row.length > 1 && wider.some( ( m ) => ! row.includes( m ) && sized.get( m ).x && same( m, 'd' ) && same( m, 'c' ) ) && row.forEach( ( m ) => sized.has( m ) && ( sized.get( m ).x = null ) );
		}
	}

	// Cards side by side in another number of columns: said once, and nothing of the room each card then has.
	const columns = [];
	const dealt = new Set();
	for ( const kids of groups.values() ) {
		const cards = kids.filter( ( n ) => 'box' === n.kind && n.d.w > 100 );
		for ( const first of cards ) {
			const row = dealt.has( first ) ? [] : cards.filter( ( m ) => ! dealt.has( m ) && near( m.d.w, first.d.w, 1 ) && near( m.c.w, first.c.w, 1 ) );
			const [ from, to ] = [ 'd', 'c' ].map( ( s ) => Math.max( 0, ...row.map( ( n ) => row.filter( ( m ) => Math.abs( m[ s ].y - n[ s ].y ) < 6 ).length ) ) );
			if ( row.length > 2 && from !== to ) {
				columns.push( [ first, from, to ] );
				row.forEach( ( m ) => dealt.add( m ) );
			}
		}
	}
	for ( const kids of [ ...groups.entries() ].sort( ( [ a ], [ b ] ) => ( b.d?.w ?? 0 ) * ( b.d?.h ?? 0 ) - ( a.d?.w ?? 0 ) * ( a.d?.h ?? 0 ) ) ) {
		dealt.has( kids[ 0 ] ) && kids[ 1 ].forEach( ( n ) => dealt.add( n ) );
	}
	columns.forEach( ( [ n, from, to ] ) => add( n.pair, 'columns', from, to ) );

	// Two things that share a line on one side and stand one right under the other on the other side: said once for a box, of the first such thing,
	// where nothing in the line before it is another width and nothing one side alone draws stands in it.
	// What is agreed to be on one side only can be what turned them: a person says then how they should stand.
	const turned = new Map();
	const unsure = [];
	const stood = { d: [ draft, 'draft', only.draft ], c: [ clone, 'clone', only.clone ] };
	const agreedAlone = Object.fromEntries( Object.entries( stood ).map( ( [ s, [ reading, side, alone ] ] ) => [ s, [ ...left.filter( ( l ) => side === l.side ).map( ( l ) => l.i ), ...( leave ? alone.filter( ( i ) => leave( i, side, reading.items ) ) : [] ) ] ] ) );
	for ( const kids of groups.values() ) {
		const onLine = ( a, b, s ) => over( a[ s ], b[ s ], 'y' ) > Math.min( a[ s ].h, b[ s ].h ) / 2 && over( a[ s ], b[ s ], 'x' ) <= PX_TOL;
		const under = ( a, b, s ) => over( a[ s ], b[ s ], 'x' ) > PX_TOL && b[ s ].y >= a[ s ].y + a[ s ].h - 1 && b[ s ].y - Math.max( a[ s ].y + a[ s ].h, ...agreedAlone[ s ].filter( ( i ) => over( i, b[ s ], 'x' ) > PX_TOL && i.y >= a[ s ].y + a[ s ].h - 1 && i.y + i.h <= b[ s ].y + 1 ).map( ( i ) => i.y + i.h ) ) <= NEXT;
		const alike = ( a, b ) => ( 'box' === a.kind && 'box' === b.kind && Math.min( a.d.w, b.d.w ) > 100 ) || Math.max( a.d.h, b.d.h ) <= 3 * Math.min( a.d.h, b.d.h );
		const overOf = ( n ) => kids.find( ( m ) => m !== n && m.fixed === n.fixed && m.order < n.order && ! dealt.has( m ) && alike( m, n ) && [ [ 'd', 'c' ], [ 'c', 'd' ] ].some( ( [ one, two ] ) => under( m, n, one ) && onLine( m, n, two ) && b0( m, n, one, kids ) ) );
		const found = kids.filter( ( x ) => ! dealt.has( x ) ).map( ( x ) => [ x, overOf( x ) ] ).filter( ( [ , m ] ) => m );
		found.forEach( ( [ n, m ] ) => turned.set( n, m ) );
		const n = found[ 0 ]?.[ 0 ];
		if ( ! n ) {
			continue;
		}
		const m = turned.get( n );
		const inLine = kids.filter( ( x ) => x !== n && [ 'd', 'c' ].some( ( s ) => onLine( m, n, s ) && ( x === m || onLine( x, n, s ) ) ) );
		// Whether the line above has too little room left for it, where it stands under that line.
		const low = under( m, n, 'd' ) ? 'd' : 'c';
		const full = n.in[ low ].x + n.in[ low ].w - Math.max( ...kids.filter( ( x ) => x === m || onLine( m, x, low ) || onLine( x, m, low ) ).map( ( x ) => x[ low ].x + x[ low ].w ) ) < n[ low ].w;
		if ( wrapped( n, kids ) || ! near( n.in.d.w, n.in.c.w ) || ( full && ( [ n, ...inLine ].some( ( x ) => ! near( x.x.grew, 0, 1.5 ) ) || [ n, ...inLine ].some( ( x ) => x.x.gap ) ) ) ) {
			knockOn++;
			continue;
		}
		const name = ( m.pair[ 0 ].name || nameIn( m.pair[ 0 ], draft ) || m.kind ).slice( 0, 40 );
		const other = 'd' === low ? 'c' : 'd';
		const gone = agreedAlone[ low ].find( ( i ) => ! holds( i, n[ low ] ) && i.y + i.h > m[ low ].y && i.y < n[ low ].y );
		if ( gone ) {
			const said = found.find( ( [ x, o ] ) => o === m && x.pair[ 0 ].name )?.[ 0 ] ?? n;
			unsure.push( `"${ ( said.pair[ 0 ].name || n.kind ).slice( 0, 40 ) }" stands under "${ name }" on the ${ stood[ low ][ 1 ] } and beside it on the ${ stood[ other ][ 1 ] }, and "${ ( gone.name || gone.kind ).slice( 0, 40 ) }" is left out there` );
			continue;
		}
		add( n.pair, 'how it stands', ...[ 'd', 'c' ].map( ( s ) => `${ onLine( m, n, s ) ? 'beside' : 'under' } "${ name }"` ) );
	}

	// Spaces. `far`: the changed ones left out only because something else stands in so long a space, for a person to look at.
	const spaces = new Map();
	const far = [];
	// The same things in a column, one over another in another order: the order is said once for the list, and no space between two that were not
	// neighbours before, as long as the column is as tightly spaced as in the draft.
	const shuffled = new Map();
	// A list that rolls in a panel is one list, the choices a visitor scrolls to with it.
	const lists = new Map();
	nodes.forEach( ( n ) => ( ( k ) => ( lists.get( k ) ?? lists.set( k, [] ).get( k ) ).push( n ) )( n.pair[ 0 ].rolls && n.pair[ 1 ].rolls ? `rolls ${ n.pair[ 1 ].region }` : n.in ) );
	for ( const kids of lists.values() ) {
		const columns = [];
		kids.filter( ( n ) => /^(words|field)$/.test( n.kind ) && n.pair[ 0 ].name ).forEach( ( n ) => {
			const column = columns.find( ( [ o ] ) => o.kind === n.kind && o.fixed === n.fixed && [ 'd', 'c' ].every( ( s ) => near( o[ s ].x, n[ s ].x, 1 ) && near( o[ s ].h, n[ s ].h, 1 ) ) );
			column ? column.push( n ) : columns.push( [ n ] );
		} );
		const orders = [];
		for ( const column of columns.filter( ( l ) => l.length > 3 ) ) {
			const sides = [ 'd', 'c' ].map( ( s ) => [ ...column ].sort( ( a, b ) => a[ s ].y - b[ s ].y ) );
			const [ was, now ] = sides.map( ( l ) => l.map( ( n ) => n.pair[ 0 ].name ) );
			if ( was.join( '|' ) === now.join( '|' ) ) {
				continue;
			}
			const moved = sides[ 0 ].filter( ( n, i ) => sides[ 0 ][ i - 1 ] !== sides[ 1 ][ sides[ 1 ].indexOf( n ) - 1 ] );
			const steps = sides.map( ( l, side ) => l.slice( 1 ).map( ( n, i ) => n[ side ? 'c' : 'd' ].y - l[ i ][ side ? 'c' : 'd' ].y ).sort( ( a, b ) => a - b )[ ( l.length - 1 ) >> 1 ] );
			near( ...steps ) && moved.forEach( ( n ) => shuffled.set( n, column ) );
			// Where every one has another neighbour, no space of theirs can say that the list also stands looser: its usual space is said.
			! near( ...steps ) && moved.length === column.length && add( moved[ 0 ].pair, 'space above', steps[ 0 ] - moved[ 0 ].d.h, steps[ 1 ] - moved[ 0 ].c.h );
			// Known by its names without the count beside each: a tick box and its words are one list, and a column of counts moves with the names beside it.
			orders.push( { pair: moved[ 0 ].pair, was, now, key: was.map( ( w ) => w.replace( /[\s\d()]+$/, '' ) ).join( '|' ), letters: was.some( ( w ) => /\p{L}/u.test( w ) ) } );
		}
		orders.filter( ( o, i ) => ( o.letters ? orders.findIndex( ( x ) => x.key === o.key ) === i : ! orders.some( ( x ) => x.letters ) ) ).forEach( ( o ) => add( o.pair, 'the order they stand in', ...[ o.was, o.now ].map( ( l ) => l.join( ', ' ).slice( 0, 120 ) ) ) );
	}
	for ( const n of nodes ) {
		n.y.top && far.push( { n: { pair: n.y.under, y: { ...n.y, lead: n.y.top } }, k: 'y' } );
		for ( const k of [ 'y', 'x' ] ) {
			if ( kept( n[ k ].lead ) ) {
				continue;
			}
			if ( ( 'y' === k && shuffled.has( n ) && ( ! n.y.before || shuffled.get( n ).includes( n.y.before ) ) ) || dealt.has( n ) || turned.has( n ) || wrapped( n, groups.get( n.in ) ?? [] ) ) {
				knockOn++;
				continue;
			}
			// It stands where the draft has it on the part: the box round it starts elsewhere, and says so itself.
			if ( ! n.in.root && ! n[ k ].before && near( n.d[ k ] - root.d[ k ], n.c[ k ] - root.c[ k ], TOL ) ) {
				knockOn++;
				continue;
			}
			// What is agreed to be on one side only stood in the space, and what is left is no space the draft has there: nobody can say which it should be.
			const [ gone1, kept1 ] = 'y' === k && ! n.y.crossed && n.y.left ? n.y.left[ 0 ].length ? [ n.y.left[ 0 ], 0 ] : [ n.y.left[ 1 ], 1 ] : [ [], 0 ];
			if ( gone1.length && explains( n.y ) ) {
				const [ s, here ] = [ 'dc'[ kept1 ], 1 - kept1 ];
				const [ first, last ] = [ Math.min( ...gone1.map( ( i ) => i.y ) ), Math.max( ...gone1.map( ( i ) => i.y + i.h ) ) ];
				const either = [ n[ s ].y - last, first - ( n[ s ].y - n.y.lead[ kept1 ] ) ];
				either.some( ( v ) => Math.abs( v - n.y.lead[ here ] ) <= 1 ) || unsure.push( `"${ ( n.pair[ 0 ].name || n.kind ).slice( 0, 40 ) }" has ${ round( n.y.lead[ here ] ) } above it, ${ [ 'the clone', 'the draft' ][ kept1 ] } ${ either.map( round ).join( ' and ' ) } round what is left out` );
			}
			const why = spaceOwner( n, k, groups, only );
			// Words set in the middle or to the end of the room they have move when they are another width; what is in the middle of a box that is another height does too.
			const middle = near( off( n[ k ].lead ), off( n[ k ].trail ), 1 ) || near( n.d[ k ] + n.d[ AXES[ k ][ 1 ] ] / 2 - n.in.d[ k ] - n.in.d[ AXES[ k ][ 1 ] ] / 2, n.c[ k ] + n.c[ AXES[ k ][ 1 ] ] / 2 - n.in.c[ k ] - n.in.c[ AXES[ k ][ 1 ] ] / 2, 1 );
			// Between two others it is in no middle of the box: the space is its own.
			const boxOwn = ! n.in.root && ! ( n[ k ].before && n[ k ].after ) && !! sized.get( n.in )?.[ k ];
			const centred = middle && ( boxOwn || ! near( n[ k ].grew, 0 ) || ( Math.abs( n.in.c[ AXES[ k ][ 1 ] ] - n.in.d[ AXES[ k ][ 1 ] ] ) > TOL && filled( n.in, k ) ) );
			if ( why || centred ) {
				knockOn++;
				if ( n[ k ].crossed && ! centred ) {
					n[ k ].crossed = false;
					spaceOwner( n, k, groups, only ) || far.push( { n, k } );
					n[ k ].crossed = true;
				}
				continue;
			}
			spaces.set( n, { ...spaces.get( n ), [ k ]: off( n[ k ].lead ) } );
		}
	}
	for ( const n of nodes ) {
		const s = spaces.get( n );
		for ( const k of [ 'y', 'x' ] ) {
			if ( undefined === s?.[ k ] ) {
				continue;
			}
			// What stands beside it with the same change says the same thing: the first and largest says it. So does what is counted from the same top.
			const said1 = nodes.find( ( m ) => m !== n && m.in === n.in && undefined !== spaces.get( m )?.[ k ] && near( spaces.get( m )[ k ], s[ k ], 1 ) && ( ( 'y' === k && ! n.y.before && m.d.y < n.d.y - PX_TOL ) || ( over( m.d, n.d, k ) > PX_TOL && ( m.d[ AXES[ k ][ 1 ] ] > n.d[ AXES[ k ][ 1 ] ] || ( m.d[ AXES[ k ][ 1 ] ] === n.d[ AXES[ k ][ 1 ] ] && m.order < n.order ) ) ) ) );
			if ( said1 ) {
				knockOn++;
				continue;
			}
			const [ d, c ] = n.pair;
			const to = n[ k ].before;
			// A space some hundreds of pixels long, with things in it that changed height or place themselves (a column beside it), is made of them.
			if ( 'y' === k && Math.min( ...n.y.lead ) > 300 && nodes.some( ( m ) => m !== n && m !== to && [ 'd', 'c' ].every( ( s, i ) => m[ s ].y > n[ s ].y - n.y.lead[ i ] - 1 && m[ s ].y + m[ s ].h < n[ s ].y + 1 ) && ( sized.get( m )?.y || ( undefined !== spaces.get( m )?.y && spaces.get( m ).y * s.y > 0 ) ) ) ) {
				knockOn++;
				continue;
			}
			const owner = 'y' === k ? spaceBetween( n, pairs ) : null;
			if ( owner ) {
				owner.below && to === owner.node && to.pair === owner.pair && sized.get( to )?.y ? knockOn++ : add( owner.pair, owner.below ? 'space below' : 'space above', ...owner.lead, { to: d.name.slice( 0, 60 ) || d.kind } );
				continue;
			}
			add( n.pair, 'y' === k ? 'space above' : 'space before', ...n[ k ].lead, { to: to ? to.pair[ 0 ].name.slice( 0, 60 ) || to.kind : n.in.root ? 'the top of the part' : 'the edge of its box', ...( 'y' === k && ( d.above || c.above ) ? { why: { draft: d.above ?? '', clone: c.above ?? '' } } : {} ) } );
		}
	}
	for ( const [ n, own ] of sized ) {
		for ( const k of [ 'y', 'x' ] ) {
			if ( ! own[ k ] || ( dealt.has( n ) && 'line height' !== own[ k ][ 0 ] ) ) {
				Math.abs( n[ k ].grew ) > TOL && knockOn++;
				continue;
			}
			const [ what, from, to ] = own[ k ];
			// A line height nobody sees (the letters and what is round them stay where they are) is not listed.
			if ( 'line height' === what && 1 === n.pair[ 0 ].lines && 1 === n.pair[ 1 ].lines && unseen( n ) ) {
				continue;
			}
			add( n.pair, what, from, to );
		}
	}

	// The box of a pressable thing that paints nothing (a step, a menu entry): the part a visitor presses, where its words account for no difference in it.
	const pressed = new Set();
	for ( const n of nodes.filter( ( m ) => m.pair.every( ( i ) => i.press ) ) ) {
		const [ d, c ] = n.pair;
		const key = d.press.map( Math.round ).join();
		// A label round its field is the field's size.
		const holding = n.pair.some( ( i, j ) => [ draft, clone ][ j ].items.some( ( o ) => 'field' === o.kind && over( o, { x: i.press[ 0 ], y: i.press[ 1 ], w: i.press[ 2 ], h: i.press[ 3 ] }, 'x' ) > PX_TOL && over( o, { x: i.press[ 0 ], y: i.press[ 1 ], w: i.press[ 2 ], h: i.press[ 3 ] }, 'y' ) > PX_TOL ) );
		if ( holding || pressed.has( key ) || rows.some( ( r ) => r.of === d && ! /^space/.test( r.what ) ) ) {
			continue;
		}
		pressed.add( key );
		Math.min( Math.abs( c.press[ 3 ] - d.press[ 3 ] ), Math.abs( c.press[ 3 ] - d.press[ 3 ] - n.y.grew ) ) > TOL && add( n.pair, 'height of the part that is pressed', d.press[ 3 ], c.press[ 3 ] );
		// Its width is its own where it is its words and as much room before them as after; one that fills its column has the column's.
		const pads = n.pair.map( ( i ) => [ i.x - i.press[ 0 ], i.press[ 0 ] + i.press[ 2 ] - i.x - i.w ] );
		pads.every( ( [ a, b ] ) => near( a, b, 1.5 ) && a <= NEXT ) && Math.abs( pads[ 1 ][ 0 ] + pads[ 1 ][ 1 ] - pads[ 0 ][ 0 ] - pads[ 0 ][ 1 ] ) > 1 && add( n.pair, 'width of the part that is pressed', d.press[ 2 ], c.press[ 2 ] );
		// The room it has over and under its words is part of the spaces round them: that change is said here.
		const [ over1, under1 ] = [ off( n.pair.map( ( i ) => i.y - i.press[ 1 ] ) ), off( n.pair.map( ( i ) => i.press[ 1 ] + i.press[ 3 ] - i.y - i.h ) ) ];
		for ( const [ m, by1 ] of [ [ n, over1 ], [ n.y.after, under1 ] ] ) {
			const at = m && Math.abs( by1 ) > PX_TOL ? rows.findIndex( ( r ) => r.of === m.pair[ 0 ] && 'space above' === r.what && ( near( off( m.y.lead ), by1, 1 ) || near( off( m.y.lead ), over1 + under1, 1 ) ) ) : -1;
			at < 0 || ( rows.splice( at, 1 ), knockOn++ );
		}
	}

	// Alike things in cards side by side (each card's price), level with one another in the draft and not on the clone: the topmost such thing of each card.
	const alikeIn = ( n ) => [ n.kind, n.pair[ 1 ].id?.block, n.pair[ 1 ].id?.part || n.pair[ 1 ].id?.ref || n.pair[ 0 ].size ].join( '|' );
	for ( const cards of groups.values() ) {
		const uneven = new Set();
		for ( const n of cards.filter( ( m ) => 'box' === m.kind && m.d.w > 100 && ! dealt.has( m ) ) ) {
			const side = cards.filter( ( m ) => 'box' === m.kind && ! dealt.has( m ) && near( m.d.w, n.d.w, 1.5 ) && near( m.c.w, n.c.w, 1.5 ) && near( m.d.y, n.d.y, 1 ) && near( m.c.y, n.c.y, 1 ) );
			for ( const k of side.length > 1 ? groups.get( n ) ?? [] : [] ) {
				const level = side.map( ( m ) => ( groups.get( m ) ?? [] ).find( ( o ) => alikeIn( o ) === alikeIn( k ) && near( o.d.y, k.d.y, 0.5 ) && near( o.d.x - m.d.x, k.d.x - n.d.x, 2 ) ) ).filter( Boolean );
				const ys = level.map( ( o ) => o.pair[ 1 ].y ).sort( ( a, b ) => a - b );
				// Of two, neither is the odd one out: the first is measured against the other, once for both.
				const two = 2 === side.length;
				const usual = two ? ys[ k.pair[ 1 ].y === ys[ 0 ] ? 1 : 0 ] : ys[ ys.length >> 1 ];
				const by1 = k.pair[ 1 ].y - usual;
				if ( uneven.has( n ) || level.length < side.length || Math.abs( by1 ) <= TOL || ( ! two && ys.filter( ( y ) => near( y, usual ) ).length <= ys.length / 2 ) || side.some( ( m ) => rows.some( ( r ) => within1( r, m ) && Math.abs( Math.abs( tallBy( r ) ) - Math.abs( by1 ) ) <= PX_TOL ) ) ) {
					continue;
				}
				( two ? side : [ n ] ).forEach( ( m ) => uneven.add( m ) );
				add( k.pair, 'level with the others in its row', 0, by1 );
			}
		}
	}

	// The room at the foot of a box that is another height, measured in it on each side whatever its contents did. Said once: by the innermost box that
	// ends there, or by a row that already gives the same change on the box or under its last thing. What a taller neighbour made is that neighbour's.
	const spare = [];
	const stretched = [];
	// The boxes whose whole change of height a taller neighbour made.
	const neighbours = new Set();
	// Every box compared has one answer at each end (`roomsAt`). Cards dealt into other columns are each measured beside other neighbours, so where the
	// room in one is another a person looks.
	const rooms = [ 'foot', 'top' ].flatMap( ( end ) => roomsAt( end, smallFirst.filter( ( n ) => 'box' === n.kind ), draft, clone, pairs ).map( ( r ) => ( { ...r, end, ...( 'own' === r.is && dealt.has( r.n ) ? { is: 'unknown', why: 'its row stands in other columns' } : {} ) } ) ) );
	// One that never stood still was read at two moments.
	pairs.filter( ( p ) => 'box' === p[ 0 ].kind && 'box' === p[ 1 ].kind && p.some( ( i ) => i.moving ) && ! p.some( ( i ) => i.roughly || 'all' === i.cut ) ).forEach( ( pair ) => [ 'foot', 'top' ].forEach( ( end ) => rooms.push( { n: { pair }, end, is: 'unknown', why: 'it was moving' } ) ) );
	const called = ( r ) => r.n.pair[ 0 ].name || nameIn( r.n.pair[ 0 ], draft );
	const measured = ( end ) => rooms.filter( ( r ) => end === r.end && ( 'own' === r.is || ( 'stretched' === r.is && ! dealt.has( r.n ) ) ) );
	rooms.filter( ( r ) => 'stretched' === r.is ).forEach( ( r ) => stretched.push( { name: called( r ), end: r.end, draft: round( r.room[ 0 ] ), clone: round( r.room[ 1 ] ), by: r.by.name || nameIn( r.by, 'draft' === r.side ? draft : clone ) || r.by.kind } ) );
	const unmeasured = rooms.filter( ( r ) => 'unknown' === r.is ).map( ( r ) => ( { i: r.n.pair[ 1 ], name: called( r ), end: r.end, why: r.why, heights: r.n.pair.map( ( i ) => round( i.h ) ) } ) );
	for ( const r of measured( 'foot' ) ) {
		const same = ( by1 ) => near( by1, off( r.room ), 1 );
		if ( r.by ) {
			// The box's own height, or this room, listed above for the same change is that neighbour's too.
			const at = rows.findIndex( ( o ) => o.of === r.n.pair[ 0 ] && /^(height|space below what is in it)$/.test( o.what ) && same( o.clone - o.draft ) );
			at < 0 || rows.splice( at, 1 );
			same( r.n.y.grew ) && neighbours.add( r.n );
			knockOn++;
			continue;
		}
		const ends = ( m ) => [ 'd', 'c' ].every( ( s ) => near( m.n[ s ].y + m.n[ s ].h, r.n[ s ].y + r.n[ s ].h, 1 ) && holds( r.n[ s ], m.n[ s ] ) );
		if ( spare.some( ( m ) => same( off( m.room ) ) && ends( m ) ) || rows.some( ( o ) => ( ( o.of === r.n.pair[ 0 ] && /^(height|space below)/.test( o.what ) ) || ( /^space below/.test( o.what ) && o.of === r.last[ 0 ] ) ) && same( o.clone - o.draft ) ) ) {
			knockOn++;
			continue;
		}
		spare.push( r );
		add( r.n.pair, 'space below what is in it', ...r.room );
	}
	// The room at the top of a box, measured in it the same way. Where the space above a thing in it is listed for the same change up to the box's edge,
	// that row says it: what is agreed about a space is tied to the thing under it.
	const headroom = [];
	for ( const r of measured( 'top' ) ) {
		const same = ( by1 ) => near( by1, off( r.room ), 1 );
		const top = r.n.pair[ 0 ];
		const starts = ( m ) => [ 'd', 'c' ].every( ( s ) => near( m.n[ s ].y, r.n[ s ].y, 1 ) && holds( r.n[ s ], m.n[ s ] ) );
		const said1 = ( o ) => ( o.of === top && 'height' === o.what ) || ( 'space above' === o.what && ( o.of === r.last[ 0 ] || ( holds( top, o.of ) && near( o.of.y - o.draft, top.y, 2 ) ) ) );
		// Or for the same change but for what one side alone draws over that thing, which is listed itself.
		const besideLost = ( o ) => 'height' !== o.what && r.last.some( ( i, s ) => ! pairs.some( ( p ) => p[ s ] === i ) && near( [ o.clone, o.draft ][ s ], r.room[ 1 - s ], 1 ) );
		if ( r.by || headroom.some( ( m ) => same( off( m.room ) ) && starts( m ) ) || rows.some( ( o ) => said1( o ) && ( same( o.clone - o.draft ) || besideLost( o ) ) ) ) {
			knockOn++;
			continue;
		}
		headroom.push( r );
		add( r.n.pair, 'space above what is in it', ...r.room );
	}

	// A box that is another height with nothing listed in it, or in a neighbour as tall, that accounts for all of it: the innermost says it itself.
	// What is listed in it, and what one side alone draws there, accounts for its height only by its measured size: the growth of what stands straight
	// in it, the spaces listed over that, and the height a one-sided thing takes up beside nothing both sides draw, with the spaces round it.
	const alone = { draft: [ ...only.draft, ...left.filter( ( l ) => 'draft' === l.side ).map( ( l ) => l.i ) ], clone: [ ...only.clone, ...left.filter( ( l ) => 'draft' !== l.side ).map( ( l ) => l.i ) ] };
	const told = new Set( neighbours );
	const accounted = ( n ) => {
		const kids = groups.get( n ) ?? [];
		if ( kids.some( ( k ) => wrapped( k, kids ) ) || rows.some( ( r ) => /^(how it stands|columns)/.test( r.what ) && within1( r, n ) ) ) {
			return true;
		}
		const grew = Math.sign( n.y.grew );
		const [ s, of ] = grew > 0 ? [ 'c', alone.clone ] : [ 'd', alone.draft ];
		const spaces = rows.filter( ( r ) => /^space (above|below)/.test( r.what ) && ( r.of === n.pair[ 0 ] || ( within1( r, n ) && ! kids.some( ( k ) => 'box' === k.kind && k.pair[ 0 ] !== r.of && within1( r, k ) ) ) ) );
		// Growth nothing says the reason of (no row on it or in it, no look of its own, nothing one side alone draws) is not an account: the box says it.
		const said = ( k ) => told.has( k ) || rows.some( ( r ) => r.of === k.pair[ 0 ] || within1( r, k ) ) || looks.some( ( l ) => l.pair[ 0 ] === k.pair[ 0 ] );
		const most = [ ...kids.filter( said ).map( ( k ) => k.y.grew ), ...spaces.map( tallBy ) ].reduce( ( a, v ) => a + Math.max( 0, v * grew ), 0 );
		return most + lonely( n, s, of.filter( ( i ) => ! i.roughly && 'all' !== i.cut ), kids ) >= Math.abs( n.y.grew ) - TOL;
	};
	// Nor is it another height to a visitor where what it grew by lies under a band of another colour that both sides show in the same place.
	const underBand = ( n ) => {
		const [ low, tall ] = [ n.d, n.c ].sort( ( a, b ) => a.h - b.h );
		return pairs.some( ( [ d, c ] ) => 'words' === d.kind && d.ground && d.ground === c.ground && d.ground !== n.pair[ 0 ].ground && near( d.x, c.x, 1 ) && near( d.y, c.y, 1 ) && holds( tall, d ) && over( low, d, 'y' ) <= PX_TOL );
	};
	for ( const n of smallFirst.filter( ( m ) => 'box' === m.kind && Math.abs( m.y.grew ) > TOL && ! dealt.has( m ) && ! underBand( m ) ) ) {
		const all = [ n, ...twins( n, groups ) ];
		neighbours.has( n ) || rows.some( ( r ) => r.of === n.pair[ 0 ] && /^(height|size)/.test( r.what ) ) || ( all.some( accounted ) ? told.add( n ) : add( n.pair, 'height', n.d.h, n.c.h ) );
	}

	// Looks, each on the thing that owns it: the colour behind words is the box's, a round corner follows the size.
	const grounds = looks.filter( ( l ) => 'ground' === l.prop && 'box' === l.pair[ 0 ].kind );
	const said2 = new Set();
	for ( const l of looks ) {
		const { pair: [ d, c ], prop } = l;
		if ( 'ground' === prop && 'box' !== d.kind ) {
			const key = [ d.region, l.from, l.to ].join( '|' );
			if ( grounds.some( ( g ) => g.from === l.from && g.to === l.to ) || lone( d, c, only ) || said2.has( key ) ) {
				knockOn++;
				continue;
			}
			said2.add( key );
		}
		const n = by.get( d );
		if ( 'corners' === prop && n && ( ! near( n.x.grew, 0 ) || ! near( n.y.grew, 0 ) ) ) {
			const full = ( i ) => String( i.corners ).split( ' ' ).every( ( v ) => +v >= Math.min( i.w, i.h ) / 2 - 1 );
			if ( full( d ) && full( c ) ) {
				knockOn++;
				continue;
			}
		}
		if ( 'cut' === prop && cutElsewhere( n, d, c ) ) {
			knockOn++;
			continue;
		}
		add( [ d, c ], prop, l.from, l.to, l.by ? { by: +l.by.toFixed( 3 ) } : {} );
	}

	// What only one side draws: the outermost part, once.
	for ( const side of [ 'draft', 'clone' ] ) {
		// In cards dealt into other columns a small mark without a name cannot be told from its neighbours': the other widths judge it.
		const blurred = ( i ) => ! i.name && 'words' !== i.kind && i.w < 60 && [ ...dealt ].some( ( n ) => 'box' === n.kind && holds( 'draft' === side ? n.d : n.c, i ) );
		const seen = only[ side ].filter( ( i ) => 'all' !== i.cut && ! blurred( i ) );
		// What is agreed to stand on one side only goes with everything in it, before neighbours are joined in one row.
		const items = ( 'draft' === side ? draft : clone ).items;
		const by1 = new Map( leave ? seen.map( ( i ) => [ i, leave( i, side, items ) ] ).filter( ( [ , e ] ) => e ) : [] );
		seen.forEach( ( i ) => {
			const e = by1.get( i ) ?? [ ...by1 ].find( ( [ o ] ) => 'box' === o.kind && area( o ) > area( i ) && holds( o, i ) )?.[ 1 ];
			e && left.push( { i, side, e } );
		} );
		const list = seen.filter( ( i ) => ! left.some( ( l ) => l.i === i ) );
		const tops = list.filter( ( i ) => ! list.some( ( o ) => o !== i && area( o ) > area( i ) && 'box' === o.kind && holds( o, i ) ) );
		const inReading = [ ...pairs.map( ( p ) => [ p[ 'draft' === side ? 0 : 1 ], false ] ).filter( ( [ i ] ) => 'words' === i.kind ), ...tops.map( ( i ) => [ i, true ] ) ].sort( ( a, b ) => a[ 0 ].y - b[ 0 ].y || a[ 0 ].x - b[ 0 ].x );
		let run = [];
		const out = () => {
			if ( ! run.length ) {
				return;
			}
			const head = run.find( ( i ) => i.name ) ?? run[ 0 ];
			const parts = list.filter( ( i ) => run.some( ( t ) => t === i || holds( t, i ) ) );
			const text = [ ...new Set( parts.filter( ( i ) => 'words' === i.kind ).map( ( i ) => i.name ) ) ].join( ' / ' ).slice( 0, 200 );
			const drawn = `${ head.kind } ${ Math.round( head.w ) } x ${ Math.round( head.h ) }${ text ? `: ${ text }` : head.name ? `: ${ head.name }` : '' }${ parts.length > 1 ? ` (${ parts.length } things)` : '' }`;
			// What the clone has of it names the block a missing thing belongs to.
			const inside = 'draft' === side ? pairs.find( ( [ i, c ] ) => c.id?.block && holds( head, i ) )?.[ 1 ] : null;
			add( 'draft' === side ? [ head, null ] : [ null, head ], 'draft' === side ? 'missing on the clone' : 'not in the draft', 'draft' === side ? drawn : '', 'draft' === side ? '' : drawn, { ...( inside ? evidence( inside ) : {} ), ...( ( group ) => ( group ? { group } : {} ) )( choiceOf( head, items ) ) } );
			run = [];
		};
		inReading.forEach( ( [ i, alone ] ) => ( alone ? ( run.length && ( i.y - ( run.at( -1 ).y + run.at( -1 ).h ) > 40 ) && out(), run.push( i ) ) : out() ) );
		out();
	}
	if ( Math.abs( draft.sideways - clone.sideways ) > TOL ) {
		rows.push( { kind: 'page', region: 'page', name: 'the page', what: 'scrolls sideways', draft: draft.sideways, clone: clone.sideways, at: 0, ref: '', block: '', part: '' } );
	}
	// The part's own ground and, where each side has a ground of its own (a panel), its edge, corners and shadow.
	// Where one side was read as its whole page and the other as the part alone, a box both draw is the part: its look is compared as that box's.
	const partOf = ( one, other ) => other.root.h > 2 * one.root.h && one.items.some( ( i ) => 'box' === i.kind && by.has( i ) && [ 'x', 'y', 'w', 'h' ].every( ( k ) => near( i[ k ], one.root[ k ], 3 ) ) );
	// A box of the whole page as wide as the part, about as tall and looking the same is that part, paired or not.
	const sameIn = ( one, other, prop ) => other.root.h > 2 * one.root.h && other.items.some( ( i ) => 'box' === i.kind && near( i.x, one.root.x, 3 ) && near( i.w, one.root.w, 3 ) && near( i.h, one.root.h, one.root.h / 4 ) && undefined !== i[ prop ] && reads( prop, i[ prop ], one.root.look[ prop ] ) );
	const [ paintD, paintC ] = partOf( draft, clone ) || partOf( clone, draft ) ? [] : [ draft.root.look, clone.root.look ];
	for ( const prop of paintD && paintC ? [ 'ground', 'border', 'corners', 'shadow' ] : [] ) {
		if ( undefined !== paintD[ prop ] && undefined !== paintC[ prop ] && ! reads( prop, paintD[ prop ], paintC[ prop ] ) && solid( paintD[ prop ] ) !== solid( paintC[ prop ] ) && ! sameIn( clone, draft, prop ) && ! sameIn( draft, clone, prop ) ) {
			rows.push( { kind: 'box', region: 'page', name: 'the whole of this part', what: prop, draft: paintD[ prop ], clone: paintC[ prop ], at: Math.round( draft.root.y ), box: [ draft.root, clone.root ].map( ( z ) => [ z.x, z.y, z.w, z.h ].map( Math.round ) ), ...evidence( { id: paintC.id } ) } );
		}
	}
	// The page's own foot: the space under the last thing, where nothing above accounts for the height.
	const kids = groups.get( root ) ?? [];
	const lowest = kids.filter( ( n ) => ! n.fixed ).sort( ( a, b ) => b.d.y + b.d.h - a.d.y - a.d.h )[ 0 ];
	const foot = lowest && [ root.d.y + root.d.h - lowest.d.y - lowest.d.h, root.c.y + root.c.h - Math.max( ...kids.filter( ( n ) => ! n.fixed ).map( ( n ) => n.c.y + n.c.h ) ) ];
	// A part held to the window has no page below it.
	if ( foot && draft.root.h < 4 * Math.max( 1, lowest.d.y + lowest.d.h - draft.root.y ) && ! kept( foot ) && ! only.draft.some( ( i ) => i.y > lowest.d.y + lowest.d.h - 1 ) && ! only.clone.some( ( i ) => i.y > lowest.c.y + lowest.c.h - 1 ) ) {
		add( lowest.pair, 'space below, to the end of the part', ...foot );
	}
	return { rows, words, knockOn, pairs, out, unread, unsure, stretched, unmeasured, rooms, spaced: spacesRound( nodes, pairs ), far: far.map( ( { n, k } ) => ( { name: n.pair[ 0 ].name || nameIn( n.pair[ 0 ], draft ) || n.kind, what: 'y' === k ? 'space above' : 'space before', draft: round( n[ k ].lead[ 0 ] ), clone: round( n[ k ].lead[ 1 ] ), to: n[ k ].before ? n[ k ].before.pair[ 0 ].name || n[ k ].before.kind : '' } ) ), left: left.map( ( { i, side, e } ) => ( { e, i, name: i.name, what: 'draft' === side ? 'missing on the clone' : 'not in the draft', draft: 'draft' === side ? i.kind : '', clone: 'draft' === side ? '' : i.kind } ) ) };
}

// The spaces round every paired thing as they measure on each side, listed or not: Map( the draft's thing, { 'space above', 'space before', 'space
// below' } ), each [ draft, clone ]. A thing whose place is only estimated (a slider's dot) stands against what ends over it and starts under it;
// one that moves by itself, or lies outside what is seen, has none.
function spacesRound( nodes, pairs ) {
	const out = new Map( nodes.map( ( n ) => [ n.pair[ 0 ], { 'space above': n.y.lead, 'space before': n.x.lead, 'space below': n.y.trail, long: { 'space above': n.y.crossed, 'space before': n.x.crossed } } ] ) );
	for ( const [ d, c ] of pairs.filter( ( [ a, b ] ) => ! out.has( a ) && ( a.roughly || b.roughly ) && ! a.moving && ! b.moving && 'all' !== a.cut && 'all' !== b.cut ) ) {
		const facing = nodes.filter( ( n ) => over( n.d, d, 'x' ) > PX_TOL && over( n.c, c, 'x' ) > PX_TOL );
		const above = facing.filter( ( n ) => n.d.y + n.d.h <= d.y + 1 && n.c.y + n.c.h <= c.y + 1 ).reduce( ( a, n ) => ( ! a || n.d.y + n.d.h > a.d.y + a.d.h ? n : a ), null );
		const below1 = facing.filter( ( n ) => n.d.y >= d.y + d.h - 1 && n.c.y >= c.y + c.h - 1 ).reduce( ( a, n ) => ( ! a || n.d.y < a.d.y ? n : a ), null );
		out.set( d, { ...( above ? { 'space above': [ d.y - above.d.y - above.d.h, c.y - above.c.y - above.c.h ] } : {} ), ...( below1 ? { 'space below': [ below1.d.y - d.y - d.h, below1.c.y - c.y - c.h ] } : {} ) } );
	}
	return out;
}

// What one pair of things measures, whether or not a difference is listed: { alike, apart }, the kinds of difference that read the same on both
// sides and, by kind, [ draft, clone ] of those that do not. A kind in neither was not measured on it.
export function measuresOf( [ d, c ], spaces = null ) {
	const alike = [ 'missing on the clone', 'not in the draft', 'words' ];
	const apart1 = {};
	const put = ( kind, a, b, same ) => ( same ? alike.push( kind ) : ( apart1[ kind ] = [ round( a ), round( b ) ] ) );
	const loose = d.roughly || c.roughly || d.moving || c.moving;
	for ( const prop of Object.keys( d ) ) {
		if ( ! PLACE.has( prop ) && undefined !== d[ prop ] && undefined !== c[ prop ] && ! ( loose && /^(cut|corners|shadow|opacity)$/.test( prop ) ) && ! ( 'hint' === prop && ( ! d.hint || ! c.hint ) ) ) {
			put( prop, d[ prop ], c[ prop ], d[ prop ] === c[ prop ] || reads( prop, d[ prop ], c[ prop ] ) || solid( d[ prop ] ) === solid( c[ prop ] ) );
		}
	}
	if ( 'words' === d.kind ) {
		d.lead && c.lead && put( 'line height', d.lead, c.lead, near( d.lead, c.lead ) );
		for ( const kind of d.lines && c.lines ? [ 'lines', 'where its lines break' ] : [] ) {
			put( kind, d.lines, c.lines, d.lines === c.lines );
		}
		put( 'width of its words', d.w, c.w, near( d.w, c.w, 1 ) );
	} else if ( ! d.moving && ! c.moving ) {
		put( 'height', d.h, c.h, near( d.h, c.h, 1 ) );
		put( 'width', d.w, c.w, near( d.w, c.w, 1 ) );
		put( 'size', `${ round( d.w ) } x ${ round( d.h ) }`, `${ round( c.w ) } x ${ round( c.h ) }`, near( d.h, c.h, 1 ) && near( d.w, c.w, 1 ) );
	}
	if ( d.press && c.press ) {
		put( 'height of the part that is pressed', d.press[ 3 ], c.press[ 3 ], near( d.press[ 3 ], c.press[ 3 ], 1 ) );
		put( 'width of the part that is pressed', d.press[ 2 ], c.press[ 2 ], near( d.press[ 2 ], c.press[ 2 ], 1 ) );
	}
	d.sig && c.sig && 'unread' !== d.sig && 'unread' !== c.sig && put( 'icon' === d.kind ? 'drawing' : 'picture shown', d.src || 'one drawing', c.src || 'another drawing', apart( d.sig, c.sig ) < ( 'icon' === d.kind ? 0.09 : 0.07 ) );
	undefined !== d.turn && undefined !== c.turn && put( 'turn', d.turn, c.turn, Math.min( Math.abs( d.turn - c.turn ), 360 - Math.abs( d.turn - c.turn ) ) <= 0.5 );
	for ( const kind of spaces ? [ 'space above', 'space before', 'space below' ].filter( ( k ) => spaces[ k ] ) : [] ) {
		put( kind, ...spaces[ kind ], near( ...spaces[ kind ], 1 ) );
	}
	// How it stands among its neighbours is looked at for everything that has a place among them.
	spaces?.long && alike.push( 'covered by something else', 'how it stands', 'columns', 'level with the others in its row', 'seen only by scrolling to it' );
	return { alike, apart: apart1 };
}

// The words that stand nearest to a thing without a name, so that a person can find it on the page.
const wordsBy = ( i, reading ) => reading.items.filter( ( o ) => 'words' === o.kind && o.name && o.region === i.region && 'all' !== o.cut ).reduce( ( a, o ) => ( ! a || edges( o, i ) < edges( a, i ) ? o : a ), null )?.name.slice( 0, 60 ) ?? '';
// The same for a thing both sides draw: the words of the smallest box they both draw round it, else the words nearest to it on the two sides
// together, never some that only lie by it on one.
const wordsByBoth = ( d, c, pairs ) => {
	const home = pairs.filter( ( [ a, b ] ) => 'box' === a.kind && 'box' === b.kind && a.name && a.name.length <= 60 && holds( a, d ) && holds( b, c ) ).sort( ( a, b ) => area( a[ 0 ] ) - area( b[ 0 ] ) )[ 0 ];
	if ( home ) {
		return home[ 0 ].name;
	}
	const far = ( [ a, b ] ) => edges( a, d ) + edges( b, c );
	return pairs.filter( ( [ a, b ] ) => 'words' === a.kind && a.name && a.region === d.region && 'all' !== a.cut && 'all' !== b.cut ).reduce( ( a, o ) => ( ! a || far( o ) < far( a ) ? o : a ), null )?.[ 0 ].name.slice( 0, 60 ) ?? '';
};
// The words, picture or icon a nameless box is known by: the first named thing in it.
const nameIn = ( i, reading ) => reading.items.find( ( o ) => o !== i && o.name && holds( i, o ) )?.name ?? '';
const holdsLone = ( n, only ) => only.draft.some( ( i ) => ! i.roughly && 'all' !== i.cut && holds( n.d, i ) ) || only.clone.some( ( i ) => ! i.roughly && 'all' !== i.cut && holds( n.c, i ) );
// The height that things one side alone draws (`s`) bring to a box: what no thing both sides draw stands beside, each with the spaces it brings. In a
// space the other side has too, one of the two spaces round it is that space and the other comes with it; where there was less than either, both do.
const lonely = ( n, s, things, kids ) => {
	const o = 'd' === s ? 'c' : 'd';
	const foot = ( i ) => i.y + i.h;
	const straight = things.filter( ( i ) => i !== n[ s ] && holds( n[ s ], i ) && area( i ) < area( n[ s ] ) && ! kids.some( ( k ) => holds( k[ s ], i ) || over( k[ s ], i, 'y' ) > Math.min( k[ s ].h, i.h ) / 2 ) );
	const sets = new Map();
	for ( const i of straight ) {
		const over1 = kids.filter( ( k ) => foot( k[ s ] ) <= i.y + 1 ).sort( ( a, b ) => foot( b[ s ] ) - foot( a[ s ] ) )[ 0 ];
		const under = kids.filter( ( k ) => k[ s ].y >= foot( i ) - 1 ).sort( ( a, b ) => a[ s ].y - b[ s ].y )[ 0 ];
		const at = `${ over1?.order }|${ under?.order }`;
		sets.set( at, { over1, under, of: [ ...( sets.get( at )?.of ?? [] ), i ] } );
	}
	return [ ...sets.values() ].reduce( ( sum, { over1, under, of } ) => {
		const [ from, to ] = [ s, o ].map( ( j ) => [ over1 ? foot( over1[ j ] ) : n[ j ].y, under ? under[ j ].y : foot( n[ j ] ) ] );
		const [ top, low ] = [ Math.min( ...of.map( ( i ) => i.y ) ), Math.max( ...of.map( foot ) ) ];
		const [ above, below, had ] = [ top - from[ 0 ], from[ 1 ] - low, to[ 1 ] - to[ 0 ] ].map( ( v ) => Math.max( 0, v ) );
		return sum + low - top + ( had < Math.min( above, below ) ? above + below - had : Math.min( above, below ) );
	}, 0 );
};
const lone = ( d, c, only ) => only.draft.some( ( b ) => 'box' === b.kind && holds( b, d ) ) || only.clone.some( ( b ) => 'box' === b.kind && holds( b, c ) );
const below = ( n, inner ) => [ 'd', 'c' ].map( ( s ) => n[ s ].y + n[ s ].h - Math.max( ...inner.map( ( k ) => k[ s ].y + k[ s ].h ) ) );
// Everything in the box, taken together, keeps the box's sides: its width is what is in it.
const spanned = ( inner ) => {
	if ( inner.length < 2 ) {
		return false;
	}
	const ends = inner.filter( ( k ) => ! k.x.before );
	return inner.some( ( k ) => ! near( k.x.grew, 0 ) || ! kept( k.x.lead ) ) && ends.some( ( k ) => kept( k.x.lead ) ) && inner.some( ( k ) => ! k.x.after && kept( k.x.trail ) );
};
const unseen = ( n ) => {
	const raw = ( i, box ) => i.y - box.y;
	return near( raw( n.pair[ 0 ], n.in.d ), raw( n.pair[ 1 ], n.in.c ) ) && near( n.in.d.h, n.in.c.h ) && ( ! n.y.after || near( n.y.after.d.y - n.pair[ 0 ].y, n.y.after.c.y - n.pair[ 1 ].y ) );
};
// What is in a box gives it its width only where something in it is wide by itself: words, or the spaces of a box one
// row high. A box in it that merely fills it grew because it did.
const pushes = ( n, groups, row = true ) => {
	const inner = groups.get( n ) ?? [];
	if ( ! ( inner.some( ( k ) => kept( k.x.lead ) && kept( k.x.trail ) && ! near( k.x.grew, 0 ) ) || spanned( inner ) ) ) {
		return false;
	}
	const itself = ( k ) => ( 'box' === k.kind ? pushes( k, groups, 1 === inner.length ) : 'words' !== k.kind || ( 1 === k.d.lines && 1 === k.c.lines ) );
	return inner.some( ( k ) => ! near( k.x.grew, 0 ) && itself( k ) ) || ( row && inner.every( ( k ) => over( k.d, inner[ 0 ].d, 'y' ) > PX_TOL ) );
};
// A thing cut off by a different amount because it, or what cuts it, stands or measures differently: that has its own row.
const cutElsewhere = ( n, d, c ) => ! n || ! near( d.w, c.w ) || ! near( d.h, c.h ) || ! near( d.x, c.x );

