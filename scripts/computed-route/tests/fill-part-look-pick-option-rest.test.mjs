// A pick option's resting look is read from an option the shopper has not picked, and its chosen look from a picked one, so a chosen
// option's shadow is never written on every option.
// Run: node tools/run-tests.mjs tests/fill-part-look-pick-option-rest.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { checkedFromOf, findPartsInPage, readsCurrent, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox;
// The page's own shape stands in for the shop page's anchors: the picker box, the pick-several group in it and its buttons.
const ANCHORS = { pickerBox: { from: 'page', match: { tag: [ 'section' ] } }, pickMulti: { from: 'page', match: { tag: [ 'fieldset' ] } }, packTiles: { from: 'page', match: { tag: [ 'aside' ] } }, pickButtons: { from: 'page', match: { tag: [ 'button' ] } } };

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

const PILL = ( name, on ) => `<button aria-pressed="${ on }" style="box-shadow:${ on ? '3px 3px 0 rgb(0, 0, 0)' : 'none' }">${ name }</button>`;
const read = async ( html, part ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: ANCHORS, parts: G.parts }, names: [ part ], props: READ_PROPS, pages: {} } );
	return found[ part ] ?? [];
};
const BOX = `<section><fieldset>${ PILL( 'Oat', true ) }${ PILL( 'Fig', false ) }${ PILL( 'Date', false ) }</fieldset></section>`;

test( 'MUST FAIL: the resting read is of the options not picked, so it holds no shadow', async () => {
	const found = await read( BOX, 'pick-option' );
	assert.equal( found.length, 2 );
	assert.deepEqual( [ ...new Set( found.map( ( i ) => i.styles[ 'box-shadow' ] ) ) ], [ 'none' ] );
	assert.equal( readsCurrent( G, 'pick-option' ), false );
} );

test( 'the chosen look is still read from the picked option', async () => {
	const found = await read( BOX, checkedFromOf( G, 'pick-option' ) ?? 'pick-option' );
	assert.equal( found.length, 1 );
	assert.match( found[ 0 ].styles[ 'box-shadow' ], /3px 3px/ );
} );

test( 'negative control: options that all rest alike are read with their own shadow', async () => {
	const found = await read( '<section><fieldset><button aria-pressed="false" style="box-shadow:2px 2px 0 rgb(0, 0, 0)">Oat</button></fieldset></section>', 'pick-option' );
	assert.match( found[ 0 ]?.styles[ 'box-shadow' ] ?? '', /2px 2px/ );
} );
