// A part's locator can list the properties on which the live block paints something other than the CSS initial (`keepInitial`), so the
// draft's initial value is written there (EC-029: sgs/cart's text Remove link has a 24px minimum height the draft's Remove button, as
// tall as its words, does not, and its Add link carries a text underline the draft rules with a bottom border instead; the CSS initials
// min-height 0 and text-decoration none were never written, so the block's own paint stayed). The border style and its colour are the
// first drawn side's. Planted draft page in a browser, then planted reads through buildLook.
// Run: SGS_NO_SITE=1 node --test tests/part-look-keep-initial.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, primitive } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const { drawer: GROUP, wc: GROUP_WC } = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const styles = ( extra = {} ) => ( { ...BASE, 'text-decoration-line': 'none', 'border-top-style': 'none', 'border-bottom-style': 'solid', 'border-bottom-width': '1px', 'border-bottom-color': 'rgb(20, 20, 20)', ...extra } );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}', ...extra } );
const all = ( s ) => ( { 1440: [ { key: 'k', tag: 'button', text: 'Remove', styles: s } ], 768: [ { key: 'k', tag: 'button', text: 'Remove', styles: s } ], 375: [ { key: 'k', tag: 'button', text: 'Remove', styles: s } ] } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'the shipped locators list the properties the cart\'s links paint beyond the CSS initial', () => {
	assert.deepEqual( GROUP.parts.itemRemove.keepInitial, [ 'line-height', 'min-height' ] );
	assert.deepEqual( GROUP.parts.itemAction.keepInitial, [ 'text-decoration' ] );
} );

test( 'MUST FAIL: a listed property is read at its initial value, so the block\'s own paint is overwritten', () => {
	assert.equal( primitive( 'min-height', styles( { 'keep:initial': 'min-height' } ) ), 0 );
	assert.equal( primitive( 'text-decoration', styles( { 'keep:initial': 'text-decoration' } ) ), 'none' );
	const out = buildLook( { block: 'sgs/cart', rows: [ row( 'itemRemoveMinHeight', 'min-height', 'rm' ), row( 'itemActionTextDecoration', 'text-decoration', 'ac', { attr_type: 'string', tier_shape: null, is_responsive: 0 } ) ], names: [ 'itemRemoveMinHeight', 'itemActionTextDecoration' ], locators: { anchors: {}, parts: { rm: { from: 'page', match: {} }, ac: { from: 'page', match: {} } } }, reads: { rm: all( styles( { 'keep:initial': 'min-height' } ) ), ac: all( styles( { 'keep:initial': 'text-decoration' } ) ) } } );
	assert.deepEqual( writeOf( out, 'itemRemoveMinHeight' )?.value, { desktop: '0px' } );
	assert.equal( writeOf( out, 'itemActionTextDecoration' )?.value, 'none' );
} );

test( 'negative control: a part that lists nothing keeps the initial unwritten, and a stated size wins over the floor', () => {
	assert.equal( primitive( 'min-height', styles() ), null );
	assert.equal( primitive( 'text-decoration', styles() ), null );
	assert.equal( primitive( 'min-height', styles( { 'keep:initial': 'min-height', 'decl:min-height': '44px', 'min-height': '44px' } ) ), 44 );
	assert.equal( primitive( 'min-height', styles( { 'keep:initial': 'min-height', 'decl:height': '30px' } ) ), 30, 'a declared height is the floor the draft states' );
	assert.equal( primitive( 'min-height', styles( { 'keep:initial': 'text-decoration' } ) ), null, 'another property\'s listing does not reach min-height' );
	assert.equal( primitive( 'text-decoration', styles( { 'keep:initial': 'text-decoration', 'text-decoration-line': 'underline' } ) ), 'underline' );
} );

test( 'MUST FAIL: the border style is the first drawn side\'s, so a link ruled on its bottom side reads solid', () => {
	assert.equal( primitive( 'border-style', styles() ), 'solid' );
	assert.equal( primitive( 'border-style', styles( { 'border-top-style': 'dashed', 'border-top-width': '2px', 'border-top-color': 'rgb(1, 2, 3)' } ) ), 'dashed', 'the top side first when it is drawn' );
	assert.equal( primitive( 'border-style', styles( { 'border-top-style': 'dashed', 'border-top-width': '0px' } ) ), 'solid', 'a style with no width draws nothing, the drawn side decides' );
	// Negative controls: no side drawn reads the top style as before, and a width with no style draws nothing.
	assert.equal( primitive( 'border-style', styles( { 'border-bottom-style': 'none', 'border-bottom-width': '0px' } ) ), 'none' );
	assert.equal( primitive( 'border-style', styles( { 'border-bottom-style': 'none', 'border-bottom-width': '1px' } ) ), 'none' );
} );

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

test( 'MUST FAIL: the page read carries the locator\'s keepInitial list on each element it finds, and only there', async () => {
	await page.setContent( '<!doctype html><body><button id="a" style="border:0;border-bottom:1px solid #141414;padding:0">Remove</button><button id="b">Other</button></body>' );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { listed: { from: 'page', match: { tag: [ 'button' ] }, pick: 'first', keepInitial: [ 'min-height', 'text-decoration' ] }, plain: { from: 'page', match: { tag: [ 'button' ] }, pick: 'last' } } }, names: [ 'listed', 'plain' ], props: READ_PROPS, pages: {} } );
	assert.equal( found.listed[ 0 ].styles[ 'keep:initial' ], 'min-height text-decoration' );
	assert.equal( found.plain[ 0 ].styles[ 'keep:initial' ], '' );
	assert.equal( primitive( 'border-style', found.listed[ 0 ].styles ), 'solid', 'the real computed styles of the ruled button' );
} );

test( 'MUST FAIL: a part drawn as a heading has its `normal` letter spacing written, since the live heading takes the site\'s', async () => {
	await page.setContent( '<!doctype html><body><h2 id="a">Reset your password</h2><p id="b">Words</p><p id="c" style="letter-spacing:2px">Spaced</p><h3 id="d" style="letter-spacing:1px">Spaced</h3></body>' );
	const part = ( tag, pick = 'first' ) => ( { from: 'page', match: { tag: [ tag ] }, pick } );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { title: part( 'h2' ), words: part( 'p' ), spaced: part( 'p', 'last' ), spacedTitle: part( 'h3' ) } }, names: [ 'title', 'words', 'spaced', 'spacedTitle' ], props: READ_PROPS, pages: {} } );
	assert.equal( primitive( 'letter-spacing', found.title[ 0 ].styles ), 0 );
	// Opposite: words that are no heading keep the block's own, and a stated spacing is read as it is.
	assert.equal( primitive( 'letter-spacing', found.words[ 0 ].styles ), null );
	assert.equal( primitive( 'letter-spacing', found.spaced[ 0 ].styles ), 2 );
	assert.equal( primitive( 'letter-spacing', found.spacedTitle[ 0 ].styles ), 1 );
} );

test( 'a draft\'s `normal` line height is the ratio of one line box of its font where the reader read one, and stays unwritten where it read none', () => {
	const normal = { 'line-height': 'normal', 'font-size': '22px', 'normal:ratio': '1.273' };
	assert.equal( primitive( 'line-height', styles( { ...normal, 'keep:initial': 'line-height' } ) ), 1.273, 'the block\'s own 1.2 is replaced by the draft\'s normal' );
	assert.equal( primitive( 'line-height', styles( normal ) ), 1.273, 'words in another font than the page\'s: their own taller line' );
	assert.equal( primitive( 'line-height', styles( { ...normal, 'normal:ratio': '', 'keep:initial': 'letter-spacing' } ) ), null, 'no ratio read and not listed: the block keeps its own' );
	assert.equal( primitive( 'line-height', styles( { ...normal, 'line-height': '30px', 'keep:initial': 'line-height' } ) ), 1.364, 'a stated line height is read as before' );
	assert.equal( primitive( 'line-height', styles( { ...normal, 'normal:ratio': '', 'keep:initial': 'line-height' } ) ), 'normal', 'no ratio read: the keyword as before' );
} );

test( 'the buy box lists line-height on its sticker, and the page reader reads normal:ratio there and on words in another font than the page\'s', async () => {
	const BUY = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox;
	assert.deepEqual( BUY.parts[ 'gallery-sticker' ].keepInitial, [ 'line-height' ] );
	await page.setContent( '<style>body{font-family:serif}</style><p id="a" style="font:22px/normal serif">Hello</p><p id="b" style="font:22px/normal serif">World</p><h3 style="font:22px/normal monospace">Other</h3><h4 style="font:22px/normal monospace"><b style="font-family:serif">Same</b></h4>' );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { listed: { from: 'page', match: { tag: [ 'p' ] }, pick: 'first', keepInitial: [ 'line-height' ] }, other: { from: 'page', match: { tag: [ 'h3' ] }, pick: 'first' }, holder: { from: 'page', match: { tag: [ 'h4' ] }, pick: 'first' }, plain: { from: 'page', match: { tag: [ 'p' ] }, pick: 'last' } } }, names: [ 'listed', 'other', 'holder', 'plain' ], props: READ_PROPS, pages: {} } );
	const ratio = Number( found.listed[ 0 ].styles[ 'normal:ratio' ] );
	assert.ok( ratio > 1 && ratio < 1.6, `one line box of a 22px serif over 22 is ${ ratio }` );
	assert.equal( found.plain[ 0 ].styles[ 'normal:ratio' ], '', 'the page\'s own font: the live element inherits its line' );
	assert.ok( Number( found.other[ 0 ].styles[ 'normal:ratio' ] ) > 0, 'another font has a line of its own' );
	assert.equal( found.holder[ 0 ].styles[ 'normal:ratio' ], '', 'an element with no words of its own draws no line' );
	assert.equal( primitive( 'line-height', found.listed[ 0 ].styles ), Math.round( ratio * 1000 ) / 1000 );
} );

test( 'MUST FAIL: a listed box shadow the draft draws none of is saved as none, so the live block\'s own shadow goes', () => {
	assert.deepEqual( GROUP_WC.parts[ 'coupon-apply' ].keepInitial, [ 'box-shadow' ] );
	const rows = [ row( 'applyShadow', 'box-shadow', 'go', { attr_type: 'string', tier_shape: null, is_responsive: 0 } ) ];
	const out = buildLook( { block: 'sgs/cart', rows, names: [ 'applyShadow', 'applyShadowColour' ], locators: { anchors: {}, parts: { go: { from: 'page', match: {} } } }, reads: { go: all( styles( { 'box-shadow': 'none', 'keep:initial': 'box-shadow' } ) ) } } );
	assert.equal( writeOf( out, 'applyShadow' )?.value, 'none' );
	assert.equal( writeOf( out, 'applyShadowColour' ), undefined, 'no shadow has no colour' );
	// Negative controls: unlisted, `none` stays unwritten; listed, a drawn shadow keeps its lengths.
	assert.equal( primitive( 'box-shadow', styles( { 'box-shadow': 'none' } ) ), null );
	assert.equal( primitive( 'box-shadow', styles( { 'box-shadow': 'rgb(20, 20, 20) 4px 4px 0px 0px', 'keep:initial': 'box-shadow' } ) ).x, 4 );
} );

test( 'MUST FAIL: a shop look table\'s opacity is written from the computed value, so WooCommerce\'s faded empty button is undone', () => {
	assert.deepEqual( GROUP_WC.parts[ 'coupon-apply-empty' ].keepInitial, [ 'opacity' ] );
	const options = '["1", "0.75", "0.6", "0.4"]';
	const build = ( opacity, extra = {}, listed = 'opacity' ) => buildLook( { block: 'woocommerce/checkout', rows: [ row( 'sgsCouponApplyEmptyOpacity', 'opacity', 'go', { source: 'sgs-ext', enum_values: options, ...extra } ) ], names: [ 'sgsCouponApplyEmptyOpacity' ], locators: { anchors: {}, parts: { go: { from: 'page', match: {} } } }, reads: { go: all( styles( { opacity, 'keep:initial': listed } ) ) } } );
	assert.deepEqual( writeOf( build( '1' ), 'sgsCouponApplyEmptyOpacity' )?.value, { desktop: '1' } );
	// Negative controls: unlisted, a full opacity stays unwritten; a value the panel does not offer is not written; a block's own
	// setting with no record is not read this way.
	assert.equal( writeOf( build( '1', {}, '' ), 'sgsCouponApplyEmptyOpacity' ), undefined );
	assert.equal( writeOf( build( '0.85' ), 'sgsCouponApplyEmptyOpacity' ), undefined );
	assert.equal( writeOf( build( '0.6', { source: undefined } ), 'sgsCouponApplyEmptyOpacity' ), undefined );
} );
