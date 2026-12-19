// The buy box's configuration column is found as the parent of the picker box when the draft boxes its pick groups in one panel, so the
// panel's own look is read once (by the picker box) and not again for the column; a draft with no panel keeps the old two-levels-up finder.
// Run: node tools/run-tests.mjs tests/part-locators-config-col.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
let browser;
const found = {};
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	const g = LOC.groups.buybox;
	for ( const name of [ 'mamas-product' ] ) {
		const page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
		await page.setContent( fs.readFileSync( new URL( `./fixtures/part-locators-pick-tiles/${ name }.html`, import.meta.url ), 'utf8' ) );
		found[ name ] = await page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: Object.keys( g.parts ), props: READ_PROPS, pages: {} } );
	}
} );
after( async () => {
	await browser?.close();
} );

test( 'config-col lists the picker box\'s parent first and the pick groups\' grandparent as the fallback', () => {
	const any = LOC.groups.buybox.parts[ 'config-col' ].any;
	assert.ok( Array.isArray( any ) && 2 === any.length );
	assert.equal( any[ 0 ].from, 'pickerBox' );
	assert.equal( any[ 0 ].rel, 'parent' );
	assert.equal( any[ 1 ].from, 'pickGroups' );
} );

test( 'on a draft with a pick panel the column is a different element from the panel', () => {
	const col = found[ 'mamas-product' ][ 'config-col' ] || [];
	const box = found[ 'mamas-product' ][ 'picker-box' ] || [];
	assert.ok( col.length >= 1, 'the column is found' );
	assert.ok( box.length >= 1, 'the panel is found' );
	assert.notEqual( col[ 0 ].key, box[ 0 ].key );
	assert.ok( box[ 0 ].key.startsWith( col[ 0 ].key + '>' ), 'the panel sits inside the column' );
	assert.equal( box[ 0 ].key.slice( col[ 0 ].key.length + 1 ).split( '>' ).length, 1, 'and is its direct child' );
} );
