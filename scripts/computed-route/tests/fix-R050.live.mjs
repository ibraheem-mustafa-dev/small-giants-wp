// Fix card R050 (LIVE, read only): Mama's Help FAQ. From the third item on, the clone's heading (and the +/x icon border, which is currentColor) are the eyebrow's pink
// rgb(142, 52, 68) because Solve writes the eyebrow's draft values onto the item root; the draft's headings are cocoa rgb(58, 42, 34) in every
// item. The test reads each question header's colour at rest on the draft (127.0.0.1:5390/Help.dc.html) and on the clone (localhost:8141/help/)
// at 1440 and asserts the clone's colours equal the draft's, item by item. It passes once each repeated item's draftSlots name its own header
// and the clone is rebuilt. Writes nothing to any site.
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const DRAFT = 'http://127.0.0.1:5390/Help.dc.html';
const CLONE = 'http://localhost:8141/help/';

async function headerColours( browser, url, selector ) {
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	try {
		await page.goto( url, { waitUntil: 'networkidle', timeout: 180000 } );
		await page.waitForTimeout( 1500 );
		return await page.evaluate( ( sel ) => [ ...document.querySelectorAll( sel ) ].filter( ( e ) => e.offsetParent && /\?/.test( e.textContent ) ).map( ( e ) => {
			const icon = e.querySelector( 'svg' );
			return { question: e.textContent.trim().slice( 0, 30 ), colour: getComputedStyle( e ).color, iconColour: icon ? getComputedStyle( icon ).color : null };
		} ), selector );
	} finally {
		await page.close();
	}
}

test( "LIVE: every Help FAQ question heading is the draft's colour, not the eyebrow's pink, from the third item on", async () => {
	const browser = await chromium.launch( { headless: true } );
	try {
		const draft = await headerColours( browser, DRAFT, 'button' );
		const clone = await headerColours( browser, CLONE, 'summary' );
		assert.ok( draft.length >= 8, `the draft shows ${ draft.length } questions, expected at least 8` );
		assert.equal( clone.length, draft.length, 'the clone and the draft show different numbers of questions' );
		const wrong = clone.map( ( c, i ) => ( { i: i + 1, ...c, draftColour: draft[ i ].colour } ) ).filter( ( c ) => c.colour !== c.draftColour );
		assert.deepEqual( wrong, [], `${ wrong.length } of ${ clone.length } items differ from the draft's colour, e.g. item ${ wrong[ 0 ] && wrong[ 0 ].i } is ${ wrong[ 0 ] && wrong[ 0 ].colour } (icon ${ wrong[ 0 ] && wrong[ 0 ].iconColour }) against the draft's ${ wrong[ 0 ] && wrong[ 0 ].draftColour }` );
	} finally {
		await browser.close();
	}
} );
