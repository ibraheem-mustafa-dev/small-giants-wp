// The walker's automatic check (GAP-CHECKLIST.md section 12): aligns every painted word of the
// draft with the live page's, then reports what no config has to name: words on one side only, words
// that moved against their neighbour, text styles, and controls cut off at a clipping edge. Controls
// are paired only for that last check: a draft and a live page build the same control from different
// elements (a swatch button against a label and input), so their presence, size and place are left to
// the words around them, the named pairs and the screenshot review.
import { sameValue, sameDecoration, borderColourIrrelevant } from './compare.mjs';
import { lcsPairs, repairRepeats } from './auto-align.mjs';
import { shrunkToFit } from './text-shrink.mjs';
import { bestContrast, MIN_RATIO, LOST } from './glyph-contrast.mjs';

// Consecutive indices grouped into runs: [[3,4,5],[9]].
const runsOf = ( idx ) => idx.reduce( ( out, i ) => {
	const last = out[ out.length - 1 ];
	if ( last && last[ last.length - 1 ] === i - 1 ) {
		last.push( i );
	} else {
		out.push( [ i ] );
	}
	return out;
}, [] );
const quote = ( ws ) => `"${ ws.map( ( w ) => w.t ).join( ' ' ).slice( 0, 60 ) }"`;

// Words matched in reading order, then words that moved to another place in the DOM: runs of two or
// more, or a word found once among the leftovers on each side (a lone common word is not paired across
// the page).
export function matchWords( dw, lw ) {
	const first = lcsPairs( dw.map( ( w ) => w.t ), lw.map( ( w ) => w.t ) );
	if ( ! first ) {
		return null;
	}
	const usedD = new Set( first.map( ( p ) => p[ 0 ] ) );
	const usedL = new Set( first.map( ( p ) => p[ 1 ] ) );
	const restD = dw.map( ( w, i ) => i ).filter( ( i ) => ! usedD.has( i ) );
	const restL = lw.map( ( w, i ) => i ).filter( ( i ) => ! usedL.has( i ) );
	const second = ( lcsPairs( restD.map( ( i ) => dw[ i ].t ), restL.map( ( i ) => lw[ i ].t ) ) || [] ).map( ( [ a, b ] ) => [ restD[ a ], restL[ b ] ] );
	const count = ( idx, words ) => idx.reduce( ( m, i ) => m.set( words[ i ].t, ( m.get( words[ i ].t ) || 0 ) + 1 ), new Map() );
	const onceD = count( restD, dw );
	const onceL = count( restL, lw );
	// A lone word pairs only as itself moved: unique among the leftovers and in the same type ("9" in a
	// card's stars and "9" in a filter heading, or a brand name in a list and on a card, never pair).
	const sameLone = ( a, b ) => 1 === onceD.get( a.t ) && 1 === onceL.get( b.t ) && a.fs === b.fs && a.ff === b.ff;
	const kept = second.filter( ( p, i ) => {
		const linked = ( q ) => q && Math.abs( q[ 0 ] - p[ 0 ] ) === 1 && Math.abs( q[ 1 ] - p[ 1 ] ) === 1;
		return linked( second[ i - 1 ] ) || linked( second[ i + 1 ] ) || sameLone( dw[ p[ 0 ] ], lw[ p[ 1 ] ] );
	} );
	// Blocks that crossed each other in the DOM: a leftover run on each side with the same words.
	const taken = new Set( [ ...first, ...kept ].flatMap( ( p ) => [ `d${ p[ 0 ] }`, `l${ p[ 1 ] }` ] ) );
	const leftRuns = ( words, tag ) => runsOf( words.map( ( w, i ) => i ).filter( ( i ) => ! taken.has( tag + i ) ) );
	const liveRuns = leftRuns( lw, 'l' );
	const crossed = [];
	const draftRuns = leftRuns( dw, 'd' );
	const textOf = ( run, words ) => run.map( ( i ) => words[ i ].t ).join( ' ' );
	// Where the run should land on live: just after the live partner of the matched word before it.
	const partner = new Map( [ ...first, ...kept ] );
	const expected = ( run ) => {
		for ( let i = run[ 0 ] - 1; i >= 0; i-- ) {
			if ( partner.has( i ) ) {
				return partner.get( i ) + 1;
			}
		}
		return 0;
	};
	for ( const run of draftRuns ) {
		const text = textOf( run, dw );
		// Of several live runs with the same words ("from £59" on two cards), the one nearest where it should be.
		let k = -1;
		liveRuns.forEach( ( lr, n ) => {
			if ( lr && textOf( lr, lw ) === text && ( k < 0 || Math.abs( lr[ 0 ] - expected( run ) ) < Math.abs( liveRuns[ k ][ 0 ] - expected( run ) ) ) ) {
				k = n;
			}
		} );
		// One word pairs only when it is the only leftover run with that text on each side (a brand name on
		// a card chip and in the filter list must not pair across the page).
		const single = 1 === run.length && ( draftRuns.filter( ( r ) => textOf( r, dw ) === text ).length > 1 || liveRuns.filter( ( r ) => r && textOf( r, lw ) === text ).length > 1
			|| ( k >= 0 && ! ( dw[ run[ 0 ] ].fs === lw[ liveRuns[ k ][ 0 ] ].fs && dw[ run[ 0 ] ].ff === lw[ liveRuns[ k ][ 0 ] ].ff ) ) );
		if ( k >= 0 && ! single ) {
			run.forEach( ( i, n ) => crossed.push( [ i, liveRuns[ k ][ n ] ] ) );
			liveRuns[ k ] = null;
		}
	}
	return repairRepeats( dw, lw, [ ...first, ...kept, ...crossed ].sort( ( a, b ) => a[ 0 ] - b[ 0 ] ) );
}

const STYLE_KEYS = [ 'fs', 'fw', 'ff', 'fst', 'tt', 'ls', 'lh', 'c', 'td', 'tsh' ];
const STYLE_NAMES = { fs: 'font-size', fw: 'font-weight', ff: 'font-family', fst: 'font-style', tt: 'text-transform', ls: 'letter-spacing', lh: 'line-height', c: 'color', td: 'text-decoration', tsh: 'text-shadow' };
const px0 = ( v ) => ( 'normal' === v ? '0px' : v );
const sameStyle = ( k, a, b, tol ) => {
	if ( 'td' === k ) {
		return sameDecoration( a, b );
	}
	return 'ls' === k ? sameValue( 'letter-spacing', px0( a ), px0( b ), tol.px ) : sameValue( STYLE_NAMES[ k ], a, b, tol.px );
};

// A word of a button label shrunk to fit where the draft cuts it (text-shrink.mjs): its size, and a line height or
// letter spacing in proportion to it, are the one difference meant.
const shrunkWord = ( d, l, k ) => {
	const [ x, y ] = [ parseFloat( d.fs ), parseFloat( l.fs ) ];
	return [ 'fs', 'lh', 'ls' ].includes( k ) && shrunkToFit( d, l, x, y ) && ( 'fs' === k || Math.abs( parseFloat( d[ k ] ) / x - parseFloat( l[ k ] ) / y ) < 0.01 );
};

// A config's `auto.normalise` ([{ side: 'draft'|'live'|'both', from: /re/, to, reason }]) rewrites words
// before matching: a decided difference (pennies on every price) stops being reported word by word.
function normalise( X, side, rules ) {
	const mine = ( rules || [] ).filter( ( r ) => ! r.side || 'both' === r.side || side === r.side );
	return mine.length ? { ...X, words: X.words.map( ( w ) => ( { ...w, t: mine.reduce( ( t, r ) => t.replace( r.from, r.to ), w.t ) } ) ) } : X;
}

// Returns [{ kind: 'auto', key, draft, live }] for one state at one width. `opts`: move, box and px
// tolerances, the config's normalise rules, and `dropped( words )`: whether a run of draft words the live page lacks was left out on purpose.
export function compareAuto( D, L, opts = {} ) {
	const t = { move: 4, box: 3, px: 0.5, ...opts };
	const rows = [];
	const seen = new Map();
	const add = ( key, draft, live ) => {
		const n = ( seen.get( key ) || 0 ) + 1;
		seen.set( key, n );
		rows.push( { kind: 'auto', key: n > 1 ? `${ key } #${ n }` : key, draft, live } );
	};
	if ( ! D || ! L ) {
		return rows;
	}
	// Both sides show a modal: compare what is in it, not the page behind.
	if ( D.words.some( ( w ) => w.m ) && L.words.some( ( w ) => w.m ) ) {
		const only = ( x ) => ( { ...x, words: x.words.filter( ( w ) => w.m ), controls: x.controls.filter( ( c ) => c.m ), interactives: ( x.interactives || [] ).filter( ( c ) => c.m ) } );
		D = only( D );
		L = only( L );
	}
	D = normalise( D, 'draft', opts.normalise );
	L = normalise( L, 'live', opts.normalise );
	const pairs = matchWords( D.words, L.words );
	if ( ! pairs ) {
		add( 'align', `${ D.words.length } words`, `${ L.words.length } words: too different to align word by word` );
		return rows;
	}
	const inD = new Set( pairs.map( ( p ) => p[ 0 ] ) );
	const inL = new Set( pairs.map( ( p ) => p[ 1 ] ) );
	for ( const run of runsOf( D.words.map( ( w, i ) => i ).filter( ( i ) => ! inD.has( i ) ) ) ) {
		const words = run.map( ( i ) => D.words[ i ] );
		opts.dropped?.( words ) || add( `text-missing ${ quote( words ) }`, 'shown', 'missing' );
	}
	for ( const run of runsOf( L.words.map( ( w, i ) => i ).filter( ( i ) => ! inL.has( i ) ) ) ) {
		add( `text-extra ${ quote( run.map( ( i ) => L.words[ i ] ) ) }`, 'missing', 'shown' );
	}

	// Position: each word's offset from the previous matched word (fixed layers compared on their own).
	// Across words on one side only, the vertical offset follows their height (made-up stars against "No
	// reviews yet" push every price down), so there only a horizontal break is reported.
	for ( const fixed of [ false, true ] ) {
		let prev = null;
		for ( const [ di, li ] of pairs.filter( ( [ di ] ) => D.words[ di ].fixed === fixed ) ) {
			const d = D.words[ di ];
			const l = L.words[ li ];
			if ( prev ) {
				const rd = [ d.x - prev.d.x, d.y - prev.d.y ];
				const rl = [ l.x - prev.l.x, l.y - prev.l.y ];
				const across = di !== prev.di + 1 || li !== prev.li + 1;
				if ( Math.abs( rd[ 0 ] - rl[ 0 ] ) > t.move || ( ! across && Math.abs( rd[ 1 ] - rl[ 1 ] ) > t.move ) ) {
					const next = pairs.filter( ( p ) => p[ 0 ] > di ).slice( 0, 3 ).map( ( p ) => D.words[ p[ 0 ] ] );
					add( `moved "${ prev.d.t } → ${ [ d, ...next ].map( ( w ) => w.t ).join( ' ' ).slice( 0, 50 ) }"${ fixed ? ' (fixed layer)' : '' }`, `${ rd[ 0 ] },${ rd[ 1 ] }`, `${ rl[ 0 ] },${ rl[ 1 ] }` );
				}
			}
			prev = { d, l, di, li };
		}
	}

	// Text style: consecutive words sharing the same difference make one row.
	for ( const k of STYLE_KEYS ) {
		let run = null;
		const flush = () => run && add( `style:${ STYLE_NAMES[ k ] } ${ quote( run.ws ) }`, run.d, run.l );
		for ( const [ di, li ] of pairs ) {
			const a = D.words[ di ][ k ];
			const b = L.words[ li ][ k ];
			if ( sameStyle( k, a, b, t ) || shrunkWord( D.words[ di ], L.words[ li ], k ) ) {
				flush();
				run = null;
			} else if ( run && run.d === a && run.l === b && run.last === di - 1 ) {
				run.ws.push( D.words[ di ] );
				run.last = di;
			} else {
				flush();
				run = { d: a, l: b, ws: [ D.words[ di ] ], last: di };
			}
		}
		flush();
	}
	compareLinkCoverage( D, L, pairs, add );
	rows.push( ...compareControls( D, L, pairs, t, add ) );
	compareInteractive( D, L, t, add );
	return rows;
}

// Link coverage (GAP-CHECKLIST.md section 24): the same matched words must sit inside a link on both sides. Consecutive
// words with the same difference make one row: `link-missing` (a link in the draft, plain on live) or `link-extra` (plain
// in the draft, a link on live). The walker cannot know whether the block has a link setting, so a row says only that
// one side links the words and the other does not; links.mjs::compareLinks never sees this (it drops the draft's "#" links).
function compareLinkCoverage( D, L, pairs, add ) {
	for ( const [ draftLinked, key ] of [ [ true, 'link-missing' ], [ false, 'link-extra' ] ] ) {
		let run = null;
		const flush = () => run && add( `${ key } ${ quote( run ) }`, draftLinked ? 'link' : 'plain', draftLinked ? 'plain' : 'link' );
		let last = -2;
		for ( const [ di, li ] of pairs ) {
			const differs = !! D.words[ di ].lk === draftLinked && !! L.words[ li ].lk !== draftLinked;
			if ( ! differs ) {
				flush();
				run = null;
			} else if ( run && last === di - 1 ) {
				run.push( D.words[ di ] );
			} else {
				flush();
				run = [ D.words[ di ] ];
			}
			last = differs ? di : -2;
		}
		flush();
	}
}

// Focus and press feedback of every interactive element (GAP-CHECKLIST.md section 23). state-passes.mjs::readInteractives
// reads, for the first 60 interactive elements of a state on each side, the element at rest, with focus forced and with
// :active forced. A draft element pairs with the live element of the same type and name, in reading order; a property
// differs when it moves off its rest value on at least one side and the two end values differ. Rows are
// `focus:<property> "<name>"` and `active:<property> "<name>"`, kind auto. An outline's width, colour and offset paint
// nothing while its style is none, so they are no row while either side's style is none. A border colour is no row
// where the draft's border is unpainted in that state, a style where neither side has a width
// (compare.mjs::borderColourIrrelevant), once the pass reads the border width; a pass that did not read it leaves the
// colour compared.
export const INTERACTIVE_CAP = 60;
export function pairInteractives( D, L ) {
	const taken = new Set();
	const out = [];
	for ( const d of D.interactives || [] ) {
		const j = ( L.interactives || [] ).findIndex( ( l, k ) => ! taken.has( k ) && l.type === d.type && l.name === d.name );
		if ( j >= 0 ) {
			taken.add( j );
			out.push( [ d, L.interactives[ j ] ] );
		}
	}
	return out;
}
export function compareInteractive( D, L, t, add ) {
	const none = ( s ) => 'none' === s?.[ 'outline-style' ];
	for ( const [ d, l ] of pairInteractives( D, L ) ) {
		for ( const state of [ 'focus', 'active' ] ) {
			if ( ! d[ state ] || ! l[ state ] ) {
				continue;
			}
			const moved = ( s, k ) => ! s.rest || ! sameValue( k, s.rest[ k ], s[ state ][ k ], t.px );
			for ( const k of Object.keys( d[ state ] ) ) {
				if ( ! ( moved( d, k ) || moved( l, k ) ) || ( /^outline-(width|color|offset)$/.test( k ) && ( none( d[ state ] ) || none( l[ state ] ) ) ) || borderColourIrrelevant( k, { ...d.rest, ...d[ state ] }, { ...l.rest, ...l[ state ] } ) ) {
					continue;
				}
				if ( ! sameValue( k, d[ state ][ k ], l[ state ][ k ], t.px ) ) {
					add( `${ state }:${ k } "${ d.type }${ d.name ? ` ${ d.name }` : '' }"`, d[ state ][ k ], l[ state ][ k ] );
				}
			}
		}
	}
}

// The word nearest a control on its own side (edge to edge, same fixed layer): its anchor.
function anchorOf( c, words ) {
	let best = -1;
	let bestDist = Infinity;
	words.forEach( ( w, i ) => {
		if ( w.fixed !== c.fixed ) {
			return;
		}
		const dx = Math.max( 0, w.x - ( c.x + c.w ), c.x - ( w.x + w.w ) );
		const dy = Math.max( 0, w.y - ( c.y + c.h ), c.y - ( w.y + w.h ) );
		const dist = Math.hypot( dx, dy );
		if ( dist < bestDist ) {
			bestDist = dist;
			best = i;
		}
	} );
	return best;
}

// Controls and media: a draft control pairs with the live control of its type anchored to the matched
// partner of its own anchor word (so one missing row does not shift every later pairing); the rest pair
// by type in reading order.
function pairControls( D, L, pairs ) {
	const partner = new Map( pairs );
	const da = D.controls.map( ( c ) => anchorOf( c, D.words ) );
	const la = L.controls.map( ( c ) => anchorOf( c, L.words ) );
	const used = new Set();
	const cp = [];
	D.controls.forEach( ( d, i ) => {
		const target = partner.get( da[ i ] );
		if ( undefined === target ) {
			return;
		}
		let best = null;
		L.controls.forEach( ( l, j ) => {
			if ( used.has( j ) || l.type !== d.type || la[ j ] !== target ) {
				return;
			}
			const off = Math.abs( ( l.x - L.words[ target ].x ) - ( d.x - D.words[ da[ i ] ].x ) ) + Math.abs( ( l.y - L.words[ target ].y ) - ( d.y - D.words[ da[ i ] ].y ) );
			if ( ! best || off < best.off ) {
				best = { j, off };
			}
		} );
		if ( best ) {
			used.add( best.j );
			cp.push( [ i, best.j ] );
		}
	} );
	const restD = D.controls.map( ( c, i ) => i ).filter( ( i ) => ! cp.some( ( p ) => p[ 0 ] === i ) );
	const restL = L.controls.map( ( c, j ) => j ).filter( ( j ) => ! used.has( j ) );
	const rest = ( lcsPairs( restD.map( ( i ) => D.controls[ i ].type ), restL.map( ( j ) => L.controls[ j ].type ) ) || [] ).map( ( [ a, b ] ) => [ restD[ a ], restL[ b ] ] );
	return { cp: [ ...cp, ...rest ].sort( ( a, b ) => a[ 0 ] - b[ 0 ] ) };
}

// A control flush with a clipping edge whose ink is cut there on one side only (a range handle).
function compareControls( D, L, pairs, t, add ) {
	const { cp } = pairControls( D, L, pairs );
	const name = ( c ) => `${ c.type }${ c.label ? ` "${ c.label }"` : '' }`;
	for ( const [ di, li ] of cp ) {
		const d = D.controls[ di ];
		const l = L.controls[ li ];
		if ( d.cut !== undefined && l.cut !== undefined && d.cut !== l.cut ) {
			add( `clipped ${ name( d ) }`, d.cut || 'whole', l.cut || 'whole' );
		}
	}
	return [];
}

// The words check: the short list of the draft's words the clone does not show, words only the clone shows, words that cannot be
// read against their ground and words in another font. It works on whole texts (lib/glyph-contrast.mjs::collectText), not on
// their order: a text is present when its letters stand anywhere in the other side's page, however that side splits it into
// elements, orders it or slides it out of view.

const MONTH = '(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|ust|t|tember|ober|ember)?';
const DAY = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|satur|sun)(?:day)?,? )?';
// Values that change with the day or the stock: a text that is nothing else is set aside, inside a longer text they match each other.
const DYNAMIC = [
	new RegExp( `\\b${ DAY }\\d{1,2}(?:st|nd|rd|th)? ${ MONTH }\\b(?:,? \\d{4})?`, 'g' ),
	new RegExp( `\\b${ DAY }${ MONTH } \\d{1,2}(?:st|nd|rd|th)?\\b,?(?: \\d{4})?`, 'g' ),
	new RegExp( `\\b${ MONTH } \\d{4}\\b`, 'g' ),
	/[£$€] ?\d[\d,]*(?:\.\d+)?/g,
	/\b\d+ (?=(?:in stock|left)\b)/g,
	// The position in a counter (slide 2 of 5, 0 of 800 characters); the total is words.
	/(?<![\d.])\d+(?= ?\/ ?\d+\b)/g,
];
const MONTH_ONLY = new RegExp( `^${ MONTH }$` );

const plainText = ( text, rules ) => rules.reduce( ( t, r ) => t.replace( r.from, r.to ), text.toLowerCase() ).replace( /[‘’]/g, "'" ).replace( /[“”]/g, '"' ).replace( /[–—]/g, '-' ).replace( /\s+/g, ' ' ).trim();
const maskText = ( plain ) => DYNAMIC.reduce( ( t, r ) => t.replace( r, '#' ), plain );
const bare = ( t ) => t.replace( /\s+/g, '' );
// A text with a letter or a digit is words; a lone mark (a bullet, an arrow, a currency sign) is not listed.
const WORDY = /[\p{L}\p{N}]/u;

// A text as it is matched: lower case, plain quotes and dashes, dynamic values masked, no spaces. Null for a text that is only dynamic.
export function textKey( text, rules = [] ) {
	const masked = maskText( plainText( text, rules ) );
	return MONTH_ONLY.test( masked ) || /^[#\s.,:;|/()+-]*$/.test( masked ) && masked.includes( '#' ) ? null : bare( masked );
}

// How many times a run's words stand in a side: inside its joined letters, masked or as written (one side may split a price
// into several elements). A key too short to be told from a part of a word counts whole texts, and is there at all when any
// text holds it as a word.
const copies = ( r, side ) => {
	if ( r.k.length >= 4 ) {
		return Math.max( side.stream.split( r.k ).length, side.written.split( r.raw ).length ) - 1;
	}
	return side.words.has( r.raw ) ? Infinity : side.whole.get( r.k ) || 0;
};
const sideOf = ( runs, rules ) => {
	const plain = runs.map( ( r ) => plainText( r.t, rules ) );
	// A number standing after a lone currency sign is the rest of a price split over two elements.
	const price = ( i ) => /^[£$€]$/.test( plain[ i - 1 ] ) && /^\d[\d,.]*$/.test( plain[ i ] );
	const keyed = runs.map( ( r, i ) => ( { ...r, k: price( i ) ? null : textKey( r.t, rules ), raw: bare( plain[ i ] ) } ) ).filter( ( r ) => r.k && WORDY.test( r.t ) );
	const whole = keyed.reduce( ( m, r ) => m.set( r.k, ( m.get( r.k ) || 0 ) + 1 ), new Map() );
	const words = new Set( plain.flatMap( ( t ) => t.split( /[^\p{L}\p{N}]+/u ) ) );
	return { runs: keyed, whole, words, stream: bare( maskText( plain.join( ' ' ) ) ), written: bare( plain.join( ' ' ) ) };
};
const FADED = 0.1;
const seenBy = ( r ) => ! r.off && r.opacity >= FADED;
const ratioOf = ( r ) => ( r.opacity < FADED ? 1 : bestContrast( { colours: r.colour ? [ r.colour ] : [], ground: r.ground } )?.ratio ?? null );
const cut = ( t ) => `"${ t.toLowerCase().slice( 0, 60 ) }"`;

// Returns [{ kind: 'words', key, draft, live }] for one state at one width. `opts.normalise`: the config's auto.normalise rules.
export function compareText( D, L, opts = {} ) {
	if ( ! D || ! L ) {
		return [];
	}
	const inModal = D.some( ( r ) => r.m && seenBy( r ) ) && L.some( ( r ) => r.m && seenBy( r ) );
	const mine = ( runs, side ) => sideOf( inModal ? runs.filter( ( r ) => r.m ) : runs, ( opts.normalise || [] ).filter( ( r ) => ! r.side || 'both' === r.side || side === r.side ) );
	const [ d, l ] = [ mine( D, 'draft' ), mine( L, 'live' ) ];
	const rows = [];
	const add = ( key, draft, live ) => rows.push( { kind: 'words', key, draft, live } );
	// Missing and extra: more copies in view on one side than the other renders at all. A moving strip repeats itself: once is enough.
	const oneWay = ( from, to, row ) => {
		const done = new Set();
		for ( const r of from.runs.filter( seenBy ) ) {
			if ( done.has( r.k ) ) {
				continue;
			}
			done.add( r.k );
			const shown = r.moving ? 1 : from.runs.filter( ( x ) => x.k === r.k && seenBy( x ) && ! x.parked ).length;
			const there = copies( r, to );
			if ( there < shown ) {
				row( r, there, shown );
			}
		}
	};
	oneWay( d, l, ( r, there, shown ) => add( `missing ${ cut( r.t ) }`, 'shown', there ? `${ there } of ${ shown }` : 'missing' ) );
	oneWay( l, d, ( r, there, shown ) => add( `extra ${ cut( r.t ) }`, there ? `${ there } of ${ shown }` : 'missing', 'shown' ) );
	// The draft's texts of the same words: a whole one, else one holding them.
	const twins = ( k ) => {
		const same = d.runs.filter( ( x ) => x.k === k );
		return same.length || k.length < 4 ? same : d.runs.filter( ( x ) => x.k.includes( k ) );
	};
	const fonts = new Map();
	const judged = new Set();
	for ( const r of l.runs.filter( ( x ) => ! x.off && ( x.opacity >= FADED || ! x.parked ) ) ) {
		const theirs = twins( r.k );
		const ratio = ratioOf( r );
		if ( null !== ratio && ratio < MIN_RATIO && ! judged.has( r.k ) ) {
			// The draft decides: its clearest copy of these words. Words no draft text holds are judged only when they are lost in their ground.
			const best = Math.max( -1, ...theirs.filter( ( x ) => ! x.off ).map( ( x ) => ratioOf( x ) ?? MIN_RATIO ) );
			// A copy the draft fades out too (a slide waiting its turn) is no fault.
			const waiting = r.opacity < FADED && theirs.some( ( x ) => x.opacity < FADED );
			const worse = best < 0 ? ratio < LOST && r.opacity >= FADED : best >= ratio * 1.3 && best >= LOST;
			if ( worse && ! waiting && ! l.runs.some( ( x ) => x !== r && x.k === r.k && seenBy( x ) && ( ratioOf( x ) ?? MIN_RATIO ) >= MIN_RATIO ) ) {
				judged.add( r.k );
				add( `unreadable ${ cut( r.t ) }`, best < 0 ? 'not in the draft' : `${ best }:1`, r.opacity < FADED ? 'faded out (opacity 0)' : `${ ratio }:1 (${ r.colour } on ${ r.ground })` );
			}
		}
		if ( r.opacity >= FADED && theirs.length && ! theirs.some( ( x ) => x.font === r.font ) ) {
			const pair = `${ theirs[ 0 ].font } -> ${ r.font }`;
			fonts.set( pair, ( fonts.get( pair ) || new Set() ).add( r.t.toLowerCase().slice( 0, 30 ) ) );
		}
	}
	for ( const [ pair, texts ] of fonts ) {
		const [ was, now ] = pair.split( ' -> ' );
		add( `font ${ pair }`, was, `${ now }: ${ [ ...texts ].slice( 0, 4 ).map( ( t ) => `"${ t }"` ).join( ', ' ) }${ texts.size > 4 ? ` and ${ texts.size - 4 } more` : '' }` );
	}
	return rows;
}

// What moves on hover, draft against live (hover-subjects.mjs::collectHoverMoves). Subjects pair by their words; inside a
// pair each draft move needs a live move of the same words travelling and growing alike, and the reverse.
const still = ( m ) => Math.abs( m.dx ) < 0.75 && Math.abs( m.dy ) < 0.75 && Math.abs( m.sx - 1 ) < 0.008 && Math.abs( m.sy - 1 ) < 0.008;
// A long travel is compared by its share: a turned box reads a pixel either way.
const near = ( x, y ) => Math.abs( x - y ) <= Math.max( 0.75, 0.1 * Math.max( Math.abs( x ), Math.abs( y ) ) );
const alike = ( a, b ) => near( a.dx, b.dx ) && near( a.dy, b.dy ) && Math.abs( a.sx - b.sx ) <= 0.01 && Math.abs( a.sy - b.sy ) <= 0.01;
const travel = ( m ) => {
	const grows = Math.abs( m.sx - 1 ) >= 0.008 || Math.abs( m.sy - 1 ) >= 0.008;
	const size = Math.abs( m.sx - m.sy ) < 0.008 ? `x${ m.sx }` : `x${ m.sx } by ${ m.sy }`;
	return [ Math.abs( m.dx ) >= 0.75 || Math.abs( m.dy ) >= 0.75 ? `moves ${ m.dx }, ${ m.dy }px` : '', grows ? `resizes ${ size }` : '' ].filter( Boolean ).join( ' and ' );
};
const sameWords = ( a, b ) => a === b || ( Math.min( a.length, b.length ) >= 6 && ( a.includes( b ) || b.includes( a ) ) );
const wordsOf = ( t ) => t.replace( /[‘’]/g, "'" ).replace( /[–—]/g, '-' ).replace( /[^\p{L}\p{N}'-]+/gu, '' );
// The share of the shorter name's words that the other holds, when at least three: one card whose small print differs.
const shared = ( a, b ) => {
	const [ x, y ] = [ a, b ].map( ( t ) => new Set( t.split( /\s+/ ).map( wordsOf ).filter( Boolean ) ) );
	const both = [ ...x ].filter( ( w ) => y.has( w ) ).length;
	return both >= 3 ? both / Math.min( x.size, y.size ) : 0;
};
const twinOf = ( x, list, key ) => {
	const k = wordsOf( x[ key ] );
	return list.find( ( y ) => wordsOf( y[ key ] ) === k ) || list.find( ( y ) => sameWords( wordsOf( y[ key ] ), k ) )
		|| list.map( ( y ) => [ shared( x[ key ], y[ key ] ), y ] ).filter( ( [ n ] ) => n >= 0.7 ).sort( ( p, q ) => q[ 0 ] - p[ 0 ] )[ 0 ]?.[ 1 ];
};

// Returns [{ kind: 'hover-move', key, draft, live }].
export function compareMoves( D, L ) {
	if ( ! D || ! L ) {
		return [];
	}
	// One row per difference in travel (of the pointed element, or of another one), naming where it shows: one rule moves many cards.
	const found = new Map();
	const add = ( subject, what, draft, live ) => {
		const moved = what === subject ? 'itself' : `"${ what }"`;
		const id = [ what === subject, draft, live ].join( '|' );
		const row = found.get( id ) || found.set( id, { subjects: [], moved, draft, live } ).get( id );
		row.subjects.includes( subject ) || row.subjects.push( subject );
	};
	const moving = ( s ) => ( s?.moves || [] ).filter( ( m ) => ! still( m ) );
	const used = new Set();
	for ( const d of D ) {
		const l = twinOf( d, L.filter( ( x ) => ! used.has( x ) ), 'name' );
		if ( l ) {
			used.add( l );
		}
		if ( d.unreached || l?.unreached ) {
			continue;
		}
		const theirs = moving( l );
		for ( const m of moving( d ) ) {
			// The same words travelling alike, else any like travel of a picture or bare box, else the same words travelling otherwise.
			const match = theirs.find( ( x ) => alike( x, m ) && sameWords( wordsOf( x.what ), wordsOf( m.what ) ) )
				|| theirs.find( ( x ) => alike( x, m ) && ( [ 'picture', 'box' ].includes( x.what ) || [ 'picture', 'box' ].includes( m.what ) ) );
			if ( match ) {
				theirs.splice( theirs.indexOf( match ), 1 );
				continue;
			}
			const other = theirs.find( ( x ) => x.what === m.what ) || twinOf( m, theirs, 'what' );
			other && theirs.splice( theirs.indexOf( other ), 1 );
			// The same travel under different words is not a fault.
			if ( other && alike( other, m ) ) {
				continue;
			}
			add( d.name, m.what, travel( m ), other ? travel( other ) : l ? 'does not move' : 'nothing with a hover look has these words' );
		}
		for ( const m of theirs ) {
			add( d.name, m.what, 'does not move', travel( m ) );
		}
	}
	for ( const l of L.filter( ( x ) => ! used.has( x ) ) ) {
		for ( const m of moving( l ) ) {
			add( l.name, m.what, 'nothing with a hover look has these words', travel( m ) );
		}
	}
	return [ ...found.values() ].map( ( { subjects, moved, draft, live } ) => {
		const shown = subjects.slice( 0, 3 ).map( ( t ) => `"${ t.slice( 0, 30 ) }"` ).join( ', ' );
		return { kind: 'hover-move', key: `hover ${ shown }${ subjects.length > 3 ? ` and ${ subjects.length - 3 } more` : '' }: ${ moved }`, draft, live };
	} );
}
