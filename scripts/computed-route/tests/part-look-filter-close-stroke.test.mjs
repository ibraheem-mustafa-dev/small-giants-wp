// The shop filter drawer's close icon line (`sgsShopCloseIconStroke`, in the units of the live glyph's 24-unit viewBox) is written from
// a draft that draws the close as an svg: the draft's stroke scaled by 24 over its own viewBox, so the live glyph, drawn at the draft
// glyph's size (`sgsShopCloseIconSize`), paints the same width on screen. A draft that draws the cross as text (Eye Care's 28px x) has
// no line to read, so no stroke is written. Eye Care's filter drawer opens only through its client entry in
// sites/eye-care-ward-end/build/part-look.json (`shop-filter`), which sets the draft's own `filtersOpen` state.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const read = ( url ) => JSON.parse( fs.readFileSync( new URL( url, import.meta.url ), 'utf8' ) );
const LOC = read( '../data/part-locators.json' );
const surface = Object.values( LOC.surfaces ).find( ( s ) => 'woocommerce/product-filters' === s.block );
const G = LOC.groups[ surface.group ];
const PART = 'filter-close';
const BLOCK = 'woocommerce/product-filters';

const dialog = ( close ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main>Shop</main>
<div role="dialog" aria-modal="true" style="position:fixed;right:0;top:0;width:320px;height:100%;background:#fff;padding:16px">
	<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:20px">Filters</span>${ close }</div>
	<div style="margin-top:16px"><button type="button" aria-pressed="false">Frames</button> <button type="button" aria-pressed="false">Lenses</button> <button type="button" aria-pressed="false">Contact lenses</button></div>
</div></body>`;
const LINE = 'stroke="#141414" stroke-linecap="round" fill="none"';
const svgClose = ( { size = 18, box = 16, width = 1.8, extra = '' } = {} ) => `<button type="button" aria-label="Close" style="border:0;background:none;padding:8px"><svg width="${ size }" height="${ size }" viewBox="0 0 ${ box } ${ box }"><path d="M3 3l10 10M13 3L3 13" stroke-width="${ width }" ${ extra } ${ LINE }/></svg></button>`;
const textClose = '<button type="button" aria-label="Close filters" style="background:none;border:0;font-size:28px;min-width:44px;min-height:44px">×</button>';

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
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ PART ], props: READ_PROPS, pages: {} } );
	return r[ PART ] || [];
};
const row = ( attr, property, type = 'string' ) => ( { attr_name: attr, attr_type: type, css_property: property, css_element: PART, css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, inspector_control_type: 'NumberControl' } );
const build = ( found ) => buildLook( { block: BLOCK, rows: [ row( 'sgsShopCloseIconStroke', 'stroke-width' ) ], names: [ 'sgsShopCloseIconStroke' ], locators: { anchors: G.anchors, parts: { [ PART ]: G.parts[ PART ] } }, reads: { [ PART ]: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, found ] ) ) }, snapshot: { palette: [], spacing: [], fontSizes: [] } } );

test( 'MUST FAIL: a close drawn as a 1.8-unit line on a 16-unit viewBox is read as 2.7 units of the live 24-unit viewBox and written', async () => {
	const found = await find( dialog( svgClose() ) );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ].styles[ 'glyph:stroke' ], '2.7' );
	const out = build( found );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsShopCloseIconStroke', '2.7' ] ] );
} );

test( 'control: a line drawn on the live 24-unit viewBox itself keeps its width, and a non-scaling line is taken at the glyph\'s drawn width', async () => {
	assert.equal( ( await find( dialog( svgClose( { size: 24, box: 24, width: 2 } ) ) ) )[ 0 ].styles[ 'glyph:stroke' ], '2' );
	assert.equal( ( await find( dialog( svgClose( { size: 12, box: 16, width: 1.5, extra: 'vector-effect="non-scaling-stroke"' } ) ) ) )[ 0 ].styles[ 'glyph:stroke' ], '3', '1.5px on a 12px glyph is 3 of 24 units' );
} );

test( 'control: Eye Care\'s text cross has no line to read, so no stroke is written', async () => {
	const found = await find( dialog( textClose ) );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ].styles[ 'glyph:stroke' ], '' );
	assert.deepEqual( build( found ).writes, [] );
} );

test( 'control: a filled svg close has no line either', async () => {
	const found = await find( dialog( '<button type="button" aria-label="Close"><svg width="18" height="18" viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" fill="#000"/></svg></button>' ) );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ].styles[ 'glyph:stroke' ], '' );
} );

test( 'Eye Care\'s part-look entry for the filter drawer goes to the shop and sets a state the draft itself starts shut', () => {
	const entry = read( '../../../sites/eye-care-ward-end/build/part-look.json' ).surfaces[ 'shop-filter' ];
	assert.equal( entry.route, 'shop' );
	assert.match( entry.init, /setState\(\s*\{\s*filtersOpen:\s*true\s*\}\s*\)/ );
	const draft = fs.readFileSync( new URL( '../../../sites/eye-care-ward-end/handoff/Eye Care Birmingham.dc.html', import.meta.url ), 'utf8' );
	assert.match( draft, /filtersOpen:\s*false/, 'the draft\'s own state name' );
	assert.match( draft, /toggleFilters:\s*\(\)\s*=>\s*this\.setState\(\s*s\s*=>\s*\(\{\s*filtersOpen:\s*!s\.filtersOpen/, 'the draft opens its drawer by that state' );
} );
