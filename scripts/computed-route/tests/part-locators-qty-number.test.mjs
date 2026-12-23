// The number between a basket stepper's two buttons is the part the live page draws as a number field (`item-qty-input`,
// data/part-locators.json): the draft's lone number inside the located stepper, or the field where the draft draws one.
// A real browser reads planted baskets; no site, no draft server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await browser.newPage();
} );
after( async () => {
	await browser?.close();
} );

const basket = ( middle ) => {
	const line = ( name ) => `<div class="line"><div><p>${ name }</p><p>Classic oat</p></div><div style="display:flex"><button>−</button>${ middle }<button>+</button></div><span>£5.00</span><button>Remove</button></div>`;
	return `<!doctype html><body><main><section>${ line( 'Trial trio' ) }${ line( 'Cookie box' ) }</section></main></body>`;
};
const read = async ( middle ) => {
	await page.setContent( basket( middle ) );
	const names = [ 'line-item-stepper', 'item-qty-input' ];
	const spec = { anchors: G.anchors, parts: Object.fromEntries( names.filter( ( n ) => G.parts[ n ] ).map( ( n ) => [ n, G.parts[ n ] ] ) ) };
	const found = await page.evaluate( findPartsInPage, { spec, names: Object.keys( spec.parts ), props: READ_PROPS, pages: {} } );
	return ( found[ 'item-qty-input' ] || [] ).map( ( i ) => `${ i.tag }:${ i.text }` );
};

test( 'MUST FAIL: each line\'s number between the two buttons is found', async () => {
	assert.deepEqual( await read( '<span style="font-weight:700">2</span>' ), [ 'span:2', 'span:2' ] );
} );

test( 'a number field the draft draws is the part itself', async () => {
	assert.deepEqual( ( await read( '<input type="number" value="3">' ) ).map( ( s ) => s.split( ':' )[ 0 ] ), [ 'input', 'input' ] );
} );

test( 'negative control: a word between two buttons is no quantity', async () => {
	assert.deepEqual( await read( '<span>Add</span>' ), [] );
} );
