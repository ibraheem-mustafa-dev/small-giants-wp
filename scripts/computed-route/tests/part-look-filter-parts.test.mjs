// The finders of the filter group's count and arrow, the price slider's bar and labels, the card's brand picture and the
// checkout's create account words (data/part-locators.json). Planted pages; no site, no draft.
// Run: SGS_NO_SITE=1 node --test tests/part-look-filter-parts.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const DATA = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data' );
const LOC = JSON.parse( fs.readFileSync( path.join( DATA, 'part-locators.json' ), 'utf8' ) );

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

const read = async ( html, group, names ) => {
	await page.setContent( `<!doctype html><body><main>${ html }</main></body>` );
	return page.evaluate( findPartsInPage, { spec: LOC.groups[ group ], names, props: READ_PROPS, pages: {} } );
};
const styles = ( got, name, prop ) => ( got[ name ] || [] ).map( ( i ) => i.styles[ prop ] );

const ARROW = '<svg width="13" height="13" viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"></path></svg>';
const RANGE = ( style = '' ) => `<input type="range" min="1" max="9" style="width:100%;${ style }"><div style="display:flex;justify-content:space-between;color:rgb(119, 113, 106)"><span>£59</span><span>£339</span></div>`;
const PANEL = ( side ) => `<div style="position:fixed;top:0;left:0;width:300px"><h2>Filters</h2>${ [ 'Gender', 'Size', 'Colour' ].map( ( w ) => `<div><button aria-expanded="true" style="display:flex;gap:12px"><span>${ w }</span>${ side }</button><div>x</div></div>` ).join( '' ) }</div>`;

test( 'MUST FAIL: the group\'s count is the number in its button, and the arrow\'s space is the gap of what holds both', async () => {
	const wrapped = await read( PANEL( `<span style="display:flex;gap:10px"><span style="font-size:12px">4</span>${ ARROW }</span>` ), 'shopfilter', [ 'group-count', 'group-summary' ] );
	assert.deepEqual( styles( wrapped, 'group-count', 'font-size' ), [ '12px', '12px', '12px' ] );
	assert.deepEqual( styles( wrapped, 'group-summary', 'column-gap' ).concat( styles( wrapped, 'group-summary', 'gap' ) ).filter( Boolean )[ 0 ], '10px' );
	// No count and nothing round the arrow: the button's own gap, and no count part.
	const bare = await read( PANEL( ARROW ), 'shopfilter', [ 'group-count', 'group-summary' ] );
	assert.equal( ( bare[ 'group-count' ] || [] ).length, 0 );
	assert.equal( bare[ 'group-summary' ].length, 3 );
} );

test( 'MUST FAIL: a price slider\'s labels are the row after the range; its bar is read only where the draft paints one', async () => {
	const native = await read( RANGE(), 'shopprice', [ 'price-track', 'price-label' ] );
	assert.deepEqual( styles( native, 'price-label', 'color' ), [ 'rgb(119, 113, 106)' ] );
	assert.equal( ( native[ 'price-track' ] || [] ).length, 0, 'a browser\'s own range states no bar thickness' );
	const painted = await read( RANGE( '-webkit-appearance:none;appearance:none;height:6px;background:#ddd' ), 'shopprice', [ 'price-track' ] );
	assert.deepEqual( styles( painted, 'price-track', 'height' ), [ '6px' ] );
} );

test( 'MUST FAIL: the card\'s brand picture is the small one laid over the photo, never the photo', async () => {
	const photo = '<a href="#" style="display:block;position:relative;width:240px;height:240px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:240px;height:240px">';
	const card = ( logo ) => `<div style="width:240px">${ photo }${ logo }</a><a href="#">Frame</a><span>£99</span><button>Add</button></div>`;
	const logo = '<span style="position:absolute;top:8px;left:8px"><img alt="Brand" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:60px;height:18px"></span>';
	const got = await read( card( logo ) + card( logo ), 'productcard', [ 'brandLogo' ] );
	assert.deepEqual( styles( got, 'brandLogo', 'height' ), [ '18px', '18px' ] );
	const none = await read( card( '' ) + card( '' ), 'productcard', [ 'brandLogo' ] );
	assert.equal( ( none.brandLogo || [] ).length, 0 );
} );

test( 'MUST FAIL: the create account words and their helper line are the two runs of the tick box\'s label', async () => {
	const box = ( note ) => `<form><div style="border:1px dashed #333;padding:10px"><label style="display:flex"><input type="checkbox"><span style="display:flex;flex-direction:column"><span style="font-size:16px;font-weight:700">Create an account (optional)</span>${ note }</span></label></div></form>`;
	const got = await read( box( '<span style="font-size:14px">See your orders.</span>' ), 'wc', [ 'create-account-label', 'account-note' ] );
	assert.deepEqual( [ styles( got, 'create-account-label', 'font-size' ), styles( got, 'account-note', 'font-size' ) ], [ [ '16px' ], [ '14px' ] ] );
	const bare = await read( box( '' ), 'wc', [ 'account-note' ] );
	assert.equal( ( bare[ 'account-note' ] || [] ).length, 0 );
} );
