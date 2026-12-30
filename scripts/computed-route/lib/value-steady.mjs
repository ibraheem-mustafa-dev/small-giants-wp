// The same draft read twice gives the same values, for the check before a clone (tools/value-check.mjs): a draft that rolls dice
// (Math.random in its floating shapes) would otherwise differ between any two fresh readings, and read as a change of the route's.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

// The dice every page starts with: one fixed sequence of numbers from 0 to 1, begun again on each load.
export const DICE = '( () => { let s = 0x2f6e2b1; Math.random = () => { s = ( s + 0x6d2b79f5 ) | 0; let t = Math.imul( s ^ ( s >>> 15 ), 1 | s ); t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t; return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296; }; } )()';

// Every browser this process opens from the route folder's own Playwright gives its pages the fixed dice.
export function steadyBrowser( chromium ) {
	const open = chromium.launch.bind( chromium );
	chromium.launch = async ( ...a ) => {
		const browser = await open( ...a );
		const context = browser.newContext.bind( browser );
		browser.newContext = async ( ...b ) => {
			const c = await context( ...b );
			await c.addInitScript( DICE );
			return c;
		};
		return browser;
	};
}

export const steadyRoute = ( route ) => steadyBrowser( createRequire( path.join( fs.realpathSync( route ), 'fill.mjs' ) )( 'playwright' ).chromium );
