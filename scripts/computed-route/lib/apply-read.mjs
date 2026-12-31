// The applier's reads: one surface at one width on one side, every paired element's facts after entrances have played.
// A page opens through lib/pairs-page.mjs (the walker's own way in, closed states included); the wrapper below adds what a
// measured draft run needs (READING-DC-FILES section 5): a fixed clock and random, no saved form draft, a record of every
// Element.animate call, and external photos answered at once so a slow link cannot stall a read.
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { attachStateReads, stateReads } from './apply-hover.mjs';
import { openDraft, openLive } from './pairs-page.mjs';
import { readLaterSteps, readRevealGroups } from './apply-reveal-read.mjs';
import { READ_WIDTHS } from './per-width.mjs';

const PIXEL = Buffer.from( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64' );

// Runs in the page before any script. Fixed on a Wednesday 11:00 UTC: inside any client's opening hours, stable across runs.
export function instrument( opts ) {
	const fixed = opts?.fixed ?? Date.UTC( 2026, 6, 8, 11, 0, 0 );
	const RealDate = Date;
	// eslint-disable-next-line no-global-assign
	Date = class extends RealDate {
		constructor( ...a ) {
			super( ...( a.length ? a : [ fixed ] ) );
		}
		static now() {
			return fixed + performance.now();
		}
	};
	Math.random = () => 0.5;
	try {
		localStorage.clear();
	} catch ( e ) {
		// A blocked store has nothing saved.
	}
	window.__sgsAnimate = [];
	const real = Element.prototype.animate;
	Element.prototype.animate = function ( frames, options ) {
		const host = this.closest( '[data-dc-tpl]' );
		window.__sgsAnimate.push( { el: this, host, frames, options } );
		return real.call( this, frames, options );
	};
}

// The second clock: a Sunday midday, outside the opening hours of any client that closes one day a week. A read taken under it
// shows the draft's and the live page's closed state (the open-status dot, its pulse, the reopening line).
export const CLOSED_CLOCK = Date.UTC( 2026, 10, 8, 12, 0, 0 );

// The third clock: a Monday in the small hours, before any opening that day, so the draft's opening line reads as it does for
// the same day.
export const SAME_DAY_CLOCK = Date.UTC( 2026, 10, 9, 2, 0, 0 );

// The live page's clock only: Date fixed, nothing else touched.
export function clockOnly( { fixed } ) {
	const RealDate = Date;
	// eslint-disable-next-line no-global-assign
	Date = class extends RealDate {
		constructor( ...a ) {
			super( ...( a.length ? a : [ fixed ] ) );
		}
		static now() {
			return fixed + performance.now();
		}
	};
}

// A browser whose pages are prepared before the walker's opener navigates them. `clock`: a fixed time in ms, or null for the
// default open-hours Wednesday on the draft and the real clock on the live page.
export function preparedBrowser( browser, { side, clock = null } ) {
	return {
		newPage: async ( options ) => {
			const page = await browser.newPage( options );
			if ( 'draft' === side ) {
				await page.addInitScript( instrument, { fixed: clock ?? undefined } );
				await page.route( /images\.unsplash\.com/, ( r ) => r.fulfill( { status: 200, contentType: 'image/png', body: PIXEL } ) );
			} else if ( clock ) {
				await page.addInitScript( clockOnly, { fixed: clock } );
			}
			return page;
		},
	};
}

// The keys a surface's draft read reports: each pair's, and each draft element a family reads beside it.
export const pairKeys = ( pairs ) => pairs.flatMap( ( p ) => [ p.key ?? p.ref, ...( p.aux || [] ).map( ( a ) => a.key ) ] );

// The state reads of `extras` for the items read on this page, added to their facts: each part's at the width it is judged at
// (lib/per-width.mjs::widthGate; 1440 with no gate) and no other, so a part is hovered once.
async function withStates( page, read, items, { extras, width, side, gate } ) {
	if ( 'draft' === side ) {
		gate?.read( width, read.facts, items.map( ( i ) => i.key ) );
	}
	if ( ! extras ) {
		return read;
	}
	const listed = [ extras.hover, extras.probes, extras.groups, Object.keys( extras.parts ?? {} ), Object.keys( extras.reach ?? {} ) ].flatMap( ( k ) => k ?? [] );
	const onPage = [ ...new Set( listed.filter( ( key ) => items.some( ( i ) => i.key === key ) ) ) ];
	const judged = gate ? await gate.widths( onPage ) : {};
	const here = ( key ) => onPage.includes( key ) && ( judged[ key ] ?? READ_WIDTHS[ 0 ] ) === Number( width );
	const mine = ( all ) => Object.fromEntries( Object.entries( all ?? {} ).filter( ( [ key ] ) => here( key ) ) );
	const wanted = { ...extras, hover: ( extras.hover || [] ).filter( here ), probes: ( extras.probes || [] ).filter( here ), groups: ( extras.groups || [] ).filter( here ), parts: mine( extras.parts ), reach: mine( extras.reach ) };
	if ( wanted.hover.length || wanted.probes.length || wanted.groups.length || Object.keys( wanted.parts ).length || Object.keys( wanted.reach ).length ) {
		const finderOf = ( key ) => items.find( ( i ) => i.key === key ).finder;
		attachStateReads( read, await stateReads( page, { extras: wanted, finderOf, resolveSrc: resolveFinder.toString(), side } ) );
	}
	return read;
}

// The items whose element is on show (lib/apply-reveal-read.mjs::readLaterSteps).
function drawnOf( { items, resolveSrc } ) {
	// eslint-disable-next-line no-new-func
	const find = new Function( `return (${ resolveSrc });` )();
	return items.filter( ( i ) => find( i.finder ) );
}

// In-page: { key: facts } for each { key, finder }, the height of the page's sticky header and the recorded animate calls.
export function factsOf( { items, props, resolveSrc } ) {
	// eslint-disable-next-line no-new-func
	const find = new Function( `return (${ resolveSrc });` )();
	const out = {};
	const seen = new Map();
	for ( const { key, finder, ink: wantInk } of items ) {
		const el = find( finder );
		if ( ! el ) {
			continue;
		}
		const cs = getComputedStyle( el );
		const r = el.getBoundingClientRect();
		const styles = {};
		props.forEach( ( p ) => {
			styles[ p ] = cs.getPropertyValue( p );
		} );
		seen.set( el, key );
		// The layout box ignores transforms (an entrance's held scale shrinks a bounding box, never the layout).
		let lx = 0;
		let ly = 0;
		for ( let o = el; o instanceof HTMLElement; o = o.offsetParent ) {
			lx += o.offsetLeft;
			ly += o.offsetTop;
		}
		// The first repeated set under the element (three or more children of one width): a gallery's tiles, a timeline's cards.
		let items = null;
		const queue = [ el ];
		for ( let i = 0; i < queue.length && i < 300 && ! items; i++ ) {
			const kids = [ ...queue[ i ].children ].filter( ( c ) => c.offsetWidth > 0 );
			if ( kids.length >= 3 && kids.every( ( c ) => Math.abs( c.offsetWidth - kids[ 0 ].offsetWidth ) <= 1 ) ) {
				items = { n: kids.length, w: kids[ 0 ].offsetWidth, h: kids[ 0 ].offsetHeight, parentW: queue[ i ].clientWidth, ratio: getComputedStyle( kids[ 0 ] ).aspectRatio };
			} else if ( queue[ i ].children.length ) {
				queue.push( ...queue[ i ].children );
			}
		}
		// Where the element sits in its flex column: the in-flow facts of its parent's children and its own (a drawer's header, a scrolling
		// middle region and a footer outside it), which lib/apply-drawer-pin.mjs reads. `g` and `s` are flex-grow and flex-shrink.
		const boxOf = ( node ) => {
			const c = getComputedStyle( node );
			return { display: c.display, fd: c.flexDirection, pos: c.position, oy: c.overflowY };
		};
		const kidsOf = ( node ) => [ ...node.children ].map( ( k ) => {
			const c = getComputedStyle( k );
			return { oy: c.overflowY, g: c.flexGrow, s: c.flexShrink, pos: c.position, h: k.offsetHeight };
		} );
		// The parent's own paint and box: what shows through a see-through child of it.
		const groundOf = ( node ) => {
			const c = getComputedStyle( node );
			const b = node.getBoundingClientRect();
			return { colour: c.backgroundColor, image: c.backgroundImage, x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height };
		};
		const flow = {
			own: { ...boxOf( el ), kids: kidsOf( el ) },
			parent: el.parentElement ? { ...boxOf( el.parentElement ), ground: groundOf( el.parentElement ), index: [ ...el.parentElement.children ].indexOf( el ), kids: kidsOf( el.parentElement ) } : null,
		};
		const anchor = el.closest( 'a[href]' );
		// The ink box of a short text glyph (a x sign drawn as the text of a button) at its own computed font, measured on a canvas 16
		// times the size so the box is not rounded to whole pixels, for an item that asks for it (`ink`): null where the node holds a
		// drawing, an image or more than two characters.
		const glyph = ( el.textContent || '' ).trim();
		let ink = null;
		if ( wantInk && glyph && [ ...glyph ].length <= 2 && ! el.querySelector( 'svg, img, canvas, picture' ) ) {
			const SCALE = 16;
			const c2d = document.createElement( 'canvas' ).getContext( '2d' );
			c2d.font = `${ cs.fontStyle } ${ cs.fontWeight } ${ parseFloat( cs.fontSize ) * SCALE }px ${ cs.fontFamily }`;
			const m = c2d.measureText( glyph );
			ink = { w: ( m.actualBoundingBoxLeft + m.actualBoundingBoxRight ) / SCALE, h: ( m.actualBoundingBoxAscent + m.actualBoundingBoxDescent ) / SCALE };
			// The thickness of a cross's two strokes (`line`): a row a quarter of the way down the drawn glyph crosses each arm once, and an
			// arm's thickness is that run times the sine of the arm's slope. Absent where the row does not cross two runs of like length.
			const font = c2d.font;
			c2d.canvas.width = Math.ceil( ink.w * SCALE ) + 4;
			c2d.canvas.height = Math.ceil( ink.h * SCALE ) + 4;
			c2d.font = font;
			c2d.fillText( glyph, m.actualBoundingBoxLeft + 2, m.actualBoundingBoxAscent + 2 );
			const row = ink.w > 0 && ink.h > 0 ? c2d.getImageData( 0, Math.round( 2 + ( ink.h * SCALE ) / 4 ), c2d.canvas.width, 1 ).data : [];
			const runs = [];
			for ( let x = 0, inside = false; x < row.length / 4; x++ ) {
				const on = row[ 4 * x + 3 ] > 127;
				on && ( inside ? runs[ runs.length - 1 ]++ : runs.push( 1 ) );
				inside = on;
			}
			if ( 2 === runs.length && Math.min( ...runs ) >= 0.7 * Math.max( ...runs ) ) {
				ink.line = ( ( runs[ 0 ] + runs[ 1 ] ) / 2 / SCALE ) * Math.sin( Math.atan2( ink.h, ink.w ) );
			}
		}
		out[ key ] = {
			tag: el.tagName.toLowerCase(),
			box: { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height },
			layout: { x: lx, y: ly, w: el.offsetWidth, h: el.offsetHeight },
			items,
			anchor: anchor ? anchor.getAttribute( 'href' ) : null,
			target: el.getAttribute( 'target' ),
			declared: el.style ? el.style.gridTemplateColumns : '',
			childAnchors: [ ...el.children ].filter( ( c ) => 'A' === c.tagName ).length,
			href: el.getAttribute( 'href' ),
			fx: el.getAttribute( 'data-sgs-fx' ),
			data: el.getAttributeNames().filter( ( n ) => n.startsWith( 'data-' ) ),
			fade: ( el.parentElement && ( getComputedStyle( el.parentElement ).maskImage || getComputedStyle( el.parentElement ).webkitMaskImage ) ) || 'none',
			text: ( el.textContent || '' ).trim().slice( 0, 80 ),
			ink,
			flow,
			styles,
		};
	}
	const header = [ ...document.querySelectorAll( 'body *' ) ].find( ( e ) => {
		const s = getComputedStyle( e );
		const r = e.getBoundingClientRect();
		return /sticky|fixed/.test( s.position ) && '0px' === s.top && r.width >= innerWidth - 20 && r.height > 30;
	} );
	// A call belongs to the nearest paired element at or above the one animated; `own` says it is that element itself.
	const ownerOf = ( node ) => {
		for ( let e = node; e; e = e.parentElement ) {
			if ( seen.has( e ) ) {
				return e;
			}
		}
		return null;
	};
	const animate = ( window.__sgsAnimate || [] ).map( ( a ) => ( {
		key: seen.get( ownerOf( a.el ) ) ?? null,
		own: seen.has( a.el ),
		tpl: a.el.getAttribute?.( 'data-dc-tpl' ) ?? a.host?.getAttribute?.( 'data-dc-tpl' ) ?? null,
		frames: JSON.parse( JSON.stringify( a.frames ?? null ) ),
		options: 'object' === typeof a.options ? JSON.parse( JSON.stringify( a.options ) ) : a.options,
	} ) );
	return { facts: out, headerHeight: header ? header.getBoundingClientRect().height : 0, animate };
}

// { [ width ]: read( width ) }, the widths read side by side: each read opens pages of its own, and a surface's reads are most of an
// applier's time, the re-read in the site's turn included.
export async function byWidth( widths, read ) {
	return Object.fromEntries( await Promise.all( widths.map( async ( width ) => [ width, await read( width ) ] ) ) );
}

// The draft read and the live read of the same things, side by side: each opens pages of its own on its own site, and one after
// the other they are most of an applier's time.
export const bothSides = ( draft, live ) => Promise.all( [ draft(), live() ] );

// One side of a surface at one width. A draft that has not rendered is opened again: its runtime loads from the network.
// `extras` ({ hover: [ keys ], probes: [ keys ] }, lib/apply-hover.mjs::extrasOf) adds a real-pointer hover read and a form probe for
// each part at the width `gate` (lib/per-width.mjs::widthGate, shared by a surface's reads) judges it at; a draft read reports to it.
export async function readSurface( args ) {
	try {
		return await readSide( args );
	} catch ( error ) {
		'draft' === args.side && args.gate?.fail( error );
		throw error;
	}
}

async function readSide( { browser, surface, side, width, props, extras = null, clock = null, gate = null } ) {
	// A skeleton slot target reads the part's own element (`live`, null when no calibrated part matches it); `aux` names more draft
	// elements a family reads beside the target (the burger's bars), keyed `<key>~<tpl>`.
	const itemsOf = ( pairs ) => pairs.flatMap( ( p ) => ( 'draft' === side
		? [ { key: p.key ?? p.ref, finder: { tpl: p.tpl } }, ...( p.aux || [] ).map( ( a ) => ( { key: a.key, finder: { tpl: a.tpl }, ...( a.ink ? { ink: true } : {} ) } ) ) ]
		: ( null === p.live ? [] : [ { key: p.key ?? p.ref, finder: p.live ?? `.${ p.ref }` } ] ) ) );
	// A draft pair with `reveal` is an element the draft shows only in that state: it is read on its own page (lib/apply-reveal-read.mjs).
	const items = itemsOf( 'draft' === side ? surface.pairs.filter( ( p ) => ! p.reveal ) : surface.pairs );
	const open = 'draft' === side ? openDraft : openLive;
	const shim = preparedBrowser( browser, { side, clock } );
	for ( let attempt = 0; attempt < 3; attempt++ ) {
		const page = await open( shim, surface.cfg, width );
		try {
			const ready = 'live' === side || ( await page.evaluate( () => document.querySelectorAll( '[data-dc-tpl]' ).length > 40 ) );
			if ( ready ) {
				const read = await page.evaluate( factsOf, { items, props, resolveSrc: resolveFinder.toString() } );
				await withStates( page, read, items, { extras, width, side, gate } );
				// Elements read in a state of their own: their facts, then their state reads on the page that shows them.
				const readShown = async ( pg, list ) => withStates( pg, await pg.evaluate( factsOf, { items: list, props, resolveSrc: resolveFinder.toString() } ), list, { extras, width, side, gate } );
				if ( 'draft' === side && surface.pairs.some( ( p ) => p.reveal ) ) {
					const shown = await readRevealGroups( {
						open: ( cfg, w, state ) => open( shim, cfg, w, state ),
						cfg: surface.cfg,
						width,
						pairs: surface.pairs,
						ready: ( pg ) => pg.evaluate( () => document.querySelectorAll( '[data-dc-tpl]' ).length > 40 ),
						readPage: ( pg, pairs ) => readShown( pg, itemsOf( pairs ) ),
					} );
					Object.assign( read.facts, shown.facts );
					read.animate.push( ...shown.animate );
				}
				if ( 'live' === side && surface.pairs.some( ( p ) => p.reveal ) ) {
					const later = await readLaterSteps( {
						open: () => open( shim, surface.cfg, width ),
						items: itemsOf( surface.pairs.filter( ( p ) => p.reveal ) ).filter( ( i ) => ! ( i.key in read.facts ) ),
						drawn: ( pg, list ) => pg.evaluate( drawnOf, { items: list, resolveSrc: resolveFinder.toString() } ),
						readPage: readShown,
					} );
					Object.assign( read.facts, later.facts );
					read.animate.push( ...later.animate );
				}
				return read;
			}
		} finally {
			await page.close();
		}
	}
	throw new Error( `the draft of ${ surface.name } did not render at ${ width }` );
}
