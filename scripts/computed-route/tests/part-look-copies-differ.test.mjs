// A part read from the first of its copies (data/part-locators.json `pick: "first"`): the draft's one template element drawn once per
// item (a dot beside each flavour) can take a value of the item's own, the flavour's colour. Such a value is no look of the part, so where
// the block has no setting for it, it is listed as copies that differ and never written on every copy as Custom CSS
// (lib/fill-part-look-page.mjs `copies:differ`, lib/fill-part-look.mjs::noSettingFor). Planted pages and readings; no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-copies-differ.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { READ_PROPS, WIDTHS, findPartsInPage, noSettingFor } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const SPEC = { anchors: { box: { any: [ { match: { tag: [ 'section' ] } } ] } }, parts: { dot: { from: 'box', match: { tag: [ 'i' ] }, perRoot: true, pick: 'first' } } };
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await browser.newPage();
} );
after( () => browser?.close() );

const dots = ( colours, attrs = () => 'data-dc-tpl="7"' ) => `<section>${ colours.map( ( c, i ) => `<p><i ${ attrs( i ) } style="display:block;width:22px;height:22px;border:2px solid rgb(40, 30, 20);border-radius:99px;background:${ c }">x</i></p>` ).join( '' ) }</section>`;
const looks = async ( html ) => {
	await page.setContent( `<!doctype html><body>${ html }</body>` );
	const { dot } = await page.evaluate( findPartsInPage, { spec: SPEC, names: [ 'dot' ], props: READ_PROPS, pages: {} } );
	assert.equal( dot.length, 1, 'the part is read from one copy' );
	const out = noSettingFor( { block: 'demo/picker', part: 'dot', partRows: [], instances: Object.fromEntries( WIDTHS.map( ( w ) => [ w, dot ] ) ), selector: '.demo__dot' } );
	return Object.fromEntries( out.map( ( l ) => [ l.property, Boolean( l.conflicts?.length ) ] ) );
};
const FLAVOURS = [ 'rgb(246, 231, 184)', 'rgb(90, 53, 34)', 'rgb(200, 60, 80)', 'rgb(120, 160, 90)' ];

test( 'MUST FAIL: a colour each copy has of its own is copies that differ, and the look the copies share is still the part\'s', async () => {
	const got = await looks( dots( FLAVOURS ) );
	assert.equal( got[ 'background-color' ], true );
	assert.equal( got[ 'border-color' ], false );
	assert.equal( got[ 'border-radius' ], false );
	assert.equal( got[ 'font-size' ], false );
} );

test( 'negative control: one odd copy (the chosen one) among copies like the first leaves the first copy\'s value the part\'s', async () => {
	assert.equal( ( await looks( dots( [ FLAVOURS[ 0 ], FLAVOURS[ 1 ], FLAVOURS[ 0 ], FLAVOURS[ 0 ] ] ) ) )[ 'background-color' ], false );
} );

test( 'negative control: two copies, or matches that are different elements of the template, are no copies to compare', async () => {
	assert.equal( ( await looks( dots( FLAVOURS.slice( 0, 2 ) ) ) )[ 'background-color' ], false );
	assert.equal( ( await looks( dots( FLAVOURS, ( i ) => `data-dc-tpl="${ i }"` ) ) )[ 'background-color' ], false );
	assert.equal( ( await looks( dots( FLAVOURS, () => '' ) ) )[ 'background-color' ], false );
} );

test( 'a side\'s own property counts for its shorthand, and only for the shorthand it belongs to', () => {
	const styles = { 'background-color': 'rgb(1, 2, 3)', 'border-top-width': '2px', 'border-right-width': '2px', 'border-bottom-width': '2px', 'border-left-width': '2px', 'border-top-style': 'solid', 'border-right-style': 'solid', 'border-bottom-style': 'solid', 'border-left-style': 'solid', 'padding-top': '4px', 'padding-right': '4px', 'padding-bottom': '4px', 'padding-left': '4px' };
	const of = ( differ ) => Object.fromEntries( noSettingFor( { block: 'demo/picker', part: 'dot', partRows: [], selector: '.d', instances: Object.fromEntries( WIDTHS.map( ( w ) => [ w, [ { key: 'a', text: '', styles: { ...styles, 'copies:differ': differ } } ] ] ) ) } ).map( ( l ) => [ l.property, Boolean( l.conflicts?.length ) ] ) );
	const side = of( 'border-top-width padding-left' );
	assert.deepEqual( [ side[ 'border-width' ], side.padding, side[ 'border-style' ], side[ 'background-color' ] ], [ true, true, false, false ] );
	const none = of( '' );
	assert.ok( Object.values( none ).every( ( v ) => ! v ) );
} );
