// The clone difference ledger's page reads (tools/clone-ledger.mjs): one page view per side and width, every target read in
// one evaluate with the parity walker's own collector (parity/lib/collect.mjs::collectPair, the full look: text, box, paint,
// typography, pseudo layers, motion), so the ledger judges a pair exactly as the walker does. Page views only: nothing is
// clicked, typed or written.
import { collectPair, resolveFinder, DEFAULT_PROPS, PSEUDO_PROPS } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { readHover } from './ledger-hover.mjs';
import { applyStateRoute } from './state-route.mjs';
import { primeLive } from '../../parity/lib/prime.mjs';
import { loadDraft } from './draft-boot.mjs';
import { onClock } from './page-clock.mjs';
import { settleAnimations, quietAfter } from '../../parity/lib/devtools.mjs';
import { serveInternet } from './draft-internet.mjs';
import { mockCartOn } from './ledger-cart.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { collectInPage, dimFitInPage, drawingInPage, drawnBoxes, unscrollInPage, viewPictureInPage } from './sweep-visible.mjs';
import { pointerLooks } from './sweep-pointer.mjs';
import { fontsMissing } from './part-look-run.mjs';

// The longest one page read may take, past what the slowest read of a loaded machine has needed (380 s). A read that passes it is ended: a
// page script that blocks, or an in-page read that never resolves, would else hold its whole run for ever.
export const READ_LIMIT_MS = 720000;
// How often a page whose web fonts did not arrive is opened before the read is given up.
const FONT_TRIES = 3;
export class UnreadError extends Error {}

// `work` (a promise) or, after `ms`, an UnreadError naming `what`. `end` closes what the work holds, so it stops too.
export async function withLimit( work, ms, what, end = async () => {} ) {
	let timer;
	work.catch( () => {} );
	try {
		return await Promise.race( [ work, new Promise( ( _, reject ) => ( timer = setTimeout( () => reject( new UnreadError( `no answer after ${ Math.round( ms / 1000 ) } s: ${ what }` ) ), ms ) ) ) ] );
	} finally {
		clearTimeout( timer );
		await Promise.race( [ end(), new Promise( ( r ) => setTimeout( r, 30000 ).unref?.() ) ] ).catch( () => {} );
	}
}

// The look read on every element: the walker's list and the rest of what the eye sees (margins, offsets on every side, the
// stacking, blend, filter and background family, the overflow and wrapping).
export const LOOK_PROPS = [ ...new Set( [ ...DEFAULT_PROPS, 'position', 'right', 'bottom', 'z-index', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
	'width', 'max-width', 'filter', 'mix-blend-mode', 'background-size', 'background-position', 'background-repeat', 'background-clip', 'visibility', 'overflow-x', 'overflow-y', 'white-space',
	'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'border-bottom-style', 'border-left-style', 'border-right-style',
	// The painted properties the inventory records or a block setting paints that the walker's list does not read (lib/ledger-look-coverage.mjs::unreadPainted names any left out):
	// how an inline piece sits on its line, the text outline, a fixed background, the picture's crop point, a dashed or wavy underline, the text's indent, clamped lines.
	'vertical-align', '-webkit-text-stroke-color', '-webkit-text-stroke-width', 'background-attachment', 'object-position', 'text-decoration-style', 'text-indent', 'text-wrap-mode', 'text-wrap-style', '-webkit-line-clamp', 'line-clamp', 'scrollbar-width',
	'accent-color', 'border-image-source', 'clip-path', 'mask-image', 'mask-position', 'scrollbar-color', 'font-variant-numeric' ] ) ];

// In-page: every item found, stamped (data-ledger-n) and read. items: [ { n, finder? , scopeN?, scope?, liveRoot?, liveSlot? } ]
// in order (a slot item after the item whose element scopes it). An item with `liveTwin` ({ words } or { tag, size }) is looked for inside `liveRoot` (lib/ledger-twins.mjs). An item with `liveNth` is a part the block draws (lib/ledger-parts.mjs):
// the nth shown element its selector `liveSlot` finds inside any `liveRoot`. Returns { [n]: { found, shown, snap?, err?, parent?, drawn?
// (how many of the part show), holds? (how many part items' elements this one holds) } }.
export function readBatchInPage( [ items, collectSrc, resolveSrc, paintSrc, props, pseudoProps ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	// eslint-disable-next-line no-new-func
	const collect = new Function( `return (${ collectSrc });` )();
	const els = new Map();
	const byPart = new Set();
	const drawnOf = new Map();
	const out = {};
	for ( const it of items ) {
		let el = null;
		let approx = false;
		try {
			if ( it.liveTwin ) {
				// A draft element with no node or slot of its own (lib/ledger-twins.mjs): the first shown element inside the block that no other item reads and that has its
				// words (the innermost one, lower-cased), or its tag and drawn size within 2px. Items run in order, so repeated copies each take the next one.
				const root = it.liveRoot ? document.querySelector( it.liveRoot ) : document.body;
				const taken = new Set( els.values() );
				const shownEl = ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility;
				const all = root ? [ root, ...root.querySelectorAll( '*' ) ].filter( ( e ) => ! taken.has( e ) && shownEl( e ) ) : [];
				const squash = ( v ) => String( v ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
				let hits;
				if ( it.liveTwin.words ) {
					const same = all.filter( ( e ) => squash( e.innerText ) === it.liveTwin.words );
					hits = same.filter( ( e ) => ! [ ...e.children ].some( ( c ) => same.includes( c ) ) );
				} else {
					hits = all.filter( ( e ) => e.tagName.toLowerCase() === it.liveTwin.tag && ( ( r ) => Math.abs( r.width - it.liveTwin.size.w ) <= 2 && Math.abs( r.height - it.liveTwin.size.h ) <= 2 )( e.getBoundingClientRect() ) );
				}
				drawnOf.set( it.n, hits.length );
				el = hits[ 0 ] ?? null;
			} else if ( undefined !== it.liveNth ) {
				const drawn = [ ...document.querySelectorAll( it.liveSlot ) ].filter( ( e ) => e.closest( it.liveRoot ) && e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility );
				drawnOf.set( it.n, drawn.length );
				el = drawn[ it.liveNth ] ?? null;
			} else if ( it.liveRoot ) {
				const root = document.querySelector( it.liveRoot );
				// A slot is the element's path from the block root (ref-trace.mjs::elementPath); a wrapper the block prints
				// between them (a trigger's wrap) is skipped by a descendant match. A path into a moved part (`@controls`) is not read.
				const slotEl = () => {
					if ( /^@/.test( it.liveSlot ) ) {
						return null;
					}
					const exact = root.querySelector( `:scope > ${ it.liveSlot }` ) || root.querySelector( `:scope ${ it.liveSlot }` );
					if ( exact || ! /:nth-of-type\(/.test( it.liveSlot ) ) {
						return exact;
					}
					// The path's position among siblings is not on the live block (a split menu numbers its far side's items
					// afresh): the first element of the same part, recorded as paired by part.
					const loose = root.querySelector( `:scope ${ it.liveSlot.replace( /:nth-of-type\(\d+\)/g, '' ) }` );
					approx = !! loose;
					return loose;
				};
				el = root && it.liveSlot ? slotEl() : root;
			} else if ( it.finder ) {
				const scopeEl = null == it.scopeN ? null : els.get( it.scopeN );
				if ( null == it.scopeN || scopeEl ) {
					scopeEl?.setAttribute( 'data-fill-scope', String( it.scope ) );
					el = 'string' === typeof it.finder ? document.querySelector( it.finder ) : resolve( it.finder );
					scopeEl?.removeAttribute( 'data-fill-scope' );
				}
			}
		} catch ( e ) {
			out[ it.n ] = { found: false, err: String( e.message || e ).slice( 0, 160 ) };
			continue;
		}
		if ( ! el ) {
			out[ it.n ] = { found: false, ...( drawnOf.has( it.n ) ? { drawn: drawnOf.get( it.n ) } : {} ) };
			continue;
		}
		els.set( it.n, el );
		if ( approx ) {
			byPart.add( it.n );
		}
		el.setAttribute( 'data-ledger-n', `${ el.getAttribute( 'data-ledger-n' ) || '' } ${ it.n }`.trim() );
	}
	const box = ( e ) => {
		const r = e.getBoundingClientRect();
		return { x: Math.round( r.x ), y: Math.round( r.y + window.scrollY ), w: Math.round( r.width ), h: Math.round( r.height ) };
	};
	const sel = ( n ) => `[data-ledger-n~="${ n }"]`;
	for ( const [ n, el ] of els ) {
		const cs = getComputedStyle( el );
		const shown = el.getClientRects().length > 0 && 'hidden' !== cs.visibility;
		const rec = { found: true, shown, blocks: [ ...el.classList ].filter( ( c ) => /^wp-block-/.test( c ) ), ...( byPart.has( n ) ? { byPart: true } : {} ) };
		drawnOf.has( n ) && ( rec.drawn = drawnOf.get( n ) );
		const holds = drawnOf.has( n ) ? 0 : [ ...drawnOf.keys() ].filter( ( m ) => els.has( m ) && el.contains( els.get( m ) ) ).length;
		holds && ( rec.holds = holds );
		const p = el.parentElement;
		rec.parent = p ? { tag: p.tagName.toLowerCase(), cls: String( p.className || '' ).slice( 0, 80 ), box: box( p ) } : null;
		if ( shown ) {
			const others = [];
			for ( const [ m, o ] of els ) {
				if ( m !== n && o !== el && el.contains( o ) ) {
					others.push( sel( m ) );
				}
			}
			try {
				const snap = collect( [ sel( n ), props, resolveSrc, null, null, null, paintSrc, pseudoProps, { others, textOthers: others, paintPart: true, idleCentre: true } ] );
				rec.snap = snap.missing ? null : snap;
				// An aria-label names an element that paints no words; it is not words a visitor sees, so the comparison takes
				// such an element's words as none (`ariaLabel` keeps the name).
				const aria = String( el.getAttribute( 'aria-label' ) || '' ).replace( /\s+/g, ' ' ).trim();
				if ( rec.snap?.text && aria && rec.snap.text === aria.slice( 0, 400 ) && ! String( el.innerText || '' ).trim() ) {
					rec.snap.ariaLabel = rec.snap.text;
					rec.snap.text = '';
				}
				// An element the walker's visibility test refuses (no offsetParent) still has its box: read it here.
				if ( ! rec.snap ) {
					rec.snap = null;
					rec.box = box( el );
				}
			} catch ( e ) {
				rec.err = String( e.message || e ).slice( 0, 160 );
				rec.box = box( el );
			}
		}
		out[ n ] = rec;
	}
	return out;
}

// In-page: puts every endless animation on the document's timeline (a marquee, a pulse; CSS or script-made) back at its first frame
// (its own delay counted out: a drifting shape started part way through, `delay: -3s`, would else be held wherever that puts it) and holds it there, and returns how many. A read of an element a marquee moves would otherwise catch it wherever the clock had
// carried it, so two reads of one page differ and a row comes and goes. Both sides are held the same way; the animation's own rows
// (name, duration) are read from the CSS.
// Whether a read drew none of the elements asked for (`items`: [ { n } ]): the page was not ready when it was read (a draft that mounted late on a shared machine), not a state in which
// the surface shows nothing, so the read is taken once more.
export function drewNothing( read, items ) {
	return items.length > 0 && ! items.some( ( it ) => read?.[ it.n ]?.found && read[ it.n ].shown );
}

export function holdEndlessAnimations() {
	const loops = document.getAnimations().filter( ( a ) => a.timeline === document.timeline && Infinity === a.effect?.getComputedTiming?.().iterations );
	loops.forEach( ( a ) => {
		a.pause();
		a.currentTime = Number( a.effect.getTiming?.().delay ) || 0;
	} );
	return loops.length;
}

// Opens `url` at `width` in a fresh context, scrolls through the page once so every entrance has run, returns to the top,
// waits until the page is quiet (`settleMs` at most, parity/lib/devtools.mjs::quietAfter), and reads `items`. Returns readBatchInPage's result; with `hover` (lib/ledger-hover.mjs::readHover's
// items, each naming a read item's n), the hover reads too, as `__hover`; `focus` and `active` the same for the keyboard focus and the held press (`__focus`, `__active`).
// `mockCart` answers the cart read with that many items. `prime` (the walker's `live.prime`, parity/lib/prime.mjs::primeLive) is sent before the page loads, so a page that needs a
// basket shows it. `act` (async (page) => ...) runs after the scroll and before the read: it puts the page in a state
// (lib/ledger-states.mjs::stateAct), and the page then settles (`actSettleMs`); a state a page scroll would undo (an open
// overlay) is therefore opened after the scroll, never before it.
// `evaluate` ([ fn, arg ]) adds one in-page read after the state is reached (`__eval`).
// `visible` ({ root }, lib/sweep-visible.mjs) adds `__visible`: with `act`, what the state newly shows and the dimming between the screen before and
// after it; without, everything shown inside `root`.
// `limitMs` ends a read that does not answer (an UnreadError naming the address, the width and `label`); a page whose web fonts did not arrive is
// opened again, since words drawn in a stand-in font have other widths and line heights.
// `slot` (lib/page-slots.mjs) is taken for as long as the page is open, and `limitMs` counts from when it is held. `onBatch(read)` is told what
// the items read as, before the looks, hover, focus and pressed reads; `hoverCache` ({ map, record }) is lib/ledger-hover.mjs::readHover's.
export async function readPage( browser, url, width, items, options = {} ) {
	const { height = 900, limitMs = READ_LIMIT_MS, label = '', slot = ( work ) => work() } = options;
	for ( let attempt = 1; ; attempt++ ) {
		const out = await slot( async () => {
			const ctx = await browser.newContext( { viewport: { width, height } } );
			// The draft's internet files come from this computer's copy (lib/draft-internet.mjs).
			'draft' === options.side && await serveInternet( ctx );
			return withLimit( readOpened( ctx, url, width, items, options ), limitMs, `${ url } at ${ width }px${ label ? `, ${ label }` : '' }`, () => ctx.close() );
		} );
		if ( ! out.__fonts ) {
			return out;
		}
		if ( attempt >= FONT_TRIES ) {
			throw new UnreadError( `web fonts did not load after ${ FONT_TRIES } tries (${ out.__fonts.join( '; ' ) }): ${ url } at ${ width }px${ label ? `, ${ label }` : '' }` );
		}
	}
}

async function readOpened( ctx, url, width, items, { settleMs = 1500, height = 900, hover = null, focus = null, active = null, prime = null, mockCart = 0, act = null, actSettleMs = 900, evaluate = null, visible = null, gotoMs = 90000, onBatch = null, hoverCache = null, side = null } ) {
		const page = await ctx.newPage();
		if ( prime?.length ) {
			await primeLive( page, prime, url );
		}
		// `mockCart` (items): the page's cart read is answered in the browser and no shop write leaves it (lib/ledger-cart.mjs); nothing is written to the site.
		// The draft's own lines arrive when its act adds them; so must the clone's, or what that changes outside the panel (a header count) is new on one side only.
		const fill = mockCart && await mockCartOn( page, mockCart, { later: !! ( visible && act && Array.isArray( mockCart ) ) } );
		// A page that has not loaded in time is asked for once more: a machine shared with other runs stalls a load now and then, and one stalled load must not end a run of hundreds of reads.
		const load = () => page.goto( url, { waitUntil: 'load', timeout: gotoMs } ).catch( ( e ) => {
			if ( 'TimeoutError' !== e?.name ) {
				throw e;
			}
			return page.goto( url, { waitUntil: 'load', timeout: gotoMs } );
		} );
		// A draft that did not load reads as a surface with nothing in it: it is an unread state, never a difference.
		await onClock( page );
		await ( 'draft' === side ? loadDraft( page, load, { what: `ledger read ${ width }px`, log: console.error } ).catch( ( e ) => {
			throw 'DraftLoadError' === e.name ? new UnreadError( e.message ) : e;
		} ) : load() );
		// A state-page draft's route travels as a `#@state/page=<route>` fragment (lib/state-route.mjs); a url without one is untouched.
		await applyStateRoute( page );
		await quietAfter( page, 800 );
		await page.evaluate( async () => {
			const step = Math.max( 300, Math.floor( innerHeight * 0.8 ) );
			for ( let y = 0; y < document.documentElement.scrollHeight; y += step ) {
				window.scrollTo( { top: y, behavior: 'instant' } );
				// A deliberate dwell between scroll steps, so the observers and lazy loads a step triggers fire before the next step.
				await new Promise( ( r ) => setTimeout( r, 60 ) );
			}
			window.scrollTo( { top: 0, behavior: 'instant' } );
		} );
		await quietAfter( page, settleMs );
		// What is on screen before the state, for what it newly shows. A failure here or below is recorded, so the state is named not compared.
		let before = null;
		let visibleFailed = null;
		const failed = ( e ) => ( visibleFailed = String( e.message || e ).split( '\n' )[ 0 ].slice( 0, 200 ) );
		if ( visible && act ) {
			await page.evaluate( holdEndlessAnimations );
			await page.evaluate( collectInPage, { mode: 'mark', pxTol: PX_TOL } ).catch( failed );
			// A screenshot a busy machine handed over cut short does not decode: it is taken again now, while the page still shows the state before.
			const whole = async () => {
				const shot = await page.screenshot();
				await page.evaluate( async ( b64 ) => ( await fetch( `data:image/png;base64,${ b64 }` ).then( ( r ) => r.blob() ).then( createImageBitmap ) ).close(), shot.toString( 'base64' ) );
				return shot;
			};
			before = await whole().catch( whole ).catch( whole ).catch( failed );
		}
		const scrolledFrom = before ? await page.evaluate( () => scrollY ) : 0;
		fill && fill();
		const acted = act ? await act( page ) : null;
		if ( act ) {
			await quietAfter( page, actSettleMs );
			await settleAnimations( page, { floor: 0, cap: 3000 } );
		}
		// A length in `ch` or `em` is the width of the font drawn: a read before a web font arrives gives another number than one after it.
		const unfonted = ( await fontsMissing( page, 30000 ).catch( () => [] ) ) ?? [];
		if ( unfonted.length ) {
			return { __fonts: [ ...new Set( unfonted ) ] };
		}
		await page.evaluate( holdEndlessAnimations );
		const out = await page.evaluate( readBatchInPage, [ items, collectPair.toString(), resolveFinder.toString(), PAINT_SRC, LOOK_PROPS, PSEUDO_PROPS ] );
		onBatch?.( out );
		if ( visible ) {
			try {
				const seen = await page.evaluate( collectInPage, { mode: act ? 'fresh' : 'surface', root: visible.root ?? null, pxTol: PX_TOL } );
				// A screenshot a busy machine handed over cut short does not decode: it is taken once more.
				const fit = async () => page.evaluate( dimFitInPage, [ before.toString( 'base64' ), ( await page.screenshot() ).toString( 'base64' ), drawnBoxes( seen ) ] );
				// A state that scrolled the page put other places under the screen: no dimming can be read from it, and none is drawn unless it newly covers the view.
				const scrolled = act && scrolledFrom !== await page.evaluate( () => scrollY ) && ! seen.things.some( ( t ) => t.box.w * t.box.h >= 0.9 * width * height );
				const dim = act && before && ! scrolled ? await fit().catch( fit ).catch( fit ) : null;
				const pictures = seen.things.filter( ( t ) => t.picture && ! t.picture.inHolder && ! t.outside );
				// Each picture is photographed where it stands, brought into view: a picture of the whole page lays a fixed or scrolling panel out again.
				for ( const t of pictures ) {
					const box = await page.evaluate( viewPictureInPage, [ t.picture.n, t.picture.offset ] );
					if ( box && box.w >= 4 && box.h >= 4 ) {
						// The box and two pixels round it, inside the viewport.
						const [ x, y ] = [ Math.max( 0, Math.floor( box.x ) - 2 ), Math.max( 0, Math.floor( box.y ) - 2 ) ];
						const clip = { x, y, width: Math.min( width, Math.ceil( box.x + box.w ) + 2 ) - x, height: Math.min( height, Math.ceil( box.y + box.h ) + 2 ) - y };
						const draw = async () => page.evaluate( drawingInPage, [ ( await page.screenshot( { clip } ) ).toString( 'base64' ), { x: box.x - x, y: box.y - y, w: box.w, h: box.h } ] );
						t.picture.drawing = await draw().catch( draw ).catch( draw );
					}
					await page.evaluate( unscrollInPage );
				}
				seen.ease = await pointerLooks( page, seen.things, visible.known, visible.keepPointer, visible.noLooks );
				out.__visible = visibleFailed ? { error: visibleFailed, things: seen.things } : { ...seen, dim };
			} catch ( e ) {
				out.__visible = { error: failed( e ) };
			}
		}
		// What never stops moving is never stable enough to be pointed at: held before each mode's read, and after the state is opened again,
		// which starts its animations anew. A side that draws its panel anew on opening has new elements, so the items are stamped again.
		const still = () => page.evaluate( holdEndlessAnimations );
		const reopen = act && ( async () => {
			await act( page );
			await quietAfter( page, actSettleMs );
			await still();
			await page.evaluate( readBatchInPage, [ items, collectPair.toString(), resolveFinder.toString(), PAINT_SRC, LOOK_PROPS, PSEUDO_PROPS ] );
		} );
		if ( hover?.length ) {
			await still();
			out.__hover = await readHover( page, hover, { reopen, cache: hoverCache?.map, record: hoverCache?.record } );
		}
		// The keyboard focus and the pressed reads (lib/ledger-hover.mjs::ELEMENT_STATES), after the hover reads, each from the page as it stands.
		if ( focus?.length ) {
			await still();
			out.__focus = await readHover( page, focus, { mode: 'focus', reopen, cache: hoverCache?.map, record: hoverCache?.record } );
		}
		if ( active?.length ) {
			await still();
			out.__active = await readHover( page, active, { mode: 'active', reopen, cache: hoverCache?.map, record: hoverCache?.record } );
		}
		if ( acted ) {
			out.__act = acted;
		}
		// `evaluate` ([ fn, arg ]): one more in-page read of the page as the state left it (the expander count, lib/ledger-states.mjs::expanderRun).
		if ( evaluate ) {
			out.__eval = await page.evaluate( evaluate[ 0 ], evaluate[ 1 ] );
		}
		return out;
}
