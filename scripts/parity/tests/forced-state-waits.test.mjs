// lib/devtools.mjs::forcedPseudo waits for no drawn frame (a forced state is style alone, and a walk forces hundreds), while a
// dwell the page's scripts need still does, and a zero dwell is no wait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { forcedPseudo, pageDwell } from '../lib/devtools.mjs';
import { resolveFinder } from '../lib/collect.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );

const PAGE = '<style>button{color:rgb(0,0,0);transition:color .2s}button:hover{color:rgb(255,0,0)}</style><button>Go</button>';

test( 'a forced state is read at its end without a drawn frame of its own; a dwell still draws them', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( PAGE );
		const cdp = await page.context().newCDPSession( page );
		await cdp.send( 'DOM.enable' );
		await cdp.send( 'CSS.enable' );
		const calls = [];
		const evaluate = page.evaluate.bind( page );
		page.evaluate = ( fn, ...args ) => {
			calls.push( fn.name );
			return evaluate( fn, ...args );
		};
		const colour = await forcedPseudo( cdp, page, 'button', resolveFinder.toString(), [ 'hover' ], () => evaluate( () => getComputedStyle( document.querySelector( 'button' ) ).color ) );
		assert.equal( colour, 'rgb(255, 0, 0)' );
		assert.ok( ! calls.includes( 'framesDrawn' ), 'no frame wait around a forced state' );
		calls.length = 0;
		await pageDwell( page, 0 );
		assert.deepEqual( calls, [], 'a zero dwell is no wait' );
		await pageDwell( page, 10 );
		assert.ok( calls.includes( 'framesDrawn' ), 'a dwell for the scripts still draws frames' );
	} finally {
		await browser.close();
	}
} );
