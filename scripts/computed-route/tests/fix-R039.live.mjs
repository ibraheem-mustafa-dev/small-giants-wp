// Fix card R039 (LIVE, read only): the Eye Care Contact page's WhatsApp button. The draft's button holds an img 21x21 of whatsapp-ink.svg, whose viewBox is 24 and
// whose glyph spans 2 to 22, so its drawn ink is 21 x 20/24 = 17.5px. Fill wrote iconSize 21px from the box, and the block's own WhatsApp svg fills its viewBox, so
// the clone's ink is about 21px (3.5px larger). The test reads the drawn ink of the clone's glyph (the path's bounding box inside the 21px svg) and asserts it is
// within 1px of the draft's 17.5px (the card's measurement of the draft asset). It passes once Fill sizes an icon by drawn ink. Writes nothing to any site.
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const CLONE = 'http://localhost:8189/contact/';
const DRAFT_INK = 17.5;

test( "LIVE: the Contact page's WhatsApp glyph is drawn at the draft's ink size (17.5px), not the box size", async () => {
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.goto( CLONE, { waitUntil: 'networkidle', timeout: 180000 } );
		await page.waitForTimeout( 1000 );
		const ink = await page.evaluate( () => {
			const a = [ ...document.querySelectorAll( '[class*="wp-block-sgs-whatsapp"]' ) ].find( ( e ) => e.offsetParent && /^WhatsApp\s+0\d/.test( e.textContent.trim() ) );
			const path = a && a.querySelector( 'svg path' );
			if ( ! path ) return null;
			const r = path.getBoundingClientRect();
			return { width: r.width, height: r.height };
		} );
		assert.ok( ink, 'the WhatsApp button shows no svg glyph' );
		assert.ok( Math.abs( ink.width - DRAFT_INK ) <= 1, `the clone's glyph ink is ${ ink.width.toFixed( 1 ) }px wide, the draft's is ${ DRAFT_INK }px` );
	} finally {
		await browser.close();
	}
} );
