// The gap between a basket's order column and its summary card once the draft's grid stacks (the `wc` group's `layout` part, the
// parent of the summary card; the setting that paints `row-gap` on it, sgsRowGap). The finder reads an element's row gap as
// `rows:gap` only where it draws its children on more than one row (lib/fill-part-look-page.mjs::rowsGap), so a row gap is the look
// at the widths where the grid stacks (Mama's basket: 24px at 768, 20px at 375) and nothing at a wide screen, where the column and
// the card share one row and the gap between them is a column gap; the setting is written for the stacking widths alone
// (lib/fill-part-look.mjs::primitive `row-gap`, tiersFor). Tests marked MUST FAIL fail without the code they name. Planted pages;
// no site, no draft.
// Run: node --test tests/part-look-stack-gap.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, primitive, unreadWhy } from '../lib/fill-part-look.mjs';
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
// The basket grid: `cols` its columns, `gap` its gap (both axes), `display` grid or a flex row (`wrap` lets the row wrap).
const basket = ( { cols = '1fr', gap = '20px', display = 'grid', wrap = false } = {} ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><div style="display:${ display };${ wrap ? 'flex-wrap:wrap;' : '' }grid-template-columns:${ cols };gap:${ gap };align-items:start">${ COLUMN }${ CARD }</div></main></body>`;
async function layout( html ) {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'layout' ], props: READ_PROPS, pages: { checkout: 'Checkout.dc.html' } } );
	assert.equal( found.layout?.length, 1, 'the grid holding the summary card is the layout' );
	return found.layout[ 0 ].styles;
}

const ROW = { attr_name: 'sgsRowGap', attr_type: 'object', css_property: 'row-gap', css_element: 'layout', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null };
const build = ( reads ) => buildLook( { block: 'woocommerce/cart', rows: [ ROW ], names: [ 'sgsRowGap' ], locators: { anchors: {}, parts: { layout: { from: 'page', match: {} } } }, reads: { layout: reads } } );
const inst = ( styles ) => [ { key: 'k', tag: 'div', text: '', styles } ];

test( 'MUST FAIL: a stacked grid reads its row gap as the layout\'s row gap', async () => {
	const s = await layout( basket() );
	assert.equal( s[ 'rows:gap' ], '20px' );
	assert.equal( primitive( 'row-gap', s ), 20 );
	assert.equal( primitive( 'row-gap', await layout( basket( { gap: '24px' } ) ) ), 24 );
	// A flex row that wraps the card under the column draws two rows too.
	assert.equal( ( await layout( basket( { display: 'flex', wrap: true, gap: '18px', cols: 'none' } ).replace( '<aside id="card" style="', '<aside id="card" style="width:100%;' ) ) )[ 'rows:gap' ], '18px' );
} );

test( 'MUST FAIL: side by side, the row gap paints nothing and the width states none', async () => {
	const s = await layout( basket( { cols: '1.5fr 1fr', gap: '40px' } ) );
	assert.equal( s[ 'row-gap' ], '40px', 'the browser still computes the row gap' );
	assert.equal( s[ 'rows:gap' ], '' );
	assert.equal( primitive( 'row-gap', s ), undefined );
	assert.equal( primitive( 'row-gap', await layout( basket( { display: 'flex', gap: '40px' } ) ) ), undefined, 'a flex row on one line' );
} );

test( 'MUST FAIL: the setting is written for the stacking widths alone', () => {
	const out = build( { 1440: inst( { display: 'grid', 'row-gap': '40px', 'rows:gap': '' } ), 768: inst( { display: 'grid', 'row-gap': '24px', 'rows:gap': '24px' } ), 375: inst( { display: 'grid', 'row-gap': '20px', 'rows:gap': '20px' } ) } );
	assert.deepEqual( out.writes.find( ( w ) => 'sgsRowGap' === w.attr )?.value, { tablet: '24px', mobile: '20px' } );
} );

test( 'negative controls: one row at every width writes nothing and says why; a stacked grid with no gap writes nothing', () => {
	const one = inst( { display: 'grid', 'row-gap': '40px', 'rows:gap': '' } );
	assert.equal( build( { 1440: one, 768: one, 375: one } ).writes.find( ( w ) => 'sgsRowGap' === w.attr ), undefined );
	assert.match( unreadWhy( 'row-gap', one[ 0 ].styles ), /one row/ );
	const none = inst( { display: 'grid', 'row-gap': 'normal', 'rows:gap': 'normal' } );
	assert.equal( build( { 1440: one, 768: none, 375: none } ).writes.find( ( w ) => 'sgsRowGap' === w.attr ), undefined );
	assert.equal( primitive( 'row-gap', { display: 'block', 'row-gap': '20px' } ), undefined, 'a read with no rows:gap states no row gap' );
} );
