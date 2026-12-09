// The basket's summary card under its order column once the draft's grid stacks (data/part-locators.json group `wc`, part `summary`,
// flag `stackGapBefore`; lib/fill-part-look-page.mjs::gapBefore): the grid's row gap above the card is read as the card's top margin
// (sgsSummaryMargin), so the stacked basket keeps the draft's space between the items and the card (Mama's: 20px at 375, 24px at
// 768). Side by side (a wide screen), the gap between the two is a column gap and the card reads no space above. Tests marked
// MUST FAIL fail without the code they name. Planted pages; no site, no draft.
// Run: node --test tests/part-look-summary-gap.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage, primitive } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const CARD = '<aside id="card" style="border:2px solid #3A2A22;border-radius:28px;padding:24px;display:flex;flex-direction:column;gap:12px"><div>Summary</div><div style="display:flex;justify-content:space-between"><span>Subtotal</span><b>£12.00</b></div><div style="display:flex;justify-content:space-between"><span>Total</span><span>£15.00</span></div><a href="Checkout.dc.html">Checkout securely</a></aside>';
const COLUMN = '<div style="display:flex;flex-direction:column;gap:16px"><div style="border:2px solid #000;padding:14px"><span>Zookies</span> <span>£12.00</span></div></div>';
// The basket grid: `cols` its columns, `gap` its gap (both axes), the card after the column (`cardFirst` puts it first).
const basket = ( { cols = '1fr', gap = '20px', cardFirst = false, display = 'grid' } = {} ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><div style="display:${ display };grid-template-columns:${ cols };gap:${ gap };align-items:start">${ cardFirst ? CARD + COLUMN : COLUMN + CARD }</div></main></body>`;
async function card( html ) {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'summary' ], props: READ_PROPS, pages: { checkout: 'Checkout.dc.html' } } );
	assert.equal( found.summary?.length, 1, 'the card is the summary' );
	return found.summary[ 0 ].styles;
}

test( 'MUST FAIL: a stacked grid\'s row gap above the summary card is the card\'s top margin', async () => {
	const s = await card( basket() );
	assert.equal( s[ 'stack:gap-before' ], '20px' );
	assert.deepEqual( primitive( 'margin', s ), { top: 20, right: 0, bottom: 0, left: 0 } );
	assert.equal( ( await card( basket( { gap: '24px' } ) ) )[ 'stack:gap-before' ], '24px' );
} );

test( 'MUST FAIL: side by side, the gap is a column gap and the card reads no space above', async () => {
	const s = await card( basket( { cols: '1.5fr 1fr', gap: '40px' } ) );
	assert.equal( s[ 'stack:gap-before' ], '' );
	assert.deepEqual( primitive( 'margin', s ), { top: 0, right: 0, bottom: 0, left: 0 } );
} );

test( 'negative controls: a card first in its grid, or in a row, reads no space above', async () => {
	assert.equal( ( await card( basket( { cardFirst: true } ) ) )[ 'stack:gap-before' ], '' );
	assert.equal( ( await card( basket( { display: 'flex' } ) ) )[ 'stack:gap-before' ], '' );
} );
