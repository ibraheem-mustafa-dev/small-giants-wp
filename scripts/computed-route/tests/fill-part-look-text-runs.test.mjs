// A locator that picks a text element by its position counts lines of words: a text element drawn in line with the words round it is part
// of that line, and one that draws as a box of its own is the next line, also inside the same element. The reported fixture is the checkout draft's own summary lines as its runtime draws them.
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

const sizesOf = async ( html, names ) => {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names, props: READ_PROPS, pages: {} } );
	return names.map( ( name ) => [ ...new Set( ( found[ name ] ?? [] ).map( ( r ) => r.styles[ 'font-size' ] ) ) ] );
};
const read = async ( html ) => {
	const [ name, variant ] = await sizesOf( html, [ 'line-item-name', 'line-item-variant' ] );
	return { name, variant };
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

const ACCOUNT = [ 'create-account-row', 'account-note' ];
const label = ( words ) => `<form><div data-dc-tpl="1"><label data-dc-tpl="2" style="display:flex;gap:12px"><input type="checkbox" data-dc-tpl="3"><span data-dc-tpl="4" style="font-size:15px">${ words }</span></label></div></form>`;

test( 'MUST FAIL: a note set as a box of its own inside the label words is the line after them', async () => {
	assert.deepEqual( ( await sizesOf( label( 'Create an account<span data-dc-tpl="5" style="display:block;font-size:13.5px">Optional. Keep your addresses for next time.</span>' ), ACCOUNT ) )[ 1 ], [ '13.5px' ] );
} );

test( 'opposite: words emphasised in line with the label words are no second line', async () => {
	assert.deepEqual( ( await sizesOf( label( 'Create an account <em data-dc-tpl="5" style="font-size:13.5px">optional</em>' ), ACCOUNT ) )[ 1 ], [] );
} );

test( 'MUST FAIL: invented words and a quantity side by side in a row are one line, the option line the next', async () => {
	const line = ( name ) => `<div data-dc-tpl="9"><div data-dc-tpl="10" style="display:flex;gap:6px;font-size:18px">Set of <span data-dc-tpl="11" style="font-size:21px">three</span><b data-dc-tpl="12" style="font-size:11px">${ name }</b></div><p data-dc-tpl="13" style="font-size:12px;margin:0">Ash, large</p><b data-dc-tpl="14">£12.00</b></div>`;
	assert.deepEqual( await read( `<div>${ line( 'Harbour' ) }${ line( 'Orchard' ) }${ line( 'Quarry' ) }</div>` ), { name: [ '18px' ], variant: [ '12px' ] } );
} );
