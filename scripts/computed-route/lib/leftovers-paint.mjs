// A value the built page already paints is no leftover (Spec 48 FR-48-122). Fill judges a row against the block's bare default look, so a
// hover a parent's setting holds, or a display a layout draws on an inner wrapper, is reported as unheld; the built page is the judge.
// Each open row's element is read at 1440 and its row dropped where it paints the draft's value (a default hover or focus change: where the
// element reads the same under the pointer as at rest). A row whose element or value cannot be read stays open. Reads only.
import fs from 'node:fs';
import path from 'node:path';
import { inPool, pagePool } from '../../parity/lib/page-pool.mjs';
import { loadChromium } from './fill-read.mjs';
import { cssValue } from './fill-part-css.mjs';
import { gotoRetrying } from './goto-retry.mjs';
import { otherStructure, visibility } from './leftovers-visible.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { widestRead } from './per-width.mjs';

const BOX = /^(padding|margin|border-width|border-style|border-color|border-radius)$/;
const SIDE_PROPS = { padding: 'padding-X', margin: 'margin-X', 'border-width': 'border-X-width', 'border-style': 'border-X-style', 'border-color': 'border-X-color' };

const sides = ( text ) => {
	const p = String( text ).trim().split( /\s+(?![^()]*\))/ );
	return [ p[ 0 ], p[ 1 ] ?? p[ 0 ], p[ 2 ] ?? p[ 0 ], p[ 3 ] ?? p[ 1 ] ?? p[ 0 ] ];
};

// One property's value in the form two readings are compared in.
function formOf( property, value ) {
	const s = String( value ).trim().replace( /["']/g, '' ).toLowerCase();
	if ( 'font-family' === property ) {
		return s.split( ',' )[ 0 ].trim();
	}
	const colour = /^(#|rgb|transparent)/.test( s ) ? parseColour( s ) : null;
	if ( colour ) {
		return 0 === colour.a ? 'transparent' : toHex( colour ).toLowerCase();
	}
	if ( /^-?[\d.]+(px)?$/.test( s ) ) {
		return String( Math.round( parseFloat( s ) * 2 ) / 2 );
	}
	if ( /^(align|justify)-/.test( property ) && 'stretch' === s ) {
		return 'normal';
	}
	if ( 'text-align' === property && 'start' === s ) {
		return 'left';
	}
	// A transition list shorter than the element's own repeats.
	return /^transition-/.test( property ) ? [ ...new Set( s.split( /,\s*(?![^(]*\))/ ) ) ].join( ', ' ) : s.replace( /\s+/g, ' ' );
}

// The draft's value of a row as CSS text at one read width (by default its widest), or null where the row names none there that a
// computed style can show. A `presence` row whose draft hides the element reads as `display: none` there.
export function draftText( { property, value }, width = null ) {
	let v = value;
	try {
		v = JSON.parse( value );
	} catch {}
	if ( null === v || undefined === v || /^\(/.test( property ) || /^sgs|\s/.test( property ) ) {
		return null;
	}
	if ( 'object' === typeof v && null !== width && Object.keys( v ).some( ( k ) => /^\d+$/.test( k ) ) ) {
		if ( undefined === v[ width ] ) {
			return null;
		}
		v = v[ width ];
	} else if ( 'object' === typeof v && undefined !== widestRead( v ) ) {
		v = widestRead( v );
	}
	const text = 'object' === typeof v ? cssValue( property, v ) : String( v );
	return null === text || /url\(/.test( text ) ? null : text;
}

// Whether the computed text `live` shows the draft text. fontPx: the element's font size, for a line height given as a ratio.
export function shows( property, draft, live, fontPx ) {
	if ( '' === live || null === live || undefined === live ) {
		return false;
	}
	if ( 'line-height' === property && /^[\d.]+$/.test( draft ) ) {
		return Math.abs( parseFloat( draft ) * fontPx - parseFloat( live ) ) < 1;
	}
	// A pill radius and a half radius both round a square box fully.
	const full = ( t ) => sides( t ).every( ( x ) => '50%' === x || parseFloat( x ) >= 999 );
	if ( 'border-radius' === property && full( draft ) && full( live ) ) {
		return true;
	}
	if ( BOX.test( property ) ) {
		return sides( draft ).map( ( x ) => formOf( property, x ) ).join() === sides( live ).map( ( x ) => formOf( property, x ) ).join();
	}
	return formOf( property, draft ) === formOf( property, live );
}

// The selectors a row's element is looked for by, inside its node: a part of a shop block by its live selector, else the row's own path.
export function selectorsOf( { node, part }, liveSelectors = {} ) {
	const root = `.${ node }`;
	const slot = ( part ?? '' ).replace( /::[\w-]+$/, '' );
	if ( /^[\w-]+$/.test( slot ) && ! /^(a|p|svg|img|span|li)$/.test( slot ) ) {
		return liveSelectors[ slot ] ? [ `${ root } :is(${ liveSelectors[ slot ] })`, `${ root }:is(${ liveSelectors[ slot ] })` ] : [];
	}
	if ( ! slot ) {
		return [ root ];
	}
	return slot.startsWith( '.' ) ? [ `${ root } ${ slot }`, `${ root }${ slot }` ] : [ `${ root } ${ slot }` ];
}

const readIn = ( { selectors, pseudo, property, sideProp } ) => {
	for ( const q of selectors ) {
		let el = null;
		try {
			el = document.querySelector( q );
		} catch {
			continue;
		}
		if ( el ) {
			const s = getComputedStyle( el, pseudo );
			const names = 'border-radius' === property ? [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( d ) => `border-${ d }-radius` ) : sideProp ? [ 'top', 'right', 'bottom', 'left' ].map( ( d ) => sideProp.replace( 'X', d ) ) : [ property ];
			return { q, value: names.map( ( n ) => s.getPropertyValue( n ) ).join( ' ' ), font: parseFloat( s.fontSize ) };
		}
	}
	return null;
};

// What lib/leftovers-visible.mjs::visibility is asked of one row found at the selector `q`.
export const rowAsk = ( l, q, pseudo ) => {
	const hides = 'presence' === l.property;
	const textAt = hides ? () => ( /hidden/.test( l.value ) ? 'none' : null ) : ( width ) => draftText( l, width );
	return { q, pseudo, property: hides ? 'display' : l.property, textAt, raw: l.value };
};

// The open leftovers the page does not already paint, less those whose draft value would paint nothing different
// (lib/leftovers-visible.mjs). page: a Playwright page on the built surface at 1440. tree: the Fill run's Filled tree; on a page built
// from another structure no row is judged, and each stays open naming why (`notComparable`). built: the tree the page was built from.
// A row read on the page, differing, whose draft value a visitor would see is marked `seen`.
export async function unpainted( page, open, liveSelectors = {}, tree = null, built = null ) {
	const other = tree ? await otherStructure( page, tree, built ) : null;
	if ( other ) {
		return open.map( ( l ) => ( { ...l, notComparable: other } ) );
	}
	const left = [];
	for ( const l of open ) {
		const state = 'block-default-state' === l.cause ? /on (hover|focus)/.exec( l.detail ?? '' )?.[ 1 ] : null;
		const draft = state ? '' : draftText( l );
		const selectors = l.node && null !== draft ? selectorsOf( l, liveSelectors ) : [];
		const pseudo = /::[\w-]+$/.exec( l.part ?? '' )?.[ 0 ] ?? null;
		const ask = { selectors, pseudo, property: l.property, sideProp: SIDE_PROPS[ l.property ] ?? null };
		const got = selectors.length ? await page.evaluate( readIn, ask ) : null;
		let painted = false;
		let seen = false;
		if ( got && state ) {
			try {
				const target = page.locator( got.q ).first();
				await ( 'hover' === state ? target.hover( { timeout: 800, force: true } ) : target.focus( { timeout: 800 } ) );
				await page.waitForTimeout( 350 );
				const after = await page.evaluate( readIn, ask );
				painted = !! after && shows( l.property, got.value, after.value, got.font );
				seen = !! after && ! painted;
				await page.mouse.move( 0, 0 );
				await target.evaluate( ( el ) => el.blur?.() );
			} catch {}
		} else if ( ! got && 'presence' === l.property && /hidden/.test( l.value ) && selectors.length && l.part && await page.$( `.${ l.node }` ) ) {
			// The draft hides a part the built node does not print: it is hidden.
			painted = true;
		} else if ( got ) {
			const answer = shows( l.property, draft, got.value, got.font ) ? null : await visibility( page, rowAsk( l, got.q, pseudo ) );
			painted = null === answer || 'invisible' === answer;
			seen = 'visible' === answer;
		}
		painted || left.push( seen ? { ...l, seen } : l );
	}
	return left;
}

// The live selectors a Fill run's part-look report names, by part.
export function liveSelectorsIn( dir ) {
	const file = path.join( dir, 'part-look', 'report.json' );
	return fs.existsSync( file ) ? Object.assign( {}, ...Object.values( JSON.parse( fs.readFileSync( file, 'utf8' ) ).surfaces ).map( ( s ) => s.liveSelectors || {} ) ) : {};
}

const readTree = ( file ) => ( file && fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );

// The rows one page load judges: enough that opening the page is a small part of it, few enough that a long list is shared out evenly.
export const ROWS_PER_PAGE = 60;

// A reader of built pages: check( url, open, dir, builtFile ) returns the leftovers of the page at `url` it does not paint, in the order
// given (dir: the Fill run; builtFile: the tree the page was built from). Each row is judged on its own, so a list is judged in parts, as
// many at once as `pool` (the walkers' own page budget) gives; completeRuns shares the same pool between surfaces. Every part has a browser
// of its own: pages of one browser photographed at the same time disturb each other's pictures, and a value that paints nothing then reads
// as one that does.
export async function builtReader( { load = loadChromium, pool = pagePool(), rows = ROWS_PER_PAGE } = {} ) {
	const { chromium } = await load();
	const part = async ( url, open, live, trees ) => {
		const browser = await chromium.launch();
		try {
			const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
			const answer = await gotoRetrying( page, url, { waitUntil: 'load', timeout: 60000 } );
			return ! answer || answer.ok() ? await unpainted( page, open, live, ...trees ) : open;
		} finally {
			await browser.close();
		}
	};
	return {
		pool,
		async check( url, open, dir, builtFile = null ) {
			const live = liveSelectorsIn( dir );
			const trees = [ readTree( path.join( dir, 'filled.tree.json' ) ), readTree( builtFile ) ];
			const parts = Array.from( { length: Math.ceil( open.length / rows ) }, ( _, i ) => open.slice( i * rows, ( i + 1 ) * rows ) );
			return ( await inPool( parts, ( p ) => part( url, p, live, trees ), pool, { poll: 1000 } ) ).flat();
		},
	};
}
