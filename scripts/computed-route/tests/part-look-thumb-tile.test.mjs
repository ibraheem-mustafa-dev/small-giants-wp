// The basket line's thumbnail is the tile the draft draws round the picture, and the width of a grid column the draft fixes in px beside
// a fluid one (EC-028: the Eye Care bag line is `grid-template-columns: 96px 1fr` with a square tile, padded 4px, holding a
// `width:100%; height:100%` picture div; the clone drew the thumb 64px). Two reads were missing: the locator's `climb` (the picture's
// tile, not the picture inside it: lib/fill-part-look-page.mjs::findPartsInPage, rel { climb }) and the px column's width as the tile's
// track (`track:width`, which only a fraction grid with unequal fractions gave). Planted pages in a browser, then buildLook.
// Run: SGS_NO_SITE=1 node --test tests/part-look-thumb-tile.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, holdsColumn } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const THUMB = LOCATORS.groups.drawer.parts.itemThumb;

const LIVE_MAP = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const IMG = 'background-size:cover;background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)';
const PIC = `width:100%;height:100%;${ IMG }`;
const line = ( cols, tile ) => `<div class="line" style="display:grid;width:600px;grid-template-columns:${ cols };gap:16px">${ tile }<div style="height:96px">words</div></div>`;
const TILE = `<div class="tile" style="aspect-ratio:1;overflow:hidden;padding:4px"><div class="pic" style="${ PIC }"></div></div>`;

async function read( html ) {
	await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
	return page.evaluate( findPartsInPage, { spec: { anchors: { lines: { match: { tag: [ 'div' ], repeats: false, hasAll: [] } } }, parts: { thumb: { from: 'page', match: THUMB.match, perRoot: false, pick: 'first', rel: THUMB.rel } } }, names: [ 'thumb' ], props: READ_PROPS, pages: {} } );
}
const keyOf = ( found ) => found.thumb?.[ 0 ]?.key;

test( 'the shipped itemThumb locator climbs to the picture\'s square tile', () => {
	assert.ok( THUMB, 'the drawer group\'s itemThumb locator exists' );
	assert.deepEqual( THUMB.rel, { climb: { square: true } } );
} );

test( 'MUST FAIL: the thumbnail is the tile round the picture, and the px column it fills is its track', async () => {
	const found = await read( line( '96px 1fr', TILE ) );
	const hit = found.thumb[ 0 ];
	assert.equal( hit.styles[ 'track:width' ], '96px', 'the tile fills the 96px column' );
	assert.equal( Math.round( hit.box.w ), 96, 'the 96px tile, not the 88px picture inside its padding' );
	assert.equal( hit.styles[ 'decl:width' ], '', 'the tile declares no width of its own' );
} );

test( 'MUST FAIL: the column at the end of the row fixes the width the same way', async () => {
	const found = await read( `<div style="display:grid;width:600px;grid-template-columns:1fr 96px;gap:16px"><div style="height:96px">words</div>${ TILE }</div>` );
	assert.equal( found.thumb[ 0 ].styles[ 'track:width' ], '96px' );
} );

test( 'negative control: a picture drawn straight in the grid is the thumbnail itself, never a larger box that happens to be square', async () => {
	const found = await read( `<div style="display:grid;width:600px;height:600px;grid-template-columns:96px 1fr;gap:16px"><div class="pic" style="${ IMG };aspect-ratio:1;align-self:start"></div><div>words</div></div>` );
	assert.equal( Math.round( found.thumb[ 0 ].box.w ), 96 );
	assert.equal( found.thumb[ 0 ].styles[ 'track:width' ], '96px' );
} );

test( 'negative control: a tile that holds more than the picture is not the picture\'s own box', async () => {
	const found = await read( line( '96px 1fr', `<div style="aspect-ratio:1;padding:4px"><div class="pic" style="${ PIC };width:80px;height:80px"></div><span style="display:block">sale</span></div>` ) );
	assert.equal( Math.round( found.thumb[ 0 ].box.w ), 80, 'the picture, since its parent holds a second shown child' );
} );

test( 'negative control: a tile that is not square is left alone', async () => {
	const found = await read( line( '96px 1fr', `<div style="width:96px;height:48px;padding:4px"><div class="pic" style="${ PIC };width:40px;height:40px"></div></div>` ) );
	assert.equal( Math.round( found.thumb[ 0 ].box.w ), 40 );
} );

test( 'MUST FAIL: the fluid column beside a fixed one, equal fractions and three columns still state no width', async () => {
	const fluid = await read( `<div style="display:grid;width:600px;grid-template-columns:96px 1fr;gap:16px"><div>a</div><div class="pic" style="${ IMG };aspect-ratio:1;align-self:start"></div></div>` );
	assert.equal( fluid.thumb[ 0 ].styles[ 'track:width' ], '', 'the fluid column states no width' );
	const equal = await read( `<div style="display:grid;width:600px;grid-template-columns:1fr 1fr">${ TILE }<div>b</div></div>` );
	assert.equal( equal.thumb[ 0 ].styles[ 'track:width' ], '' );
	const three = await read( `<div style="display:grid;width:600px;grid-template-columns:96px 1fr 1fr">${ TILE }<div>b</div><div>c</div></div>` );
	assert.equal( three.thumb[ 0 ].styles[ 'track:width' ], '' );
	const fixed = await read( `<div style="display:grid;width:600px;grid-template-columns:96px 120px">${ TILE }<div>b</div></div>` );
	assert.equal( fixed.thumb[ 0 ].styles[ 'track:width' ], '', 'two fixed columns state widths on the part\'s own declaration, not a track beside a fluid one' );
} );

// buildLook: the setting takes the column's width where the part is the grid's column, at every width.
const row = { attr_name: 'itemThumbSize', attr_type: 'object', css_property: 'width', css_element: 'thumb', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' };
const instance = ( key ) => ( { key, tag: 'div', text: '', styles: { ...Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) ), width: '96px', 'track:width': '96px' } } );
const build = ( liveSelectors ) => buildLook( { block: 'sgs/cart', rows: [ row ], names: [ row.attr_name ], locators: { anchors: {}, parts: { thumb: { from: 'page', match: {} }, item: { from: 'page', match: {} } } }, reads: { item: { 1440: [ instance( 'body:0>g:0' ) ], 768: [ instance( 'body:0>g:0' ) ], 375: [ instance( 'body:0>g:0' ) ] }, thumb: { 1440: [ instance( 'body:0>g:0>t:0' ) ], 768: [ instance( 'body:0>g:0>t:0' ) ], 375: [ instance( 'body:0>g:0>t:0' ) ] } }, liveSelectors } );

test( 'MUST FAIL: the tile\'s column width is written as the thumbnail size where the live thumbnail is the line grid\'s column', () => {
	const live = { item: '.sgs-cart__item', thumb: '.sgs-cart__item > .sgs-cart__item-thumb' };
	assert.equal( holdsColumn( 'thumb', { item: { 1440: [ instance( 'body:0>g:0' ) ] }, thumb: { 1440: [ instance( 'body:0>g:0>t:0' ) ] } }, live ), true );
	const out = build( live );
	assert.deepEqual( out.writes.find( ( w ) => 'itemThumbSize' === w.attr )?.value, { desktop: '96px' } );
} );

test( 'negative control: a live thumbnail that is not the grid\'s column is not written the column\'s width', () => {
	const out = build( { item: '.sgs-cart__item', thumb: '.sgs-cart__item .sgs-cart__item-thumb' } );
	assert.equal( out.writes.find( ( w ) => 'itemThumbSize' === w.attr ), undefined );
} );

test( 'negative control: a picture that is the only thing on a square page stays the picture, the climb never reaches the body', async () => {
	await page.setContent( `<!doctype html><body style="margin:0;width:600px;height:600px"><div class="pic" style="width:600px;height:600px;${ IMG }"></div></body>` );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { thumb: { from: 'page', match: THUMB.match, pick: 'first', rel: THUMB.rel } } }, names: [ 'thumb' ], props: READ_PROPS, pages: {} } );
	assert.equal( found.thumb[ 0 ].tag, 'div' );
	assert.equal( Math.round( found.thumb[ 0 ].box.w ), 600 );
} );

test( 'MUST FAIL: the cart\'s live thumbnail is named as the item grid\'s own column, so its column width is written (EC-028: the page wrote nothing and the thumb stayed 64px)', () => {
	const live = { item: '.sgs-cart__item', thumb: LIVE_MAP.blocks[ 'sgs/cart' ].itemThumb };
	const out = build( live );
	assert.deepEqual( out.writes.find( ( w ) => 'itemThumbSize' === w.attr )?.value, { desktop: '96px' } );
	assert.equal( out.settings.itemThumbSize?.code, undefined );
} );
