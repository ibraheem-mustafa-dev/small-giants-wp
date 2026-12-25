// The elements a page's own stylesheets give a hover look: the subject of every `:hover` rule. A visitor's pointer on such an
// element (or on anything inside it) triggers the rule, so the walk hovers exactly these elements when it reads a pair's hover
// end state (devtools.mjs::pointerTarget) and lists them as parts to hover on their own (parts.mjs::listParts). One read of
// the page's CSS for any client and either side: a draft's `style-hover` attributes compile to `.scpN:hover` rules, a
// clone's blocks ship their own, both found the same way. The functions are self-contained (HOVER_SRC is passed to
// page.evaluate, the way paint.mjs::PAINT_SRC is), so each calls only the others and the page's globals.

// Self-contained. The compounds a selector list hovers: for each top-level `:hover` of each comma-separated selector, the
// selector up to and including that compound with `:hover` removed (`.card:hover .icon` hovers `.card`; `a:hover::before`
// hovers `a`). A `:hover` inside a function (`:not(:hover)`, `:is(:hover)`) is no trigger, a nested-rule selector (`&`) is
// skipped, and a `:hover` that is the whole compound (`:hover`, `ul > :hover`) names every element and is dropped.
export function subjectsOfSelector( text ) {
	const out = [];
	const parts = [];
	let depth = 0;
	let from = 0;
	for ( let i = 0; i < text.length; i++ ) {
		const c = text[ i ];
		if ( '(' === c || '[' === c ) {
			depth++;
		} else if ( ')' === c || ']' === c ) {
			depth--;
		} else if ( ',' === c && 0 === depth ) {
			parts.push( text.slice( from, i ) );
			from = i + 1;
		}
	}
	parts.push( text.slice( from ) );
	for ( const sel of parts.map( ( s ) => s.trim() ) ) {
		if ( sel.includes( '&' ) ) {
			continue;
		}
		let d = 0;
		for ( let i = 0; i < sel.length; i++ ) {
			const c = sel[ i ];
			if ( '(' === c || '[' === c ) {
				d++;
			} else if ( ')' === c || ']' === c ) {
				d--;
			} else if ( 0 === d && sel.startsWith( ':hover', i ) && ! /[\w-]/.test( sel[ i + 6 ] || '' ) ) {
				let j = i + 6;
				let e = 0;
				for ( ; j < sel.length; j++ ) {
					const ch = sel[ j ];
					if ( '(' === ch || '[' === ch ) {
						e++;
					} else if ( ')' === ch || ']' === ch ) {
						e--;
					} else if ( 0 === e && /[\s>+~]/.test( ch ) ) {
						break;
					}
				}
				const before = sel.slice( 0, i );
				// The rest of the compound after :hover, without a pseudo-element (`::before`, or the one-colon spellings).
				const rest = sel.slice( i + 6, j ).replace( /(::[\w-]+|:(before|after|first-line|first-letter))(\([^)]*\))?.*$/, '' );
				if ( /(^|[\s>+~])$/.test( before ) && ! rest ) {
					continue;
				}
				out.push( `${ before }${ /(^|[\s>+~])$/.test( before ) ? '*' : '' }${ rest }` );
			}
		}
	}
	return out;
}

// Self-contained (needs subjectsOfSelector). The page's hover subjects as one selector list, read once per document and kept
// on window.__crHover: { joined, count }. Rules inside an @media or @supports block count where it applies now (`(hover: none)`
// blocks never do on a pointer device); a sheet the page may not read (another origin) and a selector the browser cannot
// parse are passed over. `joined` is null when the page has none.
export function hoverSubjectSelectors() {
	if ( window.__crHover ) {
		return window.__crHover;
	}
	const seen = new Set();
	const walk = ( rules ) => {
		for ( const r of rules ) {
			if ( r.selectorText ) {
				if ( r.selectorText.includes( ':hover' ) && r.style && r.style.length ) {
					subjectsOfSelector( r.selectorText ).forEach( ( s ) => seen.add( s ) );
				}
			} else if ( r.cssRules ) {
				if ( ( r.media && ! window.matchMedia( r.media.mediaText ).matches ) || ( 'undefined' !== typeof CSSSupportsRule && r instanceof CSSSupportsRule && ! CSS.supports( r.conditionText ) ) ) {
					continue;
				}
				walk( r.cssRules );
			}
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch {
			// A sheet from another origin: its rules are not readable.
		}
	}
	const ok = [ ...seen ].filter( ( s ) => {
		try {
			document.querySelector( s );
			return true;
		} catch {
			return false;
		}
	} );
	window.__crHover = { joined: ok.length ? ok.join( ',' ) : null, count: ok.length };
	return window.__crHover;
}

export const HOVER_SRC = [ subjectsOfSelector, hoverSubjectSelectors ].map( ( f ) => f.toString() ).join( ';\n' );

// Everything that moves under the pointer. A hover check that measures the pointed element alone passes while a second element
// moves, so this hovers each hover subject in turn and records every element whose drawn box changes (moved, grown, shrunk).
// Children carried along by a moved parent are not listed again; an element already moving at rest is left out.
export const HOVER_MOVE_CAP = 80;
// Repeats of one shape (cards, swatches, menu links) that are tried: one fault shows on each.
const PER_SHAPE = 3;
const MOVES_PER_SUBJECT = 8;

// Self-contained. Marks the page's visible hover subjects `data-cr-move`, one per set of words; returns [{ i, name }].
function markMoveSubjects( [ joined, exclude, root, cap, perShape ] ) {
	document.querySelectorAll( '[data-cr-move]' ).forEach( ( e ) => e.removeAttribute( 'data-cr-move' ) );
	const scope = ( root && document.querySelector( root ) ) || document.body;
	const skip = exclude.join( ', ' );
	const out = [];
	const seen = new Set();
	const shapes = new Map();
	const shapeOf = ( e ) => [ e, e.parentElement ].map( ( n ) => [ n.tagName, n.getAttribute( 'class' ), n.getAttribute( 'style' ), n.getAttribute( 'style-hover' ) ].join( ' ' ) ).join( '>' );
	for ( const e of scope.querySelectorAll( joined ) ) {
		const r = e.getBoundingClientRect();
		if ( out.length >= cap || ! e.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) || r.width < 2 || r.height < 2 || r.height > window.innerHeight * 1.5
			|| r.right <= 0 || r.left >= window.innerWidth || ( skip && e.closest( skip ) ) ) {
			continue;
		}
		let words = ( e.innerText || e.getAttribute( 'aria-label' ) || '' ).trim();
		if ( ! words && ( e.matches( 'img' ) || e.querySelector( 'img' ) ) ) {
			// A picture alone is named by the card it sits in: the same alt text stands on many cards.
			let card = e.parentElement;
			while ( card && ! card.innerText?.trim() ) {
				card = card.parentElement;
			}
			words = card ? `picture in ${ card.innerText }` : '';
		}
		const name = words.replace( /\s+/g, ' ' ).trim().toLowerCase().slice( 0, 60 );
		const shape = shapeOf( e );
		if ( ! name || seen.has( name ) || shapes.get( shape ) >= perShape ) {
			continue;
		}
		seen.add( name );
		shapes.set( shape, ( shapes.get( shape ) || 0 ) + 1 );
		e.setAttribute( 'data-cr-move', String( out.length ) );
		out.push( { i: out.length, name } );
	}
	return out;
}

// Self-contained. Keeps every drawn element's box, and its own placing styles, on the window.
function keepBoxes() {
	window.__crBoxes = new Map();
	window.__crStyles = new Map();
	for ( const e of document.body.querySelectorAll( '*' ) ) {
		if ( e.ownerSVGElement ) {
			continue;
		}
		const r = e.getBoundingClientRect();
		if ( r.width > 1 && r.height > 1 ) {
			const c = getComputedStyle( e );
			window.__crBoxes.set( e, [ r.x + window.scrollX, r.y + window.scrollY, r.width, r.height ] );
			window.__crStyles.set( e, [ [ c.transform, c.translate, c.scale, c.rotate, c.top, c.left, c.marginTop, c.marginLeft ].join( '|' ), `${ c.width }|${ c.height }` ] );
		}
	}
}

// Self-contained. The boxes that changed since keepBoxes: [{ what, dx, dy, sx, sy }] (the centre's travel and the growth),
// largest first. `ambient`: true marks the changed elements as moving on their own instead of returning them.
function changedBoxes( [ ambient, cap ] ) {
	const before = window.__crBoxes;
	const now = new Map();
	window.__crAmbient ||= new WeakSet();
	for ( const [ e, a ] of before ) {
		const r = e.getBoundingClientRect();
		const b = [ r.x + window.scrollX, r.y + window.scrollY, r.width, r.height ];
		b.some( ( v, k ) => Math.abs( v - a[ k ] ) > 0.6 ) && now.set( e, b );
	}
	if ( ambient ) {
		now.forEach( ( b, e ) => window.__crAmbient.add( e ) );
		return [];
	}
	const out = [];
	window.__crMoved = [];
	for ( const [ e, b ] of now ) {
		// An element that only rides along (inside a turned or moved parent, or pushed by a neighbour) changed no style of its own.
		const c = getComputedStyle( e );
		const [ placed, sized ] = window.__crStyles.get( e );
		const own = [ c.transform, c.translate, c.scale, c.rotate, c.top, c.left, c.marginTop, c.marginLeft ].join( '|' ) !== placed
			|| ( ! now.has( e.parentElement ) && `${ c.width }|${ c.height }` !== sized );
		if ( ! own || window.__crAmbient.has( e ) ) {
			continue;
		}
		let a = before.get( e );
		const p = e.parentElement;
		if ( now.has( p ) ) {
			// Where the parent's own move and growth would have taken this box.
			const [ pa, pb ] = [ before.get( p ), now.get( p ) ];
			const [ kx, ky ] = [ pb[ 2 ] / pa[ 2 ], pb[ 3 ] / pa[ 3 ] ];
			const carried = [ pb[ 0 ] + ( a[ 0 ] - pa[ 0 ] ) * kx, pb[ 1 ] + ( a[ 1 ] - pa[ 1 ] ) * ky, a[ 2 ] * kx, a[ 3 ] * ky ];
			const slid = [ a[ 0 ] + pb[ 0 ] - pa[ 0 ], a[ 1 ] + pb[ 1 ] - pa[ 1 ], a[ 2 ], a[ 3 ] ];
			if ( [ carried, slid ].some( ( c ) => c.every( ( v, k ) => Math.abs( v - b[ k ] ) <= 1.2 ) ) ) {
				continue;
			}
			// Its own movement is what is left after the parent's.
			a = carried;
		}
		const picture = e.matches( 'img, picture, video, svg' );
		const words = ( e.innerText || e.getAttribute( 'aria-label' ) || '' ).replace( /\s+/g, ' ' ).trim().toLowerCase().slice( 0, 40 );
		const what = picture ? 'picture' : words || 'box';
		const round = ( v, to ) => Math.round( v * to ) / to;
		window.__crMoved.push( [ e, before.get( e ), out.length ] );
		out.push( { at: out.length, what, dx: round( b[ 0 ] + b[ 2 ] / 2 - a[ 0 ] - a[ 2 ] / 2, 2 ), dy: round( b[ 1 ] + b[ 3 ] / 2 - a[ 1 ] - a[ 3 ] / 2, 2 ), sx: round( b[ 2 ] / a[ 2 ], 1000 ), sy: round( b[ 3 ] / a[ 3 ], 1000 ), area: a[ 2 ] * a[ 3 ] } );
	}
	// A wrapper and its child moving alike read the same: the larger is kept.
	const seen = new Set();
	return out.sort( ( x, y ) => y.area - x.area ).filter( ( m ) => {
		const id = `${ m.what }|${ Math.round( m.dx ) }|${ Math.round( m.dy ) }|${ m.sx.toFixed( 2 ) }|${ m.sy.toFixed( 2 ) }`;
		return ! seen.has( id ) && seen.add( id );
	} ).slice( 0, cap ).map( ( { area, ...m } ) => m );
}

// Self-contained. The `at` of each last change that went back once the pointer left: a slide that advanced by itself stays.
function returnedMoves() {
	return ( window.__crMoved || [] ).filter( ( [ e, a ] ) => {
		const r = e.getBoundingClientRect();
		return [ r.x + window.scrollX, r.y + window.scrollY, r.width, r.height ].every( ( v, k ) => Math.abs( v - a[ k ] ) <= 1.2 );
	} ).map( ( m ) => m[ 2 ] );
}

// Every hover subject of the page (those outside `exclude`, inside `root`), hovered in turn: [{ name, moves }]. A subject
// no pointer reaches carries `unreached`. Transitions are off, so the end position is read.
export async function collectHoverMoves( page, exclude = [], root = null, { cap = HOVER_MOVE_CAP, wait = 350 } = {} ) {
	const joined = ( await page.evaluate( `( () => { ${ HOVER_SRC }; return hoverSubjectSelectors().joined; } )()` ) );
	if ( ! joined ) {
		return [];
	}
	const style = await page.addStyleTag( { content: '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; scroll-behavior: auto !important; }' } ).catch( () => null );
	const subjects = await page.evaluate( markMoveSubjects, [ joined, exclude, root, cap, PER_SHAPE ] );
	const out = [];
	for ( const { i, name } of subjects ) {
		await page.mouse.move( 1, 1 );
		const host = page.locator( `[data-cr-move="${ i }"]` );
		const there = await host.evaluate( ( e ) => e.scrollIntoView( { block: 'center', behavior: 'instant' } ), null, { timeout: 2000 } ).then( () => true, () => false );
		if ( ! there ) {
			continue;
		}
		// Scroll reveals finish, then anything still changing is moving on its own.
		await page.waitForTimeout( wait );
		await page.evaluate( keepBoxes );
		await page.waitForTimeout( 150 );
		await page.evaluate( changedBoxes, [ true, MOVES_PER_SUBJECT ] );
		await page.evaluate( keepBoxes );
		const ok = await host.hover( { timeout: 1500 } ).then( () => true, () => false );
		if ( ! ok ) {
			out.push( { name, moves: [], unreached: true } );
			continue;
		}
		await page.waitForTimeout( wait );
		const moves = await page.evaluate( changedBoxes, [ false, MOVES_PER_SUBJECT ] );
		await page.mouse.move( 1, 1 );
		moves.length && await page.waitForTimeout( wait );
		const back = new Set( moves.length ? await page.evaluate( returnedMoves ) : [] );
		out.push( { name, moves: moves.filter( ( m ) => back.has( m.at ) ).map( ( { at, ...m } ) => m ) } );
	}
	await page.mouse.move( 1, 1 ).catch( () => {} );
	await style?.evaluate( ( n ) => n.remove() ).catch( () => {} );
	await page.evaluate( () => document.querySelectorAll( '[data-cr-move]' ).forEach( ( e ) => e.removeAttribute( 'data-cr-move' ) ) ).catch( () => {} );
	return out;
}
