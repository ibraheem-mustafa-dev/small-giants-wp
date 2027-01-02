// What moves on a page while a visitor scrolls it, read the same way on the draft and on the clone, and how the two are held
// against each other. What is read is the result a visitor sees, frame by frame (how far a thing slides, grows, turns and
// fades), never the means: an entrance may be a keyframe rule, a script's animate(), a transition or a library that writes
// the style itself. Loops are told from movements that happen once.

// In the page, before its own scripts: watches every element that is animated, or whose own style is written, and keeps the
// range each of its values covers.
export function watchMovement() {
	const seen = ( window.__moves = new Map() );
	const LATE_MS = 1500;
	const LATER = ' later';
	const began = new WeakMap();
	const ENDS_MS = 4000;
	const held = ( n ) => n instanceof Element && ( /^(fixed|sticky)$/.test( getComputedStyle( n ).position ) || held( n.parentElement ) );
	const KNOWN_ABOUT = /^(offset|computedOffset|easing|composite)$/;
	const KNOWN = /^(transform|translate|scale|rotate|opacity|offset|computedOffset|easing|composite)$/;
	const take = ( el, pseudo = '' ) => {
		const of = seen.get( el ) ?? seen.set( el, {} ).get( el );
		return ( of[ pseudo ] ??= { loops: false, min: {}, max: {}, also: {} } );
	};
	// Where a style puts a thing: how far it is moved (px), how large it is drawn, how it is turned, how see-through it is.
	const placed = ( c, el ) => {
		const m = new DOMMatrix( 'none' === c.transform ? '' : c.transform );
		const [ x = 0, y = 0 ] = 'none' === c.translate ? [] : c.translate.split( ' ' ).map( ( v, i ) => ( v.endsWith( '%' ) ? ( parseFloat( v ) / 100 ) * ( i ? el.offsetHeight : el.offsetWidth ) : parseFloat( v ) ) );
		const own = 'none' === c.scale ? 1 : parseFloat( c.scale );
		const turn = 'none' === c.rotate ? 0 : parseFloat( c.rotate ) || 0;
		return { x: m.e + x, y: m.f + y, wide: Math.hypot( m.a, m.b ) * own, tall: Math.hypot( m.c, m.d ) * own, turn: ( Math.atan2( m.b, m.a ) * 180 ) / Math.PI + turn, opacity: parseFloat( c.opacity ) };
	};
	const note = ( s, v ) => {
		for ( const k in v ) {
			s.min[ k ] = Math.min( s.min[ k ] ?? v[ k ], v[ k ] );
			s.max[ k ] = Math.max( s.max[ k ] ?? v[ k ], v[ k ] );
		}
	};
	// The ends a movement states itself: a busy machine can draw its first frame when it is half done.
	const stated = ( s, el, pseudo, effect ) => {
		const c = getComputedStyle( el, pseudo || null );
		for ( const k of effect.getKeyframes() ) {
			Object.keys( k ).filter( ( p ) => ! KNOWN.test( p ) ).forEach( ( p ) => ( s.also[ p ] ??= new Set() ) );
			const at = Object.fromEntries( [ 'transform', 'translate', 'scale', 'rotate', 'opacity' ].map( ( p ) => [ p, undefined === k[ p ] ? c[ p ] : String( k[ p ] ) ] ) );
			try {
				new DOMMatrix( 'none' === at.transform ? '' : at.transform );
			} catch ( e ) {
				// A move stated in shares of the thing's own size has no matrix: what is drawn is read instead, as for a distance that is no number.
				at.transform = c.transform;
			}
			const v = placed( at, el );
			Object.values( v ).every( Number.isFinite ) ? note( s, v ) : Number.isFinite( v.opacity ) && note( s, { opacity: v.opacity } );
		}
	};
	const inView = ( el ) => {
		const b = el.getBoundingClientRect();
		return b.bottom > -100 && b.top < window.innerHeight + 100;
	};
	const frame = () => {
		const at = performance.now();
		for ( const a of document.getAnimations() ) {
			const el = a.effect?.target;
			// A movement is what a visitor can see of it: what changes while it stands outside the window is none.
			// A link that takes its colour as the page opens is the page being put together.
			const paint = el && ! window.__movesRead && a.effect.getKeyframes().every( ( k ) => Object.keys( k ).every( ( p ) => KNOWN_ABOUT.test( p ) || /colou?r$/i.test( p ) ) );
			if ( ! el || paint || ! inView( el ) ) {
				continue;
			}
			const pseudo = a.effect.pseudoElement ?? '';
			const endless = Infinity === a.effect.getTiming().iterations;
			const first = take( el, pseudo );
			first.since ??= at;
			began.has( a ) || began.set( a, at );
			// What starts by itself long after a thing came into view (a slide turned by a timer) is met by chance, so it is kept apart; a bar that stays in
			// the window answers to the scrolling.
			const late = ! endless && ( isPut( el ) || ( began.get( a ) - first.since > LATE_MS && ! held( el ) ) );
			const s = late ? take( el, pseudo + LATER ) : first;
			late && ( first.skip = at );
			s.loops ||= endless;
			s.until = at + ENDS_MS;
			s.read ??= new WeakSet();
			s.read.has( a ) || ( s.read.add( a ), stated( s, el, pseudo, a.effect ) );
		}
		for ( const [ el, of ] of seen ) {
			for ( const key of el.isConnected ? Object.keys( of ) : [] ) {
				const s = of[ key ];
				// One that began in view is followed to its end, though the page is scrolled on before it is done. Apart from the late ones, which are
				// read only while they run.
				if ( s.skip === at || ( key.endsWith( LATER ) ? ! ( s.until > at ) : ! inView( el ) && ! ( s.until > at ) ) ) {
					continue;
				}
				const c = getComputedStyle( el, key.replace( LATER, '' ) || null );
				s.since ??= at;
				note( s, placed( c, el ) );
				for ( const k in s.also ) {
					s.also[ k ].size < 9 && s.also[ k ].add( c[ k ] );
				}
			}
		}
		requestAnimationFrame( frame );
	};
	// What the page puts in while it is read (the next slide) was not there for the scrolling to bring into view.
	const put = new WeakSet();
	const isPut = ( n ) => n instanceof Element && ( put.has( n ) || isPut( n.parentElement ) );
	new MutationObserver( ( list ) => list.forEach( ( r ) => {
		'attributes' === r.type ? r.target instanceof Element && take( r.target ) : window.__movesRead && r.addedNodes.forEach( ( n ) => put.add( n ) );
	} ) ).observe( document, { subtree: true, childList: true, attributes: true, attributeFilter: [ 'style' ] } );
	requestAnimationFrame( frame );
}

// In the page, once it has been scrolled through: one row per thing that moved, with where it stands and the words on it.
export function movedThings() {
	const LEAST = { x: 1, y: 1, wide: 0.01, tall: 0.01, turn: 0.5, opacity: 0.05 };
	const top = ( el ) => {
		let y = 0;
		let x = 0;
		for ( let n = el; n instanceof HTMLElement; n = n.offsetParent ) {
			y += n.offsetTop;
			x += n.offsetLeft;
		}
		return [ x, y ];
	};
	// The box of a part drawn by a stylesheet (::before, ::after) is where it stands in its element.
	const boxOf = ( el, pseudo ) => {
		const at = el.getBoundingClientRect();
		const [ x, y ] = held( el ) ? [ at.x, at.y ] : top( el );
		const c = pseudo && getComputedStyle( el, pseudo );
		const n = ( v ) => parseFloat( v ) || 0;
		return c && 'absolute' === c.position ? [ x + n( c.left ), y + n( c.top ), n( c.width ), n( c.height ) ] : [ x, y, el.offsetWidth, el.offsetHeight ];
	};
	const held = ( n ) => n instanceof Element && ( /^(fixed|sticky)$/.test( getComputedStyle( n ).position ) || held( n.parentElement ) );
	const wide = document.documentElement.clientWidth;
	const rows = [];
	for ( const [ el, of ] of window.__moves ) {
		for ( const [ key, s ] of el instanceof HTMLElement && el.isConnected && el.offsetWidth && el.offsetHeight ? Object.entries( of ) : [] ) {
			const pseudo = key.replace( ' later', '' );
			const [ x, y, w, h ] = boxOf( el, pseudo );
			// How thick a hairline is drawn is not seen.
			const thin = { wide: w <= 4, tall: h <= 4 };
			const by = Object.entries( LEAST ).map( ( [ k, least ] ) => [ k, s.max[ k ] - s.min[ k ], least ] ).filter( ( [ k, d, least ] ) => d >= least && ! thin[ k ] ).map( ( [ k, d ] ) => [ k, Math.round( d * 100 ) / 100 ] );
			by.push( ...Object.entries( s.also ).filter( ( [ , v ] ) => v.size > 1 ).map( ( [ k ] ) => [ /^(webkitMask|mask|clipPath)/.test( k ) ? 'uncovered' : /colou?r$/i.test( k ) ? 'colour' : k, 1 ] ) );
			// Only what stands in the window is held against the other side: a row that rolls by is as long as the copies it was given.
			const [ from, to ] = [ Math.max( 0, x ), Math.min( wide, x + w ) ];
			by.length && to > from && rows.push( {
				...( key !== pseudo ? { late: true } : {} ),
				words: ( el.innerText || el.getAttribute( 'alt' ) || el.querySelector( 'img' )?.alt || '' ).replace( /\s+/g, ' ' ).trim().slice( 0, 60 ),
				box: [ from, y, to - from, h ].map( Math.round ), loops: s.loops, by: Object.fromEntries( by ),
				part: `${ el.tagName.toLowerCase() }.${ [ ...el.classList ].find( ( c ) => /^(wp-block-)?sgs-/.test( c ) && ! /\d/.test( c ) ) ?? '' }${ pseudo }`,
			} );
		}
	}
	return rows;
}

// Reads what moves on an opened page (`watchMovement` put in before its own scripts) while it is scrolled from top to bottom.
export async function readMovement( page, { step = 300, pause = 110 } = {} ) {
	await page.waitForTimeout( 2000 );
	await page.evaluate( () => ( window.__movesRead = true ) );
	const high = await page.evaluate( () => document.documentElement.scrollHeight );
	for ( let y = 0; y < Math.min( high, 20000 ); y += step ) {
		await page.evaluate( ( v ) => window.scrollTo( { top: v, behavior: 'instant' } ), y );
		await page.waitForTimeout( pause );
	}
	await page.waitForTimeout( 2000 );
	return page.evaluate( movedThings );
}

const shareOf = ( a, b ) => {
	const w = Math.min( a[ 0 ] + a[ 2 ], b[ 0 ] + b[ 2 ] ) - Math.max( a[ 0 ], b[ 0 ] );
	const h = Math.min( a[ 1 ] + a[ 3 ], b[ 1 ] + b[ 3 ] ) - Math.max( a[ 1 ], b[ 1 ] );
	return w > 0 && h > 0 ? ( w * h ) / Math.max( a[ 2 ] * a[ 3 ], b[ 2 ] * b[ 3 ] ) : 0;
};
// How much less counts as lost. What moves without end is caught at whatever point of its way the reading stopped at, and some loops are
// given their strength by chance at each load, so of those only the kind of movement counts.
const less = ( was, now, k, loops ) => was - now > ( loops ? 0.9 * was : Math.max( { x: 2, y: 2, wide: 0.02, tall: 0.02, turn: 1, opacity: 0.15 }[ k ] ?? 0, 0.3 * was ) );
// A thing that grows from nothing and one that is uncovered look the same.
const GROWS = ( by ) => Math.max( by.uncovered ?? 0, ( by.wide ?? 0 ) >= 0.9 || ( by.tall ?? 0 ) >= 0.9 ? 1 : 0 );
const there = ( by, k, d ) => Math.max( by[ k ] ?? 0, 'uncovered' === k || ( /^(wide|tall)$/.test( k ) && d >= 0.9 ) ? GROWS( by ) : 0 );
// One thing on both sides: it stands in one place, or is of one size and a little lower or higher as the page above it is, or says the same.
const like = ( a, b ) => Math.abs( a - b ) <= Math.max( 3, 0.2 * a );
const same = ( a, b ) => shareOf( a.box, b.box ) > 0.6 || ( a.words.length > 3 && a.words === b.words )
	|| ( like( a.box[ 2 ], b.box[ 2 ] ) && like( a.box[ 3 ], b.box[ 3 ] ) && Math.abs( a.box[ 0 ] - b.box[ 0 ] ) <= 8 && Math.abs( a.box[ 1 ] - b.box[ 1 ] ) <= 80 );

// The movements `was` has and `now` lacks or makes smaller: [ { words, part, box, loops, moves: { kind: [ was, now ] } } ]. A movement may sit
// on another element of the same thing (the frame, or the photo in it), so its movement is the greatest any of its elements makes. One that
// never ends is looked for only among those that never end: a photo that floats is not one that slid in once. `chance`: `was` is a page that gives
// its loops their direction by chance at each load (a clone; the draft is opened with chance held still), so any loop there answers for it.
export function lostMovement( was, now, { chance = true } = {} ) {
	const lost = [];
	// What came by itself after a while is met by chance, so its absence says nothing; its presence still answers for a movement of the other side.
	for ( const a of was.filter( ( x ) => ! x.late ) ) {
		const beside = now.filter( ( b ) => ( ! a.loops || b.loops ) && same( a, b ) );
		if ( chance && a.loops && beside.length ) {
			continue;
		}
		const moves = Object.fromEntries( Object.entries( a.by ).map( ( [ k, d ] ) => [ k, [ d, Math.max( 0, ...beside.map( ( b ) => there( b.by, k, d ) ) ) ] ] ).filter( ( [ k, [ d, n ] ] ) => less( d, n, k, a.loops ) ) );
		if ( Object.keys( moves ).length && ! lost.some( ( l ) => same( l, a ) && Object.keys( moves ).every( ( k ) => k in l.moves ) ) ) {
			lost.push( { words: a.words, part: a.part, box: a.box, loops: a.loops, moves } );
		}
	}
	return lost;
}

// The movements of a whole site, from what was read on each page and width: `lost` (the draft has it, the clone does not) and `added` (the other
// way round), one row for each thing with the widths it was seen at. `was`: what the last clone's pages did; `worse` is what that clone had of the
// draft's and this one lacks, null where no last clone was read.
export function movementOf( now, was = null ) {
	const merged = ( rows ) => {
		const out = [];
		for ( const r of rows ) {
			const kinds = Object.keys( r.moves ).sort().join();
			const at = out.find( ( o ) => o.surface === r.surface && o.kinds === kinds && o.loops === r.loops && ( r.words ? o.words === r.words : ! o.words && ! o.widths.includes( r.width ) && o.part === r.part ) );
			at ? at.widths.includes( r.width ) || at.widths.push( r.width ) : out.push( { surface: r.surface, widths: [ r.width ], words: r.words, part: r.part, loops: r.loops, kinds, moves: r.moves, box: r.box } );
		}
		return out.map( ( { kinds, ...o } ) => o );
	};
	const on = ( rows, page ) => rows.map( ( r ) => ( { ...r, surface: page.surface, width: page.width } ) );
	const last = ( p ) => was?.find( ( w ) => w.surface === p.surface && w.width === p.width );
	return {
		pages: now.length,
		lost: merged( now.flatMap( ( p ) => on( lostMovement( p.draft, p.clone, { chance: false } ), p ) ) ),
		added: merged( now.flatMap( ( p ) => on( lostMovement( p.clone, p.draft ), p ) ) ),
		worse: was ? merged( now.filter( last ).flatMap( ( p ) => on( lostMovement( last( p ).clone, p.clone ), p ) ) ) : null,
	};
}
