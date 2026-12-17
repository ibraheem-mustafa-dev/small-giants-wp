// Fix card R162 (LIVE, read only): the Eye Care lens flow's 'Type it in' prescription section. The draft draws the six numbers (right and left eye: sphere,
// cylinder, axis) as a neat grid: three columns headed SPH, CYL and AXIS, one row per eye, the inputs carrying a placeholder and no visible label. The clone, built
// from labels only, stacks six full-width inputs (820px wide, one above the other) with 'Right sphere' style labels, because the panel is closed at the step the route
// reads and fieldOf derives no column heading, row heading, hidden label or third width. The test walks the clone's flow (Add my prescription, first option three
// times, Type it in) and asserts the six inputs sit in three columns and two rows and the column headings SPH, CYL and AXIS are shown. It passes once the fix reads
// the panel open and writes columnHeading, rowHeading, labelStyle hidden and the width third. Writes nothing to any site. (The upload box half is not asserted:
// the card says the box may be acceptable as it is.)
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const CLONE = 'http://localhost:8189/frames/ray-ban-aviator-classic/';

test( "LIVE: the lens flow's typed prescription is a three-column grid with SPH, CYL and AXIS headings, as the draft's is", async () => {
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 1000 } } );
		await page.goto( CLONE, { waitUntil: 'networkidle', timeout: 180000 } );
		await page.waitForTimeout( 1000 );
		await page.getByRole( 'button', { name: /Add my prescription/ } ).first().click();
		for ( let i = 0; i < 3; i++ ) {
			await page.waitForTimeout( 600 );
			await page.locator( '.sgs-choice-flow-question__option-button:visible' ).nth( 0 ).click();
		}
		await page.waitForTimeout( 600 );
		await page.locator( '.sgs-choice-flow-question__option-button:visible', { hasText: /Type it in/ } ).click();
		await page.waitForTimeout( 800 );
		const read = await page.evaluate( () => {
			const inputs = [ ...document.querySelectorAll( '.sgs-choice-flow input[type=number]' ) ].filter( ( e ) => e.offsetParent );
			const rect = ( e ) => e.getBoundingClientRect();
			const words = document.querySelector( '.sgs-choice-flow' ).innerText;
			return {
				count: inputs.length,
				columns: new Set( inputs.map( ( e ) => Math.round( rect( e ).left ) ) ).size,
				rows: new Set( inputs.map( ( e ) => Math.round( rect( e ).top ) ) ).size,
				headings: [ 'SPH', 'CYL', 'AXIS' ].filter( ( h ) => new RegExp( `(^|\\n)\\s*${ h }\\s*($|\\n)`, 'i' ).test( words ) ),
			};
		} );
		assert.equal( read.count, 6, `the clone shows ${ read.count } number inputs, expected the draft's six` );
		assert.equal( read.columns, 3, `the six inputs sit in ${ read.columns } column(s) and ${ read.rows } row(s), the draft's is 3 columns by 2 rows` );
		assert.equal( read.rows, 2, `the six inputs sit in ${ read.rows } row(s), the draft's is 2` );
		assert.deepEqual( read.headings, [ 'SPH', 'CYL', 'AXIS' ], `the column headings shown are ${ JSON.stringify( read.headings ) }` );
	} finally {
		await browser.close();
	}
} );
