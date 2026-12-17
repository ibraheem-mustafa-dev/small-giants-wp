// Fix card R015 (LIVE, read only): Mama's header at tablet and mobile. The draft draws its burger in a left grid cell (left edge 20px at 768, 8px at 375);
// the merged header block takes the desktop element's centred justify-content at those widths, so the clone's burger sits in the middle of its left
// column (136px at 768, 38px at 375). The test reads the burger's left edge on the draft (127.0.0.1:5390/Home.dc.html) and the clone (localhost:8141)
// and asserts the clone is within 2px of the draft. Passes once a width the node's draft element is absent at is written from the element's own
// read there. Writes nothing to any site. (Eye Care's EC-010 half, the account and basket icons at the right edge, already holds on the clone at 375.)
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const DRAFT = 'http://127.0.0.1:5390/Home.dc.html';
const CLONE = 'http://localhost:8141/';

async function burgerLeft( browser, url, width ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	try {
		await page.goto( url, { waitUntil: 'networkidle', timeout: 180000 } );
		await page.waitForTimeout( 1200 );
		return await page.evaluate( () => {
			const e = [ ...document.querySelectorAll( 'header button' ) ].find( ( b ) => b.offsetParent && /^open menu$/i.test( b.getAttribute( 'aria-label' ) || '' ) );
			return e ? Math.round( e.getBoundingClientRect().left ) : null;
		} );
	} finally {
		await page.close();
	}
}

for ( const width of [ 768, 375 ] ) {
	test( `LIVE: Mama's burger sits at the draft's left position at ${ width }`, async () => {
		const browser = await chromium.launch( { headless: true } );
		try {
			const draft = await burgerLeft( browser, DRAFT, width );
			const clone = await burgerLeft( browser, CLONE, width );
			assert.notEqual( draft, null, 'the draft shows no burger' );
			assert.notEqual( clone, null, 'the clone shows no burger' );
			assert.ok( Math.abs( clone - draft ) <= 2, `the clone's burger starts ${ clone }px from the left, the draft's ${ draft }px` );
		} finally {
			await browser.close();
		}
	} );
}
