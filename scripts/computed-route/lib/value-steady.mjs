// The same draft read twice gives the same values, for the check before a clone (tools/value-check.mjs): a draft that rolls dice
// (Math.random in its floating shapes) would otherwise differ between any two fresh readings, and read as a change of the route's. A draft whose
// web fonts are late on a busy machine would be measured in a stand-in font: here that is a failed reading, never a value.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fontsMissing } from './part-look-run.mjs';

// The dice every page starts with: one fixed sequence of numbers from 0 to 1, begun again on each load.
export const DICE = '( () => { let s = 0x2f6e2b1; Math.random = () => { s = ( s + 0x6d2b79f5 ) | 0; let t = Math.imul( s ^ ( s >>> 15 ), 1 | s ); t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t; return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296; }; } )()';

const FONT_WAIT_MS = 30000;
// The route's short wait for a page's fonts (lib/fill-read.mjs::fontsReady, which carries on when the time is up) becomes a long one that throws.
const isFontWait = ( fn, arg ) => 'function' === typeof fn && 'number' === typeof arg && String( fn ).includes( 'document.fonts.ready' );
export function steadyPage( page, missingOn = fontsMissing ) {
	const evaluate = page.evaluate.bind( page );
	page.evaluate = async ( fn, arg ) => {
		if ( ! isFontWait( fn, arg ) ) {
			return evaluate( fn, arg );
		}
		const missing = await missingOn( { evaluate }, FONT_WAIT_MS );
		if ( missing.length ) {
			throw new Error( `web fonts did not load in ${ FONT_WAIT_MS / 1000 }s, so nothing is read in a stand-in font: ${ [ ...new Set( missing ) ].join( '; ' ) }` );
		}
		return true;
	};
	return page;
}

// Every browser this process opens from the route folder's own Playwright gives its pages the fixed dice and the long wait for fonts.
export function steadyBrowser( chromium ) {
	const open = chromium.launch.bind( chromium );
	chromium.launch = async ( ...a ) => {
		const browser = await open( ...a );
		const context = browser.newContext.bind( browser );
		browser.newContext = async ( ...b ) => {
			const c = await context( ...b );
			await c.addInitScript( DICE );
			const page = c.newPage.bind( c );
			c.newPage = async ( ...p ) => steadyPage( await page( ...p ) );
			return c;
		};
		return browser;
	};
}

export const steadyRoute = ( route ) => steadyBrowser( createRequire( path.join( fs.realpathSync( route ), 'fill.mjs' ) )( 'playwright' ).chromium );
