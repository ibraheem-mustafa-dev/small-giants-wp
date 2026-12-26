// The one-switch filter's track width is read from the draft: data/part-locators.json surface shop-filter-switch, group
// filterswitch, part `track` (the css_element of sgs/filter-switch trackWidth). The framework database is not reseeded by this
// branch, so the row for the attribute is planted in the shape the reseed writes. Planted rail in the shape of a draft's switch row
// (words, then a span of role switch); no site, no draft.
// Tests marked MUST FAIL fail without the surface, the group and the locator they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-filter-switch.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, buildLook, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const LOC = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-locators.json' ), 'utf8' ) );
const PART_LOOK = fs.readFileSync( path.join( HERE, '..', 'part-look.mjs' ), 'utf8' );
const ROWS = [ { block_slug: 'sgs/filter-switch', attr_name: 'trackWidth', attr_type: 'string', css_property: 'width', css_element: 'track', role: 'layout', is_responsive: 0, canonical_slot: null, inspector_control: null, unit_attr: null } ];
const AT = [ { dc: 'Root', tpl: '315' } ];

const SWITCH = ( stamp ) => `<label style="display:flex;justify-content:space-between">Polarised only <span role="switch" aria-checked="false"${ stamp } style="width:42px;height:24px;display:inline-block;background:rgb(200, 200, 200);border-radius:999px"></span></label>`;
const STAMP = ' data-dc-tpl="315" data-dc="Root"';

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

const read = async ( html, shopParts = { 'filter-switch': AT } ) => {
	await page.setContent( `<!doctype html><body><main data-sc-name="Root"><aside>${ html }</aside></main></body>` );
	return page.evaluate( findPartsInPage, { spec: { ...LOC.groups.filterswitch, shopParts, rootName: 'Root' }, names: [ 'track' ], props: READ_PROPS, pages: {} } );
};
const wide = ( list ) => ( { 1440: list || [] } );

test( 'MUST FAIL: the shop-filter-switch surface names sgs/filter-switch on the shop template and part-look runs it by default', () => {
	const s = LOC.surfaces[ 'shop-filter-switch' ];
	assert.deepEqual( [ s?.block, s?.group, s?.template, s?.entryOf, s?.pageRole ], [ 'sgs/filter-switch', 'filterswitch', 'archive-product', 'shop', 'shop' ] );
	assert.match( PART_LOOK, /const SURFACES = \[[^\]]*'shop-filter-switch'/ );
} );

test( 'MUST FAIL: the recorded draft switch is the track and its 42px is written to trackWidth', async () => {
	const found = await read( SWITCH( STAMP ) );
	assert.equal( found.track?.length, 1 );
	const look = buildLook( { block: 'sgs/filter-switch', rows: ROWS, names: new Set( [ 'trackWidth' ] ), locators: LOC.groups.filterswitch, reads: { track: wide( found.track ) } } );
	assert.equal( look.writes.find( ( w ) => 'trackWidth' === w.attr )?.value, '42px', JSON.stringify( look ).slice( 0, 600 ) );
} );

test( 'a switch no record names and a tick box are not the track', async () => {
	assert.ok( ! ( await read( SWITCH( '' ) ) ).track?.length, 'unrecorded switch' );
	assert.ok( ! ( await read( `<label><input type="checkbox"${ STAMP } style="width:16px"> Oliver Peoples</label>` ) ).track?.length, 'tick box' );
} );
