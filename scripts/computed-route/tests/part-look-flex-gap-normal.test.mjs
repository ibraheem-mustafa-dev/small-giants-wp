// A flex or grid element that states no gap computes `normal`: the draft's account menu is a flex column of buttons stacked flush, and the
// live menu list's own 4px gap between rows made each row step 4px more than the draft's. `primitive` read `normal` as unreadable (null, an
// initial value), so the setting was never written and the block's own gap stayed. A part whose locator lists `gap` in keepInitial (the live
// block's stylesheet paints a gap there) reads it as 0; every other part still says nothing, since a setting named for a button's gap can paint
// the gap between buttons instead. Planted page in a browser, then planted reads through buildLook. Tests marked MUST FAIL fail without the
// change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-flex-gap-normal.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, primitive } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const styles = ( extra = {} ) => ( { ...BASE, display: 'flex', 'flex-direction': 'column', 'row-gap': 'normal', 'column-gap': 'normal', 'keep:initial': 'gap', ...extra } );
const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.accountIn;
const row = { attr_name: 'menuListGap', attr_type: 'object', css_property: 'gap', css_element: 'menuList', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' };
const all = ( s ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'k', tag: 'nav', text: 'Orders', styles: s } ] ] ) );
const build = ( s ) => buildLook( { block: 'sgs/account', rows: [ row ], names: [ 'menuListGap' ], locators: { anchors: {}, parts: { menuList: { from: 'page', match: {} } } }, reads: { menuList: all( s ) } } );

test( 'MUST FAIL: a flex column that states no gap reads a gap of 0 where the block paints one, down the column and along a row', () => {
	assert.equal( primitive( 'gap', styles() ), 0 );
	assert.equal( primitive( 'gap', styles( { 'flex-direction': 'row' } ) ), 0 );
	assert.equal( primitive( 'gap', styles( { display: 'grid' } ) ), 0 );
} );

test( 'MUST FAIL: the setting is written as 0 so the block\'s own gap stops adding to the draft\'s flush rows', () => {
	assert.deepEqual( build( styles() ).writes.find( ( w ) => 'menuListGap' === w.attr )?.value, { desktop: '0px' } );
} );

test( 'negative control: a part that does not list gap says nothing for a gap it never states', () => {
	assert.equal( primitive( 'gap', styles( { 'keep:initial': '' } ) ), null );
	assert.equal( primitive( 'gap', styles( { 'keep:initial': 'min-height' } ) ), null );
	assert.equal( build( styles( { 'keep:initial': '' } ) ).writes.find( ( w ) => 'menuListGap' === w.attr ), undefined );
} );

test( 'MUST FAIL: the account menu list lists gap, and no other part of the shipped locators does', () => {
	assert.deepEqual( GROUP.parts.menuList.keepInitial, [ 'gap' ] );
	const all = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
	const listed = Object.entries( all ).flatMap( ( [ g, v ] ) => Object.entries( v.parts || {} ).filter( ( [ , p ] ) => ( p.keepInitial || [] ).includes( 'gap' ) ).map( ( [ n ] ) => `${ g }.${ n }` ) );
	assert.deepEqual( listed, [ 'accountIn.menuList' ] );
} );

test( 'negative control: a stated gap, block flow and an unread display keep their readings', () => {
	assert.equal( primitive( 'gap', styles( { 'row-gap': '12px' } ) ), 12 );
	assert.equal( primitive( 'gap', styles( { 'flex-direction': 'row', 'column-gap': '9px' } ) ), 9 );
	assert.equal( primitive( 'gap', styles( { display: 'block' } ) ), 0 );
	assert.equal( primitive( 'gap', styles( { display: '' } ) ), null );
	assert.equal( primitive( 'gap', styles( { 'row-gap': '' } ) ), null, 'a flex gap the read did not reach says nothing' );
	assert.equal( build( styles( { 'row-gap': '12px' } ) ).writes.find( ( w ) => 'menuListGap' === w.attr )?.value.desktop, '12px' );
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

test( 'MUST FAIL: the real computed gap of a flex nav that states none reads as 0', async () => {
	await page.setContent( '<!doctype html><body><nav style="display:flex;flex-direction:column"><button>Orders</button><button>Addresses</button></nav></body>' );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { list: { from: 'page', match: { tag: [ 'nav' ] }, pick: 'first', keepInitial: [ 'gap' ] }, plain: { from: 'page', match: { tag: [ 'nav' ] }, pick: 'first' } } }, names: [ 'list', 'plain' ], props: READ_PROPS, pages: {} } );
	assert.equal( primitive( 'gap', found.list[ 0 ].styles ), 0 );
	assert.equal( primitive( 'gap', found.plain[ 0 ].styles ), null );
} );
