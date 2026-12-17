// Fix card R150 (LIVE, read only): the Eye Care lens flow's Back button is drawn at step 2 of the flow. The route reads the flow at step 0, where
// the draft draws no Back, so the clone's Back takes the Skip link's look: 42x20, padding 0, rounded, 2px border. The draft's Back (record 1436,
// handler lensBack) has min-height 52, padding 0 20px, a 1px #E6E1DA border and radius 0. The test opens the flow on the clone's product page
// (localhost:8189), picks the first lens option to reach step 2 and reads Back's computed size at the three widths. It passes once the clone is
// rebuilt after the flow's inventory is read at the step where Back is drawn. Writes nothing to any site.
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const CLONE = 'http://localhost:8189/frames/ray-ban-aviator-classic/';

for ( const width of [ 1440, 768, 375 ] ) {
	test( `LIVE: the lens flow's Back button at step 2 is drawn like the draft's (52px high, 0 20px padding, 1px border, square) at ${ width }`, async () => {
		const browser = await chromium.launch( { headless: true } );
		try {
			const page = await browser.newPage( { viewport: { width, height: 900 } } );
			await page.goto( CLONE, { waitUntil: 'networkidle', timeout: 180000 } );
			await page.getByRole( 'button', { name: /Add my prescription/ } ).first().click();
			await page.waitForTimeout( 800 );
			await page.locator( '.sgs-choice-flow-question__option-button:visible' ).first().click();
			await page.waitForTimeout( 800 );
			const back = await page.evaluate( () => {
				const e = document.querySelector( '.sgs-choice-flow__nav-back' );
				if ( ! e || ! e.offsetParent ) return null;
				const s = getComputedStyle( e );
				const r = e.getBoundingClientRect();
				return { height: Math.round( r.height ), paddingLeft: s.paddingLeft, paddingRight: s.paddingRight, border: s.borderTopWidth, radius: s.borderTopLeftRadius };
			} );
			assert.ok( back, 'Back is not drawn at step 2 of the flow' );
			assert.ok( back.height >= 52, `Back is ${ back.height }px high (the draft's is 52): it is sized like the Skip link, not like the site's buttons (${ JSON.stringify( back ) })` );
			assert.equal( back.paddingLeft, '20px', `Back's left padding is ${ back.paddingLeft } (the draft's is 20px)` );
			assert.equal( back.paddingRight, '20px', `Back's right padding is ${ back.paddingRight } (the draft's is 20px)` );
			assert.equal( back.border, '1px', `Back's border is ${ back.border } (the draft's is 1px)` );
			assert.equal( back.radius, '0px', `Back's radius is ${ back.radius } (the draft's is 0)` );
		} finally { await browser.close(); }
	} );
}
