// The shop filter panel's header and frame are registered parts (data/part-locators.json, group shopfilter): `filter-header` is the
// bar holding the panel's heading and close, as wide as the panel, with whatever wraps it for its padding; `filter-drawer` is the box
// whose outline is the drawer's frame. Both settings hold one length (per device), so a value is written as a length and never as a box
// of four sides. A heading inside an inset panel is no header bar: nothing is read, and the live header keeps its own padding.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const read = ( file ) => JSON.parse( fs.readFileSync( new URL( file, import.meta.url ), 'utf8' ) );
const LOC = read( '../data/part-locators.json' );
const SETTINGS = read( '../../../plugins/sgs-blocks/includes/woocommerce/shop-settings/settings.json' );
const BLOCK = 'woocommerce/product-filters';
const GROUP = LOC.groups.shopfilter;
const PARTS = [ 'filter-header', 'filter-drawer' ];

const CHEVRON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="2"><path d="M5 9l7 7 7-7"></path></svg>';
const GROUPS = [ 'Gender', 'Colour', 'Price' ].map( ( g ) => `<div style="border-bottom:1px solid #E6E1DA"><button aria-expanded="true" style="width:100%;background:none;border:0;padding:16px 0;display:flex;justify-content:space-between"><span>${ g }</span><span>${ CHEVRON }</span></button></div>` ).join( '' );
const CLOSE = '<button aria-label="Close filters" style="background:none;border:0;font-size:28px;min-width:44px;min-height:44px">×</button>';
const page0 = ( body ) => `<!doctype html><body style="margin:0;font:14.5px sans-serif"><main>Shop</main>${ body }</body>`;
// The full-screen drawer: the header bar is a child of the panel and carries its own padding and rule.
const FLUSH = page0( `<aside style="position:fixed;inset:0;background:#FAF8F5;display:flex;flex-direction:column">
	<div id="bar" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E6E1DA"><span style="font-size:22px">Filter</span>${ CLOSE }</div>
	<div style="padding:0 24px 24px">${ GROUPS }</div></aside>` );
// A dimmed backdrop holding a framed sheet, the header's padding on a wrapper round its row.
const FRAMED = page0( `<div role="dialog" aria-modal="true" style="position:fixed;inset:0;background:rgba(0,0,0,.4)">
	<div id="sheet" style="position:absolute;right:0;top:0;bottom:0;width:340px;background:#fff;border:2px solid #222">
		<div id="bar" style="padding:12px 18px"><div style="display:flex;justify-content:space-between"><h2 style="margin:0">Refine</h2><button aria-label="Close" style="border:0;background:none"><svg width="20" height="20" viewBox="0 0 24 24" stroke="#111"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div></div>
		<div style="padding:0 18px">${ GROUPS }</div>
	</div></div>` );
// The panel pads its whole content: the heading row is inset, so it states no header padding.
const INSET = page0( `<aside style="position:fixed;inset:0;background:#fff;padding:0 24px">
	<div style="display:flex;justify-content:space-between"><span style="font-size:22px">Filter</span>${ CLOSE }</div>
	${ GROUPS }</aside>` );
const NONE = page0( '<div role="dialog" aria-modal="true" style="position:fixed;right:0;top:0;width:300px;height:100%;background:#fff"><div style="display:flex;justify-content:space-between;padding:20px"><span>Bag</span><button aria-label="Close bag">×</button></div><a href="/checkout">Checkout</a></div>' );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 375, height: 812 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const find = async ( html ) => {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: { anchors: GROUP.anchors, parts: GROUP.parts }, names: PARTS, props: READ_PROPS, pages: {} } );
};
const boxOf = ( id ) => page.evaluate( ( i ) => Math.round( document.getElementById( i ).getBoundingClientRect().width ), id );
// The settings' css_property as the settings table states it (what the framework database is seeded from).
const writes = ( reads ) => {
	const { rows, names } = blockRows( BLOCK );
	const stated = rows.map( ( r ) => ( { ...r, css_property: SETTINGS.settings.find( ( s ) => s.attr === r.attr_name )?.css_property ?? r.css_property } ) );
	const build = buildLook( { block: BLOCK, rows: stated, names, locators: GROUP, reads: Object.fromEntries( PARTS.map( ( p ) => [ p, { 768: reads[ p ] || [], 375: reads[ p ] || [] } ] ) ), snapshot: null } );
	return Object.fromEntries( build.writes.map( ( w ) => [ w.attr, w.value ] ) );
};

test( 'the full-screen drawer: its padded header bar and its frameless panel are read, and written as single lengths', async () => {
	const reads = await find( FLUSH );
	assert.equal( reads[ 'filter-header' ]?.length, 1 );
	assert.equal( reads[ 'filter-header' ][ 0 ].styles[ 'padding-left' ], '24px' );
	assert.equal( reads[ 'filter-drawer' ]?.length, 1 );
	assert.equal( reads[ 'filter-drawer' ][ 0 ].box.w, 375 );
	assert.deepEqual( writes( reads ), { sgsShopHeaderPaddingBlock: { tablet: '20px' }, sgsShopHeaderPaddingInline: { tablet: '24px' }, sgsShopDrawerFrameWidth: { tablet: '0px' } } );
} );

test( 'a framed sheet on a backdrop: the sheet is the frame, and the padded wrapper round the heading row is the header', async () => {
	const reads = await find( FRAMED );
	assert.equal( reads[ 'filter-drawer' ]?.[ 0 ]?.box.w, await boxOf( 'sheet' ) );
	assert.equal( reads[ 'filter-header' ]?.[ 0 ]?.box.w, await boxOf( 'bar' ) );
	assert.deepEqual( writes( reads ), { sgsShopHeaderPaddingBlock: { tablet: '12px' }, sgsShopHeaderPaddingInline: { tablet: '18px' }, sgsShopDrawerFrameWidth: { tablet: '2px' } } );
} );

test( 'control: a heading row inside a padded panel is no header bar, so no header padding is written', async () => {
	const reads = await find( INSET );
	assert.deepEqual( reads[ 'filter-header' ] || [], [] );
	assert.deepEqual( Object.keys( writes( reads ) ), [ 'sgsShopDrawerFrameWidth' ] );
} );

test( 'control: a page with a basket drawer and no filter panel finds neither part and writes nothing', async () => {
	const reads = await find( NONE );
	assert.deepEqual( [ ...( reads[ 'filter-header' ] || [] ), ...( reads[ 'filter-drawer' ] || [] ) ], [] );
	assert.deepEqual( writes( reads ), {} );
} );
