// The shop filter panel's close icon is a registered part: data/part-locators.json has a surface for woocommerce/product-filters
// (the block holding sgsShopCloseIconSize and sgsShopCloseIconStrokeWidth) whose close part finds the draft's X, whether the draft draws
// it as an svg in a button or as a text glyph, and finds nothing but the filter panel's own close (a menu or basket drawer's close,
// a disclosure chevron, a colour swatch). The Eye Care fixture is the shop's filter drawer from its handoff draft, trimmed
// (sites/eye-care-ward-end/handoff "Eye Care Birmingham.dc.html": the aside at inset 0, a header holding the heading and the
// 28px text X, disclosure buttons with chevrons, swatches, a range input and the footer buttons).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const surface = Object.values( LOC.surfaces ).find( ( s ) => 'woocommerce/product-filters' === s.block );
const PART = 'filter-close';

const SVG_DIALOG = `<!doctype html><body style="margin:0;font:16px sans-serif"><main>Shop</main>
<div role="dialog" aria-modal="true" style="position:fixed;right:0;top:0;width:320px;height:100%;background:#fff;padding:16px">
	<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:20px">Filters</span><button type="button" aria-label="Close" style="border:0;background:none;padding:8px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="1.5"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>
	<div style="margin-top:16px"><button type="button" aria-pressed="false">Frames</button> <button type="button" aria-pressed="false">Lenses</button> <button type="button" aria-pressed="false">Contact lenses</button></div>
</div></body>`;

const CHEVRON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="2" aria-hidden="true"><path d="M5 9l7 7 7-7"></path></svg>';
const GROUPS = [ 'Gender', 'Colour', 'Price' ].map( ( g ) => `<div style="border-bottom:1px solid #E6E1DA"><button aria-expanded="true" style="width:100%;background:none;border:0;padding:16px 0;display:flex;justify-content:space-between;min-height:52px"><span>${ g }</span><span>${ CHEVRON }</span></button><div style="display:flex;gap:12px"><button aria-label="Black" style="width:30px;height:30px;border-radius:50%;padding:0"></button><button aria-label="Tortoise" style="width:30px;height:30px;border-radius:50%;padding:0"></button></div></div>` ).join( '' );
const eyeCare = ( extra = '' ) => `<!doctype html><body style="margin:0;font:14.5px sans-serif"><header style="position:sticky;top:0"><a href="#">Home</a><button aria-label="Close menu" style="font-size:28px;min-width:44px;min-height:44px">×</button></header><main>${ extra }Shop</main>
<aside style="position:fixed;inset:0;background:#FAF8F5;display:flex;flex-direction:column">
	<div style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px"><span style="font-size:22px">Filter</span><button aria-label="Close filters" style="background:none;border:0;font-size:28px;min-width:44px;min-height:44px">×</button></div>
	<div style="flex:1;padding:0 24px">${ GROUPS }<input type="range" min="60" max="340" aria-label="Maximum price"><div><span>£59</span><span>£339</span></div></div>
	<div style="padding:16px 24px"><button>Clear</button> <button>Show 12 frames</button></div>
</aside></body>`;
const BAG = '<div role="dialog" aria-modal="true" style="position:fixed;right:0;top:0;width:300px;height:100%;background:#fff"><div style="display:flex;justify-content:space-between"><span>Bag</span><button aria-label="Close bag" style="font-size:26px;min-width:44px;min-height:44px">×</button></div><div><a href="/checkout">Checkout</a> <span>£120.00</span></div></div>';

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

const find = async ( html ) => {
	await page.setContent( html );
	const G = LOC.groups[ surface.group ];
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ PART ], props: READ_PROPS, pages: {} } );
	return r[ PART ] || [];
};

test( 'the shop filter block is a shop surface with a close-icon part', () => {
	assert.ok( surface, 'no part-look surface has block woocommerce/product-filters' );
	assert.equal( surface.pageRole, 'shop' );
	assert.ok( LOC.groups[ surface.group ].parts[ PART ], `group ${ surface.group } has no ${ PART } part` );
} );

test( 'a close X drawn as an svg in a button is found as the 24px svg itself, not the button around it', async () => {
	const found = await find( SVG_DIALOG );
	assert.deepEqual( found.map( ( i ) => `${ i.styles.width } by ${ i.styles.height }` ), [ '24px by 24px' ] );
} );

test( 'the draft\'s text X (the Eye Care filter drawer) is found, once, as the heading row\'s button with its glyph measured', async () => {
	const found = await find( eyeCare() );
	assert.equal( found.length, 1, `found ${ found.length }` );
	assert.equal( found[ 0 ].tag, 'button' );
	assert.equal( found[ 0 ].styles[ 'min-width' ], '44px' );
	assert.ok( Number( found[ 0 ].styles[ 'glyph:w' ] ) > 5, 'the text glyph\'s ink box is read' );
	assert.ok( Number( found[ 0 ].styles[ 'glyph:share' ] ) > 0, 'the live glyph\'s ink share turns it into a size' );
} );

test( 'control: a menu or basket drawer\'s own close, disclosure chevrons and colour swatches are never the filter close', async () => {
	const found = await find( eyeCare( BAG ) );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ].styles[ 'min-width' ], '44px' );
	const label = await page.evaluate( () => [ ...document.querySelectorAll( 'aside button' ) ].map( ( b ) => b.getAttribute( 'aria-label' ) ) );
	assert.ok( label.includes( 'Close filters' ), 'fixture has the filter close' );
} );

test( 'control: a page with a basket drawer and menu but no filter panel finds no filter close', async () => {
	const found = await find( `<!doctype html><body style="margin:0"><header><a href="#">Home</a><button aria-label="Close menu" style="font-size:28px">×</button></header><main>Shop</main>${ BAG }</body>` );
	assert.deepEqual( found, [] );
} );

test( 'MUST FAIL: the typed X is measured as a cross, so its stroke follows the draft\'s line, while a drawn X keeps its own stroke', async () => {
	const [ typed ] = await find( eyeCare() );
	assert.equal( typed.styles[ 'glyph:cross' ], 'x' );
	assert.ok( Number( typed.styles[ 'glyph:line' ] ) > 0, 'the typed glyph\'s line is measured' );
	const [ drawn ] = await find( SVG_DIALOG );
	assert.equal( drawn.styles[ 'glyph:line' ], '' );
	assert.equal( drawn.styles[ 'glyph:stroke' ], '1.5' );
} );
