// The second line of a pick box is a part of its own with a live home, pack tiles apart, so its opacity is written beside the block's settings.
// The live selector must outweigh the picker's chosen rule (0,5,1), and does once scoped: Custom CSS repeats the block's scope class five times.
// Run: node tools/run-tests.mjs tests/part-locators-pick-sub-label.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const json = ( name ) => JSON.parse( fs.readFileSync( new URL( `../data/${ name }`, import.meta.url ), 'utf8' ) );
const G = json( 'part-locators.json' ).groups.buybox;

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

const box = ( name, sub ) => `<button style="display:block;border:1px solid #000"><span style="display:block">${ name }</span><span style="display:block;opacity:.7">${ sub }</span></button>`;
const tile = ( n, price ) => `<button style="display:block;border:1px solid #000"><span style="display:block">${ n }</span><span style="display:block">${ price }</span><span style="display:block">each</span></button>`;

test( 'MUST FAIL: each size box gives its second line, a pack tile gives none', async () => {
	await page.setContent( `<main><div style="display:flex">${ box( 'Small', 'narrow faces' ) }${ box( 'Large', 'wide faces' ) }</div><div style="display:flex">${ tile( 'One', '£4' ) }${ tile( 'Six', '£20' ) }</div></main>` );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'pick-box-sub-label' ], props: READ_PROPS, pages: {} } );
	assert.deepEqual( ( found[ 'pick-box-sub-label' ] || [] ).map( ( i ) => i.text ), [ 'narrow faces', 'wide faces' ] );
	for ( const i of found[ 'pick-box-sub-label' ] ) {
		assert.equal( i.styles.opacity, '0.7' );
		assert.equal( i.styles[ 'font-size' ], undefined, 'only the opacity is read' );
	}
} );

// The place names no wrapper: a buy box draws its pickers inside `.sgs-buybox__pick-box` in the pick-a-set layout only, so a place
// naming it matches nothing on the standard and guided layouts.
test( 'MUST FAIL: the sub-label has a live home for boxes that are not tiles', () => {
	const live = json( 'part-live-selectors.json' ).beyondSettings[ 'sgs/buybox' ][ 'pick-box-sub-label' ];
	assert.equal( live, '.sgs-option-picker:not(.sgs-option-picker--tile) .sgs-option-picker__sub-label' );
} );
