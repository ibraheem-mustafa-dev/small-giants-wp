import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { awaitPanel, fireScript } from '../lib/fill-state-script.mjs';
import { watchWork } from '../lib/pending-work.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser.close() );

test( 'MUST FAIL: a panel a timer opens is counted on a machine so busy that one read outlasts the whole wait', async () => {
	const page = await browser.newPage();
	await page.setContent( '<a id="t">Menu</a><div id="panel" style="display:none"><p>one</p><p>two</p></div>' );
	await page.evaluate( watchWork );
	const args = [ '#t', resolveFinder.toString(), [], [ 'onMouseEnter' ] ];
	await page.evaluate( () => {
		document.getElementById( 't' ).__reactProps$t = { onMouseEnter: () => {} };
	} );
	const base = await page.evaluate( fireScript, args );
	await page.evaluate( () => {
		setTimeout( () => {
			document.getElementById( 'panel' ).style.display = 'block';
		}, 150 );
	} );
	// The first count is taken before the panel's timer fires and then takes 700 ms to come back.
	let counted = 0;
	const slow = new Proxy( page, {
		get: ( target, key ) => ( 'evaluate' === key
			? async ( fn, arg ) => {
				const out = await target.evaluate( fn, arg );
				if ( fn === fireScript && 0 === counted++ ) {
					await new Promise( ( r ) => setTimeout( r, 700 ) );
				}
				return out;
			}
			: 'function' === typeof target[ key ] ? target[ key ].bind( target ) : target[ key ] ),
	} );
	assert.ok( await awaitPanel( slow, args, base ) > base );
	await page.close();
} );
