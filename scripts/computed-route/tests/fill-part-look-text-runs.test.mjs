// A locator that picks a text element by its position counts a run of words once: a text element inside another that draws words is part
// of that one, never the next line. The reported fixture is the checkout draft's own summary lines as its runtime draws them.
// Run: node tools/run-tests.mjs tests/fill-part-look-text-runs.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const LINES = JSON.parse( fs.readFileSync( new URL( './fixtures/summary-line-runs/lines.json', import.meta.url ), 'utf8' ) );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 375, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const read = async ( html ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'line-item-name', 'line-item-variant' ], props: READ_PROPS, pages: {} } );
	const sizes = ( name ) => [ ...new Set( ( found[ name ] ?? [] ).map( ( r ) => r.styles[ 'font-size' ] ) ) ];
	return { name: sizes( 'line-item-name' ), variant: sizes( 'line-item-variant' ) };
};

test( 'MUST FAIL: a quantity written as words inside the name line is not the option line', async () => {
	assert.deepEqual( await read( `<div>${ LINES.phone }</div>` ), { name: [ '15px' ], variant: [ '13px' ] } );
} );

test( 'opposite: lines whose quantity is a square badge hold no nested run, and are picked as before', async () => {
	assert.deepEqual( await read( `<div>${ LINES.desktop }</div>` ), { name: [ '15px' ], variant: [ '13px' ] } );
} );

// Invented: a list nobody has drawn, three lines, the name holding an emphasised word and a mark two deep, the option line third.
const LINE = ( name ) => `<div data-dc-tpl="9" style="display:flex;flex-direction:column"><p style="font-size:18px;margin:0">${ name } <em style="font-size:21px">large <sup style="font-size:9px">new</sup></em> mug</p><p style="font-size:12px;margin:0">Blue glaze</p><b style="font-size:16px">€9.00</b></div>`;

test( 'MUST FAIL: invented runs two deep still give the line after them', async () => {
	assert.deepEqual( await read( `<div>${ LINE( 'Harbour' ) }${ LINE( 'Orchard' ) }${ LINE( 'Quarry' ) }</div>` ), { name: [ '18px' ], variant: [ '12px' ] } );
} );
