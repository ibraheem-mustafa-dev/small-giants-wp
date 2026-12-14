// lib/harness-evaluate.mjs::evaluateAsync, on a real page. Under the harness the page's clock is paused, so an in-page function that
// awaits a timer never returned: intake.mjs eye-care-ward-end --surfaces lens-configurator sat idle in the skeletons step (14 December
// 2026) in lib/skeleton-reveal.mjs::probeToggles, which waits 250ms after each click, with no Node timer and an idle Chrome, while
// the same read on a draft served on its own (tests/skeleton-reveal-reach-inventory.test.mjs) passed. Its settle step then hung the
// same way on endTransitions, which ends on two requestAnimationFrame callbacks. The clock is run beside the function until it
// returns; a page with no harness is evaluated as it is.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preparePage } from '../lib/intake-harness.mjs';
import { evaluateAsync, clockDriven } from '../lib/harness-evaluate.mjs';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const ended = ( p, ms = 6000 ) => Promise.race( [ p.then( ( v ) => ( { value: v } ), ( e ) => ( { error: e.message } ) ), new Promise( ( done ) => setTimeout( () => done( { hung: true } ), ms ).unref() ) ] );
const later = async ( n ) => {
	await new Promise( ( r ) => setTimeout( r, 250 ) );
	return n * 2;
};
const harnessPage = async () => {
	const page = await browser.newPage();
	await preparePage( page, {} );
	await page.goto( 'data:text/html,<body>x</body>' );
	return page;
};

test( 'MUST FAIL: a plain evaluate of a function that awaits a timer never returns under the harness clock (the hang)', async () => {
	const page = await harnessPage();
	assert.deepEqual( await ended( page.evaluate( later, 21 ), 1500 ), { hung: true } );
	await page.close();
} );

test( 'evaluateAsync returns that function\'s value under the harness clock, and its errors as they are', async () => {
	const page = await harnessPage();
	assert.deepEqual( await ended( evaluateAsync( page, later, 21 ) ), { value: 42 } );
	assert.match( ( await ended( evaluateAsync( page, async () => {
		await new Promise( ( r ) => setTimeout( r, 100 ) );
		throw new Error( 'draft threw' );
	} ) ) ).error, /draft threw/ );
	await page.close();
} );

test( 'evaluateAsync gives up on a function that never returns, within the virtual time it is given', async () => {
	const page = await harnessPage();
	const e = await ended( evaluateAsync( page, function never() {
		return new Promise( () => {} );
	}, null, {}, 320 ) );
	assert.match( e.error, /harness: never did not return within 320ms of virtual time/ );
	await page.close();
} );

test( 'a page with no harness (a draft served on its own) is evaluated as it is', async () => {
	const page = await browser.newPage();
	await page.goto( 'data:text/html,<body>x</body>' );
	assert.deepEqual( await ended( evaluateAsync( page, later, 5 ) ), { value: 10 } );
	await page.close();
} );

test( 'a clock step that fails while the function is still running fails the evaluate, naming the error', async () => {
	const never = () => new Promise( () => {} );
	const page = { evaluate: ( f ) => ( f === never ? never() : Promise.resolve( true ) ), clock: { runFor: async () => {
		throw new Error( 'a draft timer threw' );
	} } };
	assert.match( ( await ended( evaluateAsync( page, never, null, {}, 64 ) ) ).error, /a draft timer threw/ );
} );

test( 'a function that awaits a frame returns too, and an evaluate that waits on nothing never moves the virtual clock', async () => {
	const page = await harnessPage();
	const driven = clockDriven( page );
	// parity/lib/devtools.mjs::endTransitions ends on two requestAnimationFrame callbacks.
	const frames = () => new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( () => done( 'two frames' ) ) ) );
	assert.deepEqual( await ended( page.evaluate( frames ), 1500 ), { hung: true } );
	assert.deepEqual( await ended( driven.evaluate( frames ) ), { value: 'two frames' } );
	const now = () => page.evaluate( () => Date.now() );
	const before = await now();
	for ( let i = 0; i < 20; i++ ) {
		assert.equal( await driven.evaluate( ( n ) => n + 1, i ), i + 1 );
	}
	assert.equal( await now(), before, '20 plain evaluates ran no virtual time' );
	// Every other member is the page's own.
	assert.equal( driven.url(), page.url() );
	await page.close();
} );

test( 'the reveal reads of a state-opened surface evaluate through clockDriven', () => {
	const src = fs.readFileSync( fileURLToPath( new URL( '../lib/skeleton-inventory.mjs', import.meta.url ) ), 'utf8' );
	assert.match( src, /const driven = clockDriven\( page \);/ );
	assert.match( src, /discoverReveals\( driven, \{ root: args\[ 0 \]/ );
	assert.match( src, /readReveals\( \{ page: driven, / );
	assert.match( src, /const r = await driven\.evaluate\( collect, args \);\n\t\t\tif \( r\.error \) \{\n\t\t\t\tthrow new Error\( `\$\{ r\.error \} in a reveal state/ );
} );
