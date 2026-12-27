// The shop filter's brand search box is read from the draft (R118, EC-085): data/part-locators.json surface shop-filter-search, group
// filtersearch, part `input` (the css_element sgs/filter-search's settings on the input carry: inputBorderColour, textColour and, from the
// R118 block half, inputFontSize, inputFontWeight, inputFontFamily). The framework database is not reseeded by this branch, so the
// settings' rows for the new attributes are the `input` rows' shape renamed, which is what the reseed writes. Planted filter panel in the
// shape of Eye Care's drawer (a fixed panel: a heading, disclosure buttons, the "Search brands" input at 14px, the brand tick boxes, a price
// range); no site, no draft.
// Tests marked MUST FAIL fail without the surface, the group and the locator they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-filter-search.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, buildLook, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const LOC = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-locators.json' ), 'utf8' ) );
const PART_LOOK = fs.readFileSync( path.join( HERE, '..', 'part-look.mjs' ), 'utf8' );

const PANEL = ( inside ) => `<aside style="position:fixed;top:0;right:0;width:360px;height:100vh;background:#fff;padding:20px"><div style="font-size:18px">Filters</div><button aria-expanded="true">Brand</button><div>${ inside }</div><button aria-expanded="false">Price</button></aside>`;
const SEARCH = '<input value="" placeholder="Search brands" aria-label="Search brands" style="width:100%;border:1px solid rgb(230, 225, 218);background:#fff;padding:10px 12px;font-size:14px;font-weight:500;font-family:Georgia,serif;margin-bottom:8px">';
const TICK = '<label><input type="checkbox" style="width:16px;height:16px"> Oliver Peoples</label>';
const RANGE = '<input type="range" min="60" max="340" aria-label="Maximum price" style="width:100%">';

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

const read = async ( html, shopParts = undefined ) => {
	await page.setContent( `<!doctype html><body><header><input placeholder="Search the site" style="font-size:19px"></header><main>${ html }</main></body>` );
	return page.evaluate( findPartsInPage, { spec: { ...LOC.groups.filtersearch, ...( shopParts ? { shopParts } : {} ) }, names: [ 'input' ], props: READ_PROPS, pages: {} } );
};
const wide = ( list ) => ( { 1440: list || [] } );

// The rows the reseed will hold for the R118 settings: the input part's text rows, named as block.json names them.
const withInputTextRows = ( rows ) => {
	const base = rows.find( ( r ) => 'input' === r.css_element && 'color' === r.css_property );
	return [
		...rows,
		...[ [ 'inputFontSize', 'font-size', 'object' ], [ 'inputFontWeight', 'font-weight', 'string' ], [ 'inputFontFamily', 'font-family', 'string' ] ].map( ( [ attr_name, css_property, attr_type ] ) => ( { ...base, attr_name, css_property, attr_type, is_responsive: 'object' === attr_type ? 1 : 0 } ) ),
	];
};

test( 'MUST FAIL: the shop-filter-search surface names sgs/filter-search on the shop template, its group has an input locator and part-look runs it by default', () => {
	const s = LOC.surfaces[ 'shop-filter-search' ];
	assert.deepEqual( [ s?.block, s?.group, s?.template, s?.entryOf, s?.pageRole ], [ 'sgs/filter-search', 'filtersearch', 'archive-product', 'shop', 'shop' ] );
	assert.ok( LOC.groups.filtersearch?.parts?.input, 'the input part has a locator' );
	assert.match( PART_LOOK, /const SURFACES = \[[^\]]*'shop-filter-search'/ );
	// Every css_element the block's look rows name, bar the block's own wrapper and the parts of the list rows it draws once a visitor types, has a locator.
	const elements = [ ...new Set( blockRows( 'sgs/filter-search' ).rows.filter( ( r ) => r.css_property ).map( ( r ) => r.css_element ).filter( Boolean ) ) ];
	assert.deepEqual( elements.filter( ( e ) => ! Object.keys( LOC.groups.filtersearch?.parts || {} ).includes( e ) ).sort(), [ 'term-name', 'termCheck', 'termCheckMark', 'termCount', 'wrapper' ] );
} );

test( 'MUST FAIL: the brand search input in the filter panel is found, and its 14px size, weight and family are written to inputFont*; the tick box and the price range are not it', async () => {
	const got = await read( PANEL( SEARCH + TICK + RANGE ) );
	assert.equal( got.input?.length, 1 );
	assert.equal( got.input[ 0 ].tag ?? 'input', 'input' );
	const { rows } = blockRows( 'sgs/filter-search' );
	const all = withInputTextRows( rows );
	const look = buildLook( { block: 'sgs/filter-search', rows: all, names: new Set( all.map( ( r ) => r.attr_name ) ), locators: LOC.groups.filtersearch, reads: { input: wide( got.input ) } } );
	const value = ( attr ) => look.writes.find( ( w ) => w.attr === attr )?.value;
	assert.match( JSON.stringify( value( 'inputFontSize' ) ), /14/ );
	assert.match( JSON.stringify( value( 'inputFontWeight' ) ), /500/ );
	assert.match( JSON.stringify( value( 'inputFontFamily' ) ), /Georgia/ );
	assert.ok( undefined !== value( 'inputBorderColour' ), 'the block\'s own input border setting takes the draft\'s border too' );
} );

test( 'negative controls: the site search in the header is not the brand search, a panel with only a tick box and a range holds none, and a page with no panel holds none', async () => {
	const got = await read( PANEL( SEARCH ) );
	assert.equal( got.input.length, 1 );
	assert.equal( got.input[ 0 ].styles[ 'font-size' ], '14px', 'the header search (19px) is not read' );
	const none = await read( PANEL( TICK + RANGE ) );
	assert.equal( ( none.input || [] ).length, 0 );
	const noPanel = await read( `<div>${ SEARCH }</div>` );
	assert.equal( ( noPanel.input || [] ).length, 0 );
} );

test( 'a client whose shop parts record names the search reads that element, whatever the panel (a filter rail), and no other input', async () => {
	const rail = `<div data-sc-name="Root"><section>${ SEARCH.replace( '<input', '<input data-dc-tpl="7"' ) }<input data-dc-tpl="9" placeholder="Other" style="font-size:11px"></section></div>`;
	await page.setContent( `<!doctype html><body><main>${ rail }</main></body>` );
	const run = ( shopParts ) => page.evaluate( findPartsInPage, { spec: { ...LOC.groups.filtersearch, shopParts, rootName: 'Root' }, names: [ 'input' ], props: READ_PROPS, pages: {} } );
	const named = await run( { 'filter-search': [ { dc: 'Root', tpl: 7 } ] } );
	assert.equal( named.input?.length, 1 );
	assert.match( JSON.stringify( named.input[ 0 ] ), /14px|14/ );
	const other = await run( { 'filter-search': [ { dc: 'Root', tpl: 5 } ] } );
	assert.equal( ( other.input || [] ).length, 0, 'a record that names another element reads nothing here' );
	const unrecorded = await run( {} );
	assert.equal( ( unrecorded.input || [] ).length, 0, 'with no record and no panel there is nothing to read' );
} );

test( 'in a filter panel holding two text inputs, the one the shop parts record names is the search, and with no record the first is', async () => {
	const inputs = '<input data-dc-tpl="3" placeholder="Narrow" style="font-size:11px"><input data-dc-tpl="7" placeholder="Search brands" style="font-size:14px">';
	await page.setContent( `<!doctype html><body><main data-sc-name="Root">${ PANEL( inputs ) }</main></body>` );
	const run = ( shopParts ) => page.evaluate( findPartsInPage, { spec: { ...LOC.groups.filtersearch, shopParts, rootName: 'Root' }, names: [ 'input' ], props: READ_PROPS, pages: {} } );
	assert.equal( ( await run( { 'filter-search': [ { dc: 'Root', tpl: 7 } ] } ) ).input[ 0 ].styles[ 'font-size' ], '14px' );
	assert.equal( ( await run( {} ) ).input[ 0 ].styles[ 'font-size' ], '11px' );
} );
