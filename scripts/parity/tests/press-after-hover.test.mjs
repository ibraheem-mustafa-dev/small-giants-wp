// lib/parts.mjs::readParts reads a part's press after the hover's animation has told the page's scripts it ended, so a
// script that clears its press effect on any `animationend` does not clear the one the press starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { drawnFrames } from '../lib/devtools.mjs';
import { readParts } from '../lib/parts.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );

test( 'the press is armed and made only once the animation events already due have been sent', async () => {
	const steps = [];
	const answers = { listParts: [ { i: 0, name: 'order' } ], hoverPointOf: { x: 5, y: 5 } };
	const page = {
		evaluate: async ( fn ) => {
			steps.push( fn.name );
			return answers[ fn.name ] ?? null;
		},
		waitForTimeout: async () => {},
		mouse: { move: async () => {}, down: async () => steps.push( 'mouse.down' ), up: async () => {} },
	};
	await readParts( page, { sel: '.x' }, [], '(f) => null', 0 );
	const down = steps.indexOf( 'mouse.down' );
	const arm = steps.lastIndexOf( 'effectArm', down );
	const read = steps.lastIndexOf( 'partLayers', down );
	assert.ok( down > 0 && arm > read && read > 0 );
	// Frames are drawn between the last read of the hovered part and the arming of the press.
	assert.ok( steps.slice( read, arm ).includes( 'framesDrawn' ), `steps before the press: ${ steps.slice( 0, down ).join( ' ' ) }` );
} );

test( 'a finished animation’s animationend has reached the page’s script once drawnFrames resolves', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( '<style>@keyframes sweep { to { opacity: 0.5 } } p { animation: sweep 60s }</style><p>x</p>' );
		await page.evaluate( () => {
			window.__ended = false;
			document.querySelector( 'p' ).addEventListener( 'animationend', () => ( window.__ended = true ) );
			document.getAnimations().forEach( ( a ) => a.finish() );
		} );
		await drawnFrames( page );
		assert.equal( await page.evaluate( () => window.__ended ), true );
	} finally {
		await browser.close();
	}
} );
