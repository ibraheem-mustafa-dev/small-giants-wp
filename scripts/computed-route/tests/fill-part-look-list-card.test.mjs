// A list part is styled whole only where the draft draws an element of its own inside the card. Where the lines sit straight in the card,
// the element holding them IS the card, whose look the card container draws: the list reads that element's row gap and nothing else.
// Run: node tools/run-tests.mjs tests/fill-part-look-list-card.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.orderitems;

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

const LINE = ( name ) => `<div><span>${ name }</span><span>Vanilla</span><span>£12.00</span></div>`;
const TOTAL = '<div><span>Total</span><span>£24.00</span></div>';
const CARD = 'display:flex;flex-direction:column;gap:14px;padding:20px;background-color:rgb(255, 240, 240);box-shadow:0 8px 0 rgb(0, 0, 0)';
const list = async ( html ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'list' ], props: READ_PROPS, pages: {} } );
	return found.list;
};

test( 'MUST FAIL: lines sitting straight in the card give the list the row gap only, never the card\'s ground, padding or shadow', async () => {
	const [ read ] = await list( `<div style="${ CARD }">${ LINE( 'Oat bar' ) }${ LINE( 'Fig bar' ) }${ TOTAL }</div>` );
	assert.equal( read.styles[ 'row-gap' ], '14px' );
	assert.ok( read.styles[ 'rows:gap' ], 'the drawn row gap, which the row gap setting is written from, is read' );
	assert.equal( read.styles[ 'background-color' ], undefined );
	assert.equal( read.styles[ 'box-shadow' ], undefined );
	assert.equal( read.styles[ 'padding-top' ], undefined );
} );

test( 'negative control: an element of the list\'s own inside the card is read whole', async () => {
	const [ read ] = await list( `<div style="${ CARD }"><div style="display:flex;flex-direction:column;gap:6px;background-color:rgb(1, 2, 3)">${ LINE( 'Oat bar' ) }${ LINE( 'Fig bar' ) }</div>${ TOTAL }</div>` );
	assert.equal( read.styles[ 'row-gap' ], '6px' );
	assert.equal( read.styles[ 'background-color' ], 'rgb(1, 2, 3)' );
} );
