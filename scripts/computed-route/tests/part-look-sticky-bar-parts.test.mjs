// The price, the chosen-options line and the button of a draft's bar fixed to the foot of the screen are each read on their own element.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { findPartsInPage } from '../lib/fill-part-look.mjs';

const locators = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const group = ( node ) => ( node?.parts?.[ 'sticky-bar-price' ] ? node : Object.values( node || {} ).filter( ( v ) => v && 'object' === typeof v ).map( group ).find( Boolean ) );

const PAGE = `<div style="position:fixed;left:0;right:0;bottom:0;display:flex">
	<div><div style="font-size:20px">£14.00</div><div style="font-size:13px">Box of 6 / Chocolate</div></div>
	<button style="height:52px;padding:0 22px">Add to basket</button></div>`;

test( 'MUST FAIL: the bar price, options line and button are three parts of the bar', async () => {
	const spec = group( locators );
	assert.ok( spec, 'data/part-locators.json names the three parts' );
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 375, height: 800 } } );
		await page.setContent( PAGE );
		const names = [ 'sticky-bar', 'sticky-bar-price', 'sticky-bar-variant', 'sticky-bar-button' ];
		const got = await page.evaluate( findPartsInPage, { spec: { anchors: spec.anchors, parts: spec.parts }, names, props: [ 'font-size', 'height' ], pages: {} } );
		assert.equal( got[ 'sticky-bar-price' ]?.[ 0 ]?.styles[ 'font-size' ], '20px' );
		assert.equal( got[ 'sticky-bar-variant' ]?.[ 0 ]?.styles[ 'font-size' ], '13px' );
		assert.equal( got[ 'sticky-bar-button' ]?.[ 0 ]?.styles.height, '52px' );
	} finally {
		await browser.close();
	}
} );
