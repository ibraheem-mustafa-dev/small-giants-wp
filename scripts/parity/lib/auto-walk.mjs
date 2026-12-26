// Walker glue for the automatic check (GAP-CHECKLIST.md section 12): the scrolled state every page
// gets, the in-page collection (rooted at an open modal when there is one), the pixel check for a
// control cut off at a clipping edge, and the comparison.
import fs from 'fs';
import { collectAuto } from './auto-collect.mjs';
import { compareAuto } from './auto-compare.mjs';
import { collectText } from './glyph-contrast.mjs';
import { collectHoverMoves } from './hover-subjects.mjs';
import { isSoonEntry } from '../../computed-route/lib/menu-soon-entry.mjs';

// The header, footer and floating chat belong to the nav track, not a page's parity.
export const AUTO_EXCLUDE = [ 'header', 'footer', '[role=banner]', '[role=contentinfo]', '.sgs-site-header', '.sgs-site-footer', '.sgs-whatsapp-cta--floating' ];

// A surface that lives inside one of those landmarks (a ref-traced header, footer or drawer walk) is compared there: an
// exclusion whose element holds one of the config's measured elements on that side is lifted on that side, the rule the
// pairing command applies (computed-route lib/pairs.mjs::liftExclusions). In the page: [ finders, resolveSrc, exclude ].
export function liftedIn( [ finders, resolveSrc, exclude ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const els = finders.map( ( f ) => {
		try {
			return resolve( f );
		} catch {
			return null;
		}
	} ).filter( Boolean );
	return exclude.filter( ( sel ) => 'string' === typeof sel && [ ...document.querySelectorAll( sel ) ].some( ( x ) => els.some( ( e ) => x.contains( e ) ) ) );
}

// The exclusions lifted on one side of a ref-traced walk (a page config keeps every exclusion).
export function liftedExclusions( page, side, cfg, pairs, resolveSrc ) {
	if ( ! cfg.refPrefix ) {
		return [];
	}
	return page.evaluate( liftedIn, [ pairs.map( ( p ) => p[ side ] ).filter( Boolean ), resolveSrc, AUTO_EXCLUDE ] ).catch( () => [] );
}

// The height a page must gain to scroll a screen and a half: a page shorter than that (a header or footer surface
// on its own) is given an empty spacer at the end of <body>, so both sides reach the same scroll position and their
// scroll handlers (a sticky header's scrolled shadow) run on both. The spacer is removed when the state ends.
// A sticky element sticks only inside its parent, so the spacer goes at the end of the first sticky element's parent
// (the page wrapper a sticky header sits in), else of <body>: on a full page that wrapper holds the content below.
export const SPACER_ATTR = 'data-parity-scroll-spacer';

// In the page: pad when needed, then scroll. Returns the scroll position reached. A document shorter than the viewport
// reports the viewport's height, so the spacer grows by whatever is still missing once it is in place.
export function scrollAScreenAndAHalf( attr ) {
	const top = Math.round( innerHeight * 1.5 );
	const short = () => top + innerHeight - document.documentElement.scrollHeight;
	const gap = short();
	if ( gap > 0 ) {
		const spacer = document.createElement( 'div' );
		spacer.setAttribute( attr, '' );
		spacer.setAttribute( 'aria-hidden', 'true' );
		spacer.style.height = `${ gap }px`;
		const sticky = [ ...document.body.querySelectorAll( '*' ) ].find( ( e ) => 'sticky' === getComputedStyle( e ).position );
		( sticky?.parentElement || document.body ).appendChild( spacer );
		const more = short();
		if ( more > 0 ) {
			spacer.style.height = `${ gap + more }px`;
		}
	}
	window.scrollTo( { top, behavior: 'instant' } );
	return window.scrollY;
}

// A state after the opening one, scrolled a screen and a half: what appears only after scrolling
// (a floating button, a sticky bar) and the content below the first screen.
export function withAutoScroll( cfg ) {
	if ( false === cfg.autoScroll || ! cfg.states?.length || cfg.states.some( ( s ) => 'auto-scrolled' === s.name ) ) {
		return;
	}
	const scroll = async ( h ) => {
		await h.page.evaluate( scrollAScreenAndAHalf, SPACER_ATTR );
		await h.wait( 1200 );
	};
	cfg.states.splice( 1, 0, { name: 'auto-scrolled', autoScrolled: true, draft: scroll, live: scroll } );
}

// Collects the page's words and controls (or cfg.auto.root's), marking those inside an open modal: the
// comparison narrows to the modal only when both sides have one (a live dialog drawer against a draft
// drawer drawn in the page compares the whole page on both).
export function collectAutoOn( page, side, cfg, lifted = [] ) {
	const opts = cfg.auto || {};
	const exclude = [ ...AUTO_EXCLUDE.filter( ( sel ) => ! lifted.includes( sel ) ), ...( opts.exclude?.[ side ] || [] ) ];
	return page.evaluate( ( [ fn, rootSel, ex ] ) => {
		// eslint-disable-next-line no-new-func
		const collect = new Function( `return (${ fn });` )();
		// An exclusion is a selector or a { js: '(root) => element' } finder (a draft with no class names).
		const excludeEls = ex.filter( ( e ) => e && e.js ).map( ( e ) => {
			try {
				// eslint-disable-next-line no-new-func
				return new Function( 'root', `return (${ e.js })(root);` )( document );
			} catch {
				return null;
			}
		} ).filter( Boolean );
		const shown = ( e ) => e.getClientRects().length && 'hidden' !== getComputedStyle( e ).visibility;
		const root = rootSel ? [ ...document.querySelectorAll( rootSel ) ].find( shown ) : null;
		const modal = [ ...document.querySelectorAll( 'dialog[open], [aria-modal="true"], [role="dialog"]' ) ].find( shown );
		// A root the config names and the page no longer shows (a menu that closes when the page scrolls) is told apart from a page read whole.
		return { ...collect( [ { root, modal, excludeEls }, ex.filter( ( e ) => 'string' === typeof e ), 4000 ] ), rootGone: !! rootSel && ! root };
	}, [ collectAuto.toString(), opts.root?.[ side ] || null, exclude ] );
}

// The page's texts for the words check, over the same part of the page as the automatic check reads.
export function collectTextOn( page, side, cfg, lifted = [] ) {
	const opts = cfg.auto || {};
	const exclude = [ ...AUTO_EXCLUDE.filter( ( sel ) => ! lifted.includes( sel ) ), ...( opts.exclude?.[ side ] || [] ) ].filter( ( sel ) => 'string' === typeof sel );
	return collectText( page, exclude, opts.root?.[ side ] || null );
}

// Everything that moves under the pointer, over the same part of the page (hover-subjects.mjs::collectHoverMoves).
export function collectMovesOn( page, side, cfg, lifted = [] ) {
	const opts = cfg.auto || {};
	const exclude = [ ...AUTO_EXCLUDE.filter( ( sel ) => ! lifted.includes( sel ) ), ...( opts.exclude?.[ side ] || [] ) ].filter( ( sel ) => 'string' === typeof sel );
	return collectHoverMoves( page, exclude, opts.root?.[ side ] || null );
}

// Marks each control flush with a clipping edge (left or right) as cut when the screenshot shows ink
// in the last pixel column inside that edge over the control's rows: a range handle's thumb, which is
// no element, clipped by a drawer's scroll area. c.cut is '' (whole), 'right' or 'left'.
export async function markClipped( ctx, shotPath, auto, fullPage ) {
	const checks = [];
	auto.controls.forEach( ( c, i ) => {
		c.cut = '';
		const top = c.clip && Math.max( c.client.t, c.clip.t, fullPage ? -Infinity : 0 );
		const bot = c.clip && Math.min( c.client.b, c.clip.b, fullPage ? Infinity : auto.vh );
		if ( ! c.clip || bot - top < 2 ) {
			return;
		}
		// A range input's handles paint past its box, so flush (3px) is enough; any other control paints
		// inside its box and is cut only when that box crosses the edge (a checkbox touching it is whole).
		const reach = 'input:range' === c.type ? 3 : -1;
		if ( c.client.r >= c.clip.r - reach ) {
			checks.push( { i, side: 'right', x: c.clip.r, top, bot, bg: c.clip.bg } );
		}
		if ( c.client.l <= c.clip.l + reach ) {
			checks.push( { i, side: 'left', x: c.clip.l, top, bot, bg: c.clip.bg } );
		}
	} );
	if ( ! checks.length ) {
		return;
	}
	const page = await ctx.newPage();
	const uri = 'data:image/png;base64,' + fs.readFileSync( shotPath ).toString( 'base64' );
	let cut;
	try {
		cut = await readCuts( page, uri, checks, auto, fullPage );
	} catch ( e ) {
		// A screenshot the browser cannot decode (a full page tens of thousands of pixels tall) leaves the clip check
		// unread for this shot: its controls carry no `cut`, so the comparison skips them, and the reason is kept.
		checks.forEach( ( c ) => delete auto.controls[ c.i ].cut );
		auto.clipUnread = `${ shotPath }: ${ String( e.message || e ).split( /\r?\n/ )[ 0 ] }`;
		console.warn( `clip check unread: ${ auto.clipUnread }` );
		return;
	} finally {
		await page.close();
	}
	checks.forEach( ( c, k ) => {
		if ( cut[ k ] ) {
			auto.controls[ c.i ].cut = c.side;
		}
	} );
}

// The pixel reads markClipped needs, in a page that decodes the screenshot: true per check where the last column inside
// the clipping edge holds ink over the control's rows.
function readCuts( page, uri, checks, auto, fullPage ) {
	return page.evaluate( async ( [ src, list, dpr, ox, oy ] ) => {
		const img = new Image();
		img.src = src;
		await img.decode();
		const cv = document.createElement( 'canvas' );
		cv.width = img.width;
		cv.height = img.height;
		const g = cv.getContext( '2d', { willReadFrequently: true } );
		g.drawImage( img, 0, 0 );
		const rgb = ( s ) => ( s.match( /[\d.]+/g ) || [] ).map( Number );
		return list.map( ( c ) => {
			const col = 'right' === c.side ? Math.floor( ( c.x + ox ) * dpr ) - 1 : Math.ceil( ( c.x + ox ) * dpr );
			const y0 = Math.ceil( ( c.top + oy ) * dpr );
			const y1 = Math.floor( ( c.bot + oy ) * dpr );
			if ( col < 0 || col >= cv.width || y1 <= y0 ) {
				return false;
			}
			const px = g.getImageData( col, y0, 1, Math.min( y1, cv.height ) - y0 ).data;
			// The container's own ground; a transparent one is read from the pixel above the control.
			let bg = rgb( c.bg );
			if ( bg.length < 3 || 0 === bg[ 3 ] ) {
				bg = [ ...g.getImageData( col, Math.max( 0, y0 - 3 * dpr ), 1, 1 ).data ];
			}
			let ink = 0;
			for ( let p = 0; p < px.length; p += 4 ) {
				if ( [ 0, 1, 2 ].some( ( k ) => Math.abs( px[ p + k ] - bg[ k ] ) > 48 ) ) {
					ink++;
				}
			}
			return ink >= 2 * dpr;
		} );
	}, [ uri, checks, auto.dpr, fullPage ? auto.scrollX : 0, fullPage ? auto.scrollY : 0 ] );
}

// Draft words the route leaves out on purpose: an entry with no link that says it is coming soon (lib/menu-soon-entry.mjs; "Glasses SOON").
// `words` is one run of words the live page lacks; its last word is the badge.
export const soonWords = ( words ) => ! words.some( ( w ) => w.lk ) && isSoonEntry( { label: words.map( ( w ) => w.t ).join( ' ' ), badge: words.length > 1 ? words.at( -1 ).t : '' } );

// The automatic differences of one state at one width, as a pseudo-pair "(auto)".
// A surface read inside its own element (`auto.root`) that one side no longer shows is one row, never its neighbour's whole page compared
// with it. One that neither side shows once the page has scrolled (`scrolled`) has nothing to compare; in any other state it was never read, a row.
export const wordsRead = ( d, l ) => ! d?.rootGone && ! l?.rootGone;
export function autoPair( d, l, cfg, scrolled = false ) {
	if ( ! wordsRead( d, l ) ) {
		const shown = ( x ) => ( x?.rootGone ? 'closed' : 'open' );
		return { words: { draft: 0, live: 0 }, diffs: scrolled && shown( d ) === shown( l ) ? [] : [ { kind: 'auto', key: 'surface-shown', draft: shown( d ), live: shown( l ) } ] };
	}
	return { words: { draft: d?.words.length ?? 0, live: l?.words.length ?? 0 }, diffs: compareAuto( d, l, { ...( cfg.autoTolerance || {} ), normalise: cfg.auto?.normalise, dropped: soonWords } ) };
}
