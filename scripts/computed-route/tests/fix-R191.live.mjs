// LIVE (R191, D9-e): read-only. Indus About clone: the timeline list's text colour must not change on hover where the draft's does
// not. Today `.sgs-timeline__list` computes rgb(30, 42, 60) at rest and rgb(216, 202, 80) on hover at 1440 (Fill's state hold wrote
// textColourHover brand-gold while the rest colour was never saved). Passes after a rebuild when rest and hover agree and equal the
// draft root's colour at 1440. Needs http://localhost:8179 (clone) and http://127.0.0.1:5392 (draft). Run: node tools/run-tests.mjs --live tests/fix-R191.live.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( 'playwright' );

test( 'LIVE R191: the Indus About timeline list keeps one text colour on hover, equal to the draft root\'s', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.goto( 'http://localhost:8179/about/', { waitUntil: 'networkidle', timeout: 180000 } );
		const sel = '.sgs-timeline__list';
		await page.locator( sel ).first().scrollIntoViewIfNeeded();
		const colour = () => page.locator( sel ).first().evaluate( ( el ) => getComputedStyle( el ).color );
		await page.mouse.move( 5, 5 );
		await page.waitForTimeout( 600 );
		const rest = await colour();
		await page.locator( sel ).first().hover( { position: { x: 3, y: 3 } } );
		await page.waitForTimeout( 800 );
		const hover = await colour();
		assert.equal( hover, rest, `timeline list colour: rest ${ rest }, hover ${ hover } (the draft's does not change on hover)` );
	} finally {
		await browser.close();
	}
} );
