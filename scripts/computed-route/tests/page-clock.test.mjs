// Every page a stage opens, on either side, is told one time (lib/page-clock.mjs). MUST FAIL: a clone run on a Friday read the built page's
// own Friday against a draft held on a Wednesday, took the draft's ordinary Friday for the built page's marked one, and wrote the ordinary look over it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { loadDraft } from '../lib/draft-boot.mjs';
import { CLOSED_CLOCK, preparedBrowser } from '../lib/apply-read.mjs';
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { OPEN_CLOCK, onClock } from '../lib/page-clock.mjs';

const PAGE = `data:text/html,${ encodeURIComponent( '<p id="d"></p><script>document.getElementById("d").textContent = new Date().toISOString().slice( 0, 13 )</script>' ) }`;
const OPEN = new Date( OPEN_CLOCK ).toISOString().slice( 0, 13 );
const shown = ( page ) => page.textContent( '#d' );
let browser;
before( async () => ( browser = await chromium.launch( { headless: true } ) ) );
after( () => browser?.close() );

test( 'MUST FAIL: a draft load, a built page opened through the helpers and Apply\'s two sides all show the same hour', async () => {
	const draft = await browser.newPage();
	await loadDraft( draft, () => draft.goto( PAGE ), { what: 'clock' } );
	const built = await browser.newPage();
	await makeHelpers( built, 'live', { cb: ( u ) => u, RESOLVE: '() => null' } ).goto( PAGE );
	const sides = await Promise.all( [ 'draft', 'live' ].map( async ( side ) => {
		const page = await preparedBrowser( browser, { side } ).newPage();
		await page.goto( PAGE );
		return shown( page );
	} ) );
	assert.deepEqual( [ await shown( draft ), await shown( built ), ...sides ], [ OPEN, OPEN, OPEN, OPEN ] );
} );

test( 'a reader\'s own time is kept: the closed clock, and the intake\'s virtual clock', async () => {
	const closed = await preparedBrowser( browser, { side: 'live', clock: CLOSED_CLOCK } ).newPage();
	await onClock( closed );
	await closed.goto( PAGE );
	assert.equal( await shown( closed ), new Date( CLOSED_CLOCK ).toISOString().slice( 0, 13 ) );
	const virtual = await ( await browser.newContext() ).newPage();
	await virtual.clock.install( { time: '2026-01-05T10:00:00Z' } );
	await onClock( virtual );
	await virtual.goto( PAGE );
	assert.equal( await shown( virtual ), '2026-01-05T10' );
} );

test( 'every way a page script asks for the time answers with the one clock, and a date built from parts is left alone', async () => {
	const page = await onClock( await browser.newPage() );
	await page.goto( PAGE );
	const got = await page.evaluate( () => {
		class Later extends Date {}
		const d = new Date( 2020, 1, 2 );
		return { words: new Date( Date() ).getTime(), own: new d.constructor().getTime(), now: Date.now(), parts: d.getFullYear(), later: [ new Later().getTime(), new Later() instanceof Later ], is: d instanceof Date, utc: Date.UTC( 2020, 0, 1 ) };
	} );
	assert.equal( got.words, OPEN_CLOCK );
	assert.equal( got.own, OPEN_CLOCK );
	assert.ok( got.now >= OPEN_CLOCK && got.now < OPEN_CLOCK + 600000 );
	assert.deepEqual( [ got.parts, got.later, got.is, got.utc ], [ 2020, [ OPEN_CLOCK, true ], true, Date.UTC( 2020, 0, 1 ) ] );
} );
