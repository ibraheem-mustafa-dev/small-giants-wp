// Fix card R067, the LIVE half (read only; it needs the draft servers and a rebuilt Indus Our Story page, so it runs with `node tools/run-tests.mjs --live`,
// not in the default suite): the touch strip's look on the clone against the draft. The offline half is tests/fix-R067.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- LIVE (read only; its pass needs a rebuild of the Indus Our Story page): the touch strip's look on the clone against the draft, at tablet and mobile. ----
// The draft's strip (R.noPin, under 1024px) at 375 and 768: a 56px year, a 190px photo, a 24px card radius and a 21px title. Its hint words
// ('Swipe through our story') are no block setting's value (panelHint is one value for the pinned form, as on the hand-built site), so the hint waits for Bean's ruling and is not compared.
// The clone's narrow form is the block's default today (96px year, 396px photo, 30px radius, no hint). Draft http://127.0.0.1:5392, clone http://localhost:8179.
const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const DRAFT = 'http://127.0.0.1:5392/Indus%20Foods%20Website%20v2.dc.html#/our-story';
const CLONE = 'http://localhost:8179/about/our-story/';
async function stripLook( browser, url, width ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	try {
		await page.goto( url, { waitUntil: 'networkidle', timeout: 60000 } );
		await page.waitForTimeout( 2500 );
		return await page.evaluate( () => {
			const all = [ ...document.querySelectorAll( '*' ) ];
			const year = all.find( ( e ) => ! e.children.length && /^1962$/.test( e.textContent.trim() ) );
			let card = year;
			while ( card && ! card.querySelector( 'img,image-slot' ) ) card = card.parentElement;
			const photo = card.querySelector( 'img,image-slot' );
			const hint = all.find( ( e ) => [ ...e.childNodes ].some( ( c ) => 3 === c.nodeType && /Swipe through our story/i.test( c.textContent ) ) );
			const title = [ ...card.querySelectorAll( 'h2,h3,h4' ) ][ 0 ];
			return {
				yearSize: getComputedStyle( year ).fontSize,
				photoHeight: `${ Math.round( photo.getBoundingClientRect().height ) }px`,
				cardRadius: getComputedStyle( card ).borderRadius,
				titleSize: getComputedStyle( title ).fontSize,
				hint: hint ? `${ hint.textContent.trim() } ${ getComputedStyle( hint ).fontSize }` : 'none',
			};
		} );
	} finally {
		await page.close();
	}
}

for ( const width of [ 375, 768 ] ) {
	test( `LIVE: the Our Story timeline's touch strip at ${ width } matches the draft's year, photo, radius and title`, async () => {
		const browser = await chromium.launch( { headless: true } );
		try {
			const draft = await stripLook( browser, DRAFT, width );
			const clone = await stripLook( browser, CLONE, width );
			assert.deepEqual( clone, draft, `the clone's strip ${ JSON.stringify( clone ) } against the draft's ${ JSON.stringify( draft ) }` );
		} finally {
			await browser.close();
		}
	} );
}
