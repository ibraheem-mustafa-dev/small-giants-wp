// A part's left padding is where the draft's words start only where the live block draws its own mark inside that padding
// (`markInPadding` in data/part-locators.json: WooCommerce's radio dot in a delivery option). Eye Care's order page draws each progress step as
// a row of a 3px bar and the step's name, and the live block draws that bar as an element of its own, so reading the name's offset
// (3px bar + 12px gap = 15px) as the step's left padding pushed every phone step 15px right. Planted draft page in a browser. Tests marked
// MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-mark-in-padding.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const WC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const STEPS = '<!doctype html><body style="margin:0;font:16px sans-serif"><ol style="list-style:none;margin:0;padding:0;display:grid;gap:6px"><li style="display:flex;flex-direction:row;align-items:center;gap:12px"><span style="flex-shrink:0;width:3px;height:20px;background:#9C8B78"></span><span>Order placed</span></li><li style="display:flex;flex-direction:row;align-items:center;gap:12px"><span style="flex-shrink:0;width:3px;height:20px;background:#ddd"></span><span>Posted</span></li></ol></body>';
const row = { attr_name: 'orderStepPadding', attr_type: 'object', css_property: 'padding', css_element: 'step', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null };

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 375, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const read = ( extra = {} ) => page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { step: { from: 'page', match: { tag: [ 'li' ] }, ...extra } } }, names: [ 'step' ], props: READ_PROPS, pages: {} } );

test( 'MUST FAIL: a step drawn as a bar beside its name reads no padding offset, so the live step keeps no left padding', async () => {
	await page.setContent( STEPS );
	const found = await read();
	assert.equal( found.step[ 0 ].styles[ 'mark:text-left' ], '' );
	const reads = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, found.step ] ) );
	const out = buildLook( { block: 'sgs/account', rows: [ row ], names: [ 'orderStepPadding' ], locators: { anchors: {}, parts: { step: { from: 'page', match: {} } } }, reads: { step: reads } } );
	const written = out.writes.find( ( w ) => 'orderStepPadding' === w.attr );
	assert.ok( ! written || 0 === written.value.desktop.left || '0px' === written.value.desktop.left, `no 15px left padding: ${ JSON.stringify( written?.value ) }` );
} );

test( 'a part that lists markInPadding reads where the words start after an in-flow mark', async () => {
	await page.setContent( STEPS );
	assert.equal( ( await read( { markInPadding: true } ) ).step[ 0 ].styles[ 'mark:text-left' ], '15px' );
} );

test( 'MUST FAIL: the shipped locators list it on the delivery option tiles and on no order-page part', () => {
	assert.equal( WC.parts.option.markInPadding, true );
	assert.equal( WC.parts[ 'option-chosen' ].markInPadding, true );
	const all = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
	const listed = Object.entries( all ).flatMap( ( [ g, v ] ) => Object.entries( v.parts || {} ).filter( ( [ , p ] ) => p.markInPadding ).map( ( [ n ] ) => `${ g }.${ n }` ) );
	assert.deepEqual( listed.sort(), [ 'wc.option', 'wc.option-chosen' ] );
} );
