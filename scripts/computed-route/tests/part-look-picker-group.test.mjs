// The space above a picker (sgs/buybox pickerGroupGap, stored on the label row) is the margin of the box a draft draws round that
// picker, where it draws one: the label row itself has none there. A column holding several pickers is not that box. Planted pages,
// read by the real locators; no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-picker-group.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox;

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

const found = async ( html ) => {
	await page.setContent( `<!doctype html><body style="margin:0"><main><section><h1>Frame</h1>${ html }</section></main></body>` );
	const got = await page.evaluate( findPartsInPage, { spec: GROUP, names: [ 'picker-group', 'picker-label-row' ], props: READ_PROPS, pages: {} } );
	return { group: ( got[ 'picker-group' ] || [] ).map( ( i ) => i.styles[ 'margin-top' ] ), row: ( got[ 'picker-label-row' ] || [] ).length };
};
const buttons = ( words ) => words.map( ( w ) => `<button style="height:50px;padding:0 16px">${ w }</button>` ).join( '' );
const row = ( label, style = '' ) => `<div style="display:flex;justify-content:space-between;margin-bottom:10px;${ style }"><span>${ label }</span><span>Guide</span></div>`;
const options = ( words ) => `<div style="display:flex;gap:8px">${ buttons( words ) }</div>`;
const add = '<div style="margin-top:28px"><button style="height:52px">Add to bag</button></div>';

test( 'MUST FAIL before the box guard: each picker\'s box is found with its own top margin', async () => {
	const got = await found( `<div style="margin-top:26px">${ row( 'Colour' ) }${ options( [ 'Gold', 'Black' ] ) }</div><div style="margin-top:24px">${ row( 'Size' ) }${ options( [ 'Small', 'Large' ] ) }</div>${ add }` );
	assert.deepEqual( got, { group: [ '26px', '24px' ], row: 2 } );
} );

test( 'a flat column holding every picker and the add button is no picker box', async () => {
	const got = await found( `<div style="margin-top:28px">${ row( 'Colour', 'margin-top:26px' ) }${ options( [ 'Gold', 'Black' ] ) }${ row( 'Size', 'margin-top:24px' ) }${ options( [ 'Small', 'Large' ] ) }<button>Add to bag</button></div>` );
	assert.deepEqual( got.group, [] );
} );
