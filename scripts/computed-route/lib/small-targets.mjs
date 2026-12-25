// The controls a finished clone draws with a tap area under 44px (Spec 48 FR-48-136). A draft's size overrules the 44px house target
// (Spec 48 FR-48-8, rule 3 of lib/fill-dimensions.mjs, which only raises a size under 24px), so nothing here changes a page: the run
// ends by listing each control, its size and the pages it stands on, for a person to decide on.
// Read on the built pages, at rest: a control inside a closed menu, drawer or pop-up is not drawn and is not listed.
import fs from 'node:fs';
import path from 'node:path';
import { inPool, pagePool } from '../../parity/lib/page-pool.mjs';
import { loadChromium } from './fill-read.mjs';

export const TARGET = 44;
export const TARGETS_FILE = 'small-controls.json';
export const TARGET_WIDTHS = [ 375, 1440 ];

// In the page: every drawn control whose tap area is under `target` px across or down, as { name, part, w, h, tapW, tapH }. The tap
// area is what a press at that point reaches, so a hit area drawn round the control counts and a neighbour lying over it does not.
// A link inside a sentence is left out: its size is the line's (WCAG 2.5.8's inline exception).
export function targetsInPage( target ) {
	const CONTROLS = 'a[href], button, summary, select, textarea, input:not([type=hidden]), [role=button], [role=tab], [role=switch]';
	const reach = target / 2;
	const words = ( el ) => ( el.getAttribute( 'aria-label' ) || el.innerText || el.value || el.getAttribute( 'title' ) || el.getAttribute( 'placeholder' ) || '' ).replace( /\s+/g, ' ' ).trim();
	const partOf = ( el ) => {
		const own = [ ...el.classList ].find( ( c ) => /__/.test( c ) ) ?? [ ...el.classList ].find( ( c ) => /^(sgs|wc|wp)-(?!c-)/.test( c ) );
		const host = el.parentElement?.closest( '[class*="sgs-"], [class*="wc-block"], [class*="wp-block"]' );
		return own ?? ( host ? `${ [ ...host.classList ].find( ( c ) => /^(sgs|wc|wp)-/.test( c ) ) ?? '' } ${ el.tagName.toLowerCase() }`.trim() : el.tagName.toLowerCase() );
	};
	const inSentence = ( el ) => 'A' === el.tagName && 'inline' === getComputedStyle( el ).display && [ ...el.parentElement.childNodes ].some( ( n ) => 3 === n.nodeType && n.data.trim() );
	const out = [];
	for ( const el of document.querySelectorAll( CONTROLS ) ) {
		if ( ! el.checkVisibility( { checkVisibilityCSS: true, checkOpacity: true } ) || inSentence( el ) || el.closest( '#wpadminbar' ) ) {
			continue;
		}
		let r = el.getBoundingClientRect();
		if ( r.width <= 1 || r.height <= 1 || ( r.width >= target && r.height >= target ) ) {
			continue;
		}
		el.scrollIntoView( { block: 'center', inline: 'center', behavior: 'instant' } );
		r = el.getBoundingClientRect();
		const cx = r.left + r.width / 2;
		const cy = r.top + r.height / 2;
		const label = el.closest( 'label' );
		const mine = ( x, y ) => {
			const at = document.elementFromPoint( x, y );
			return !! at && ( el.contains( at ) || ( !! label && label.contains( at ) ) );
		};
		const run = ( dx, dy ) => {
			let n = 0;
			while ( n < reach && mine( cx + dx * ( n + 0.5 ), cy + dy * ( n + 0.5 ) ) ) {
				n++;
			}
			return n;
		};
		// A control something else covers (an off-screen skip link, a slide behind another) answers no press at its centre.
		if ( ! mine( cx, cy ) ) {
			continue;
		}
		// The probe steps in whole pixels, so an area within a step of the drawn box is the drawn box.
		const area = ( drawn, reached ) => ( reached > drawn + 1.5 ? reached : drawn );
		const tapW = area( r.width, run( -1, 0 ) + run( 1, 0 ) );
		const tapH = area( r.height, run( 0, -1 ) + run( 0, 1 ) );
		if ( tapW < target || tapH < target ) {
			out.push( { name: words( el ).slice( 0, 60 ), part: partOf( el ), w: Math.round( r.width ), h: Math.round( r.height ), tapW: Math.round( tapW ), tapH: Math.round( tapH ) } );
		}
	}
	return out;
}

// One row per control: the same control at the same size on several pages or widths is said once. reads: [ { page, width, rows } ].
export function groupTargets( reads ) {
	const by = new Map();
	for ( const { page, width, rows } of reads ) {
		for ( const r of rows ) {
			const id = JSON.stringify( [ r.part, r.name, r.tapW, r.tapH ] );
			const row = by.get( id ) ?? by.set( id, { ...r, widths: [], pages: [] } ).get( id );
			row.widths.includes( width ) || row.widths.push( width );
			row.pages.includes( page ) || row.pages.push( page );
		}
	}
	return [ ...by.values() ].sort( ( a, b ) => Math.min( a.tapW, a.tapH ) - Math.min( b.tapW, b.tapH ) || a.part.localeCompare( b.part ) );
}

// The run's line. rows: groupTargets(); unread: the addresses that did not load.
export const targetsLine = ( rows, unread, file ) => `controls under ${ TARGET }px: ${ rows.length }${ rows.length ? ` (smallest ${ rows.slice( 0, 3 ).map( ( r ) => `"${ r.name || r.part }" ${ r.tapW }x${ r.tapH }` ).join( ', ' ) })` : '' }; nothing was changed${ unread.length ? `; ${ unread.length } pages not read` : '' }. ${ file }`;

// Reads every page once at each width and writes <dir>/small-controls.json: { target, widths, rows, unread }. pages: [ { key, url } ].
export async function listSmallTargets( { pages, dir, load = loadChromium, pool = pagePool(), target = TARGET } ) {
	const urls = new Map();
	pages.forEach( ( { key, url } ) => url && ! urls.has( url ) && urls.set( url, key ) );
	const jobs = [ ...urls ].flatMap( ( [ url, key ] ) => TARGET_WIDTHS.map( ( width ) => ( { url, key, width } ) ) );
	const unread = new Set();
	const { chromium } = await load();
	const browser = await chromium.launch();
	let reads = [];
	try {
		reads = await inPool( jobs, async ( { url, key, width } ) => {
			const page = await browser.newPage( { viewport: { width, height: 900 }, reducedMotion: 'reduce' } );
			try {
				const answer = await page.goto( url, { waitUntil: 'load', timeout: 60000 } );
				if ( answer && ! answer.ok() ) {
					throw new Error( `answered ${ answer.status() }` );
				}
				return { page: key, width, rows: await page.evaluate( targetsInPage, target ) };
			} catch {
				unread.add( key );
				return { page: key, width, rows: [] };
			} finally {
				await page.close();
			}
		}, pool, { poll: 1000 } );
	} finally {
		await browser.close();
	}
	const rows = groupTargets( reads );
	const file = path.join( dir, TARGETS_FILE );
	fs.writeFileSync( file, JSON.stringify( { target, widths: TARGET_WIDTHS, rows, unread: [ ...unread ] }, null, 1 ) );
	return { rows, unread: [ ...unread ], file };
}
