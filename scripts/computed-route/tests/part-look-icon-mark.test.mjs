// A drawing the draft carries beside a part's words (Eye Care's order page draws a chevron before "All orders") that the live block draws no
// mark for: a part whose locator lists `iconMark` reads it as `icon:mark` (side, box, markup with its paint taken from the computed styles),
// and lib/fill-part-css.mjs draws it as a masked box. Planted draft pages in a browser. Tests marked MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-icon-mark.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage, iconMarkOf } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const GROUPS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
const CHEVRON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg>';
const page = ( inner, style = 'display:flex;align-items:center;gap:8px;color:#6B655E;font-size:12.5px;border:0;background:none' ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><button style="${ style }">${ inner }</button></body>`;

let browser;
let tab;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	tab = await ( await browser.newContext( { viewport: { width: 800, height: 600 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

async function markOf( html, flag = true ) {
	await tab.setContent( html );
	const found = await tab.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { back: { from: 'page', match: { tag: [ 'button' ] }, ...( flag ? { iconMark: true } : {} ) } } }, names: [ 'back' ], props: READ_PROPS, pages: {} } );
	return found.back[ 0 ].styles[ 'icon:mark' ];
}

test( 'MUST FAIL: a chevron before the words is read with its side, box and markup, its paint taken from the computed styles', async () => {
	const mark = JSON.parse( await markOf( page( `${ CHEVRON }All orders` ) ) );
	assert.deepEqual( [ mark.side, mark.w, mark.h ], [ 'before', 13, 13 ] );
	assert.match( mark.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><\/path><\/svg>$/ );
	assert.deepEqual( iconMarkOf( { 1440: [ { styles: { 'icon:mark': JSON.stringify( mark ) } } ] } ), mark );
} );

test( 'MUST FAIL: a drawing after the words is read as after; the paint of a class-styled drawing is the computed one', async () => {
	assert.equal( JSON.parse( await markOf( page( `Next ${ CHEVRON }` ) ) ).side, 'after' );
	const styled = '<svg class="a" viewBox="0 0 24 24" width="16" height="16"><path d="M4 4l16 16"></path></svg>All';
	const mark = JSON.parse( await markOf( page( styled ).replace( '<body', '<style>.a path{fill:none;stroke:currentColor;stroke-width:3}</style><body' ) ) );
	assert.match( mark.svg, /stroke="#000" stroke-width="3"/ );
	assert.equal( mark.w, 16 );
} );

test( 'negative control: no flag, no words, two drawings, a text arrow, a colour of its own, no viewBox or an unmaskable element read nothing', async () => {
	assert.equal( await markOf( page( `${ CHEVRON }All orders` ), false ), '' );
	assert.equal( await markOf( page( CHEVRON ) ), '', 'a button of a drawing alone has no words beside it' );
	assert.equal( await markOf( page( `${ CHEVRON }All orders${ CHEVRON }` ) ), '' );
	assert.equal( await markOf( page( '\u2190 All orders' ) ), '' );
	assert.equal( await markOf( page( `${ CHEVRON.replace( 'currentColor', '#ff0000' ) }All orders` ) ), '', 'a drawing in a colour of its own is no mask' );
	assert.equal( await markOf( page( `${ CHEVRON.replace( 'viewBox="0 0 24 24"', '' ) }All orders` ) ), '' );
	assert.equal( await markOf( page( '<svg viewBox="0 0 24 24" width="13" height="13"><image href="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="24" height="24"></image></svg>All orders' ) ), '' );
	assert.equal( await markOf( page( `Back ${ CHEVRON } to orders` ) ), '', 'a drawing between words is neither before nor after them' );
} );

test( 'MUST FAIL: the shipped locators list iconMark on the order page back link and on no other part', () => {
	assert.equal( GROUPS.accountIn.parts.orderDetailBackLink.iconMark, true );
	const listed = Object.entries( GROUPS ).flatMap( ( [ g, v ] ) => Object.entries( v.parts || {} ).filter( ( [ , p ] ) => p.iconMark ).map( ( [ n ] ) => `${ g }.${ n }` ) );
	assert.deepEqual( listed, [ 'accountIn.orderDetailBackLink' ] );
} );

test( 'MUST FAIL: lines the draft draws as elements of their own read the space from one to the next as their line height', async () => {
	const at = async ( lines, flag = true ) => {
		await tab.setContent( `<!doctype html><body style="margin:0;font:15px sans-serif"><div style="display:flex;flex-direction:column;gap:4px;width:90px">${ lines.map( ( l ) => `<span style="line-height:1.5">${ l }</span>` ).join( '' ) }</div></body>` );
		const found = await tab.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { line: { from: 'page', match: { tag: [ 'span' ] }, ...( flag ? { linePitch: true } : {} ) } } }, names: [ 'line' ], props: READ_PROPS, pages: {} } );
		return found.line.map( ( i ) => [ i.styles[ 'line-height' ], i.styles[ 'decl:line-height' ] ] );
	};
	assert.deepEqual( await at( [ 'One', 'Two', 'Six' ] ), [ [ '26.5px', '' ], [ '26.5px', '' ], [ '26.5px', '' ] ], 'the last line too' );
	assert.deepEqual( await at( [ 'One', 'Two' ], false ), [ [ '22.5px', '1.5' ], [ '22.5px', '1.5' ] ], 'a part that does not ask' );
	assert.deepEqual( await at( [ 'One' ] ), [ [ '22.5px', '1.5' ] ], 'a line alone' );
	assert.deepEqual( ( await at( [ 'One long line that runs on to more', 'Two' ] ) )[ 0 ], [ '22.5px', '1.5' ], 'a line that runs on keeps its own' );
} );
