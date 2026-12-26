// A part the draft draws as a short text glyph where the live block draws a drawing (`glyphInk`, EC-022: the drawer's close button is a
// 44px button holding the text "×" at 26px, where sgs/cart draws a 24px Lucide x inside its button): the live glyph's size is the one
// whose ink fills the draft glyph's ink box, not the button's own width (44) and not the font size (26). The share is the Lucide x's
// ink in its 24-unit box, derived here from the plugin's own icon file so the locator's number cannot drift from the drawing.
// Run: SGS_NO_SITE=1 node --test tests/part-look-glyph-ink.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, primitive } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.drawer;
const ICONS = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/includes/lucide-icons.php', import.meta.url ), 'utf8' );
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const styles = ( extra = {} ) => ( { ...BASE, ...extra } );
const row = ( attr, property ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: 'ci', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: '{}' } );

// The x glyph of the plugin's icon set: its two strokes' extent plus half the stroke width each side, over the view box.
function lucideXShare() {
	const svg = ICONS.match( /'x'\s*=>\s*'([^']*)'/ )[ 1 ];
	const view = Number( svg.match( /viewBox="0 0 (\d+) \1"/ )[ 1 ] );
	const stroke = Number( svg.match( /stroke-width="([\d.]+)"/ )[ 1 ] );
	const nums = [ ...svg.matchAll( /<path d="([^"]+)"/g ) ].flatMap( ( m ) => m[ 1 ].match( /-?\d+(\.\d+)?/g ).map( Number ) );
	return ( Math.max( ...nums ) - Math.min( ...nums ) + stroke ) / view;
}

test( 'the shipped locator\'s share is the plugin\'s x glyph ink over its box', () => {
	assert.ok( Math.abs( GROUP.parts.panelCloseIcon.glyphInk - lucideXShare() ) < 0.001, `${ GROUP.parts.panelCloseIcon.glyphInk } vs ${ lucideXShare() }` );
	assert.equal( GROUP.parts.panelCloseIcon.sameAs, 'panelClose' );
} );

test( 'MUST FAIL: a text glyph\'s ink box over the share is the size, whichever box its button declares', () => {
	const s = styles( { 'glyph:w': '10.97', 'glyph:h': '10.97', 'glyph:share': '0.5833', 'decl:width': '44px', 'decl:height': '44px', width: '44px', height: '44px', 'font-size': '26px' } );
	assert.equal( primitive( 'width', s ), 18.807 );
	assert.equal( primitive( 'height', s ), 18.807 );
	assert.equal( primitive( 'height', styles( { 'glyph:w': '10.97', 'glyph:h': '7', 'glyph:share': '0.5833' } ) ), 12.001, 'the height reads the ink\'s height' );
	assert.equal( primitive( 'width', styles( { 'glyph:w': '10.97', 'glyph:h': '7', 'glyph:share': '0.5833' } ) ), 18.807, 'the width reads the ink\'s width' );
	const out = buildLook( { block: 'sgs/cart', rows: [ row( 'closeIconSize', 'width' ), row( 'closeIconSize', 'height' ) ], names: [ 'closeIconSize' ], locators: { anchors: {}, parts: { ci: { from: 'page', match: {} } } }, reads: { ci: { 1440: [ { key: 'k', tag: 'button', text: '×', styles: s } ], 768: [ { key: 'k', tag: 'button', text: '×', styles: s } ], 375: [ { key: 'k', tag: 'button', text: '×', styles: s } ] } } } );
	const w = out.writes.find( ( x ) => 'closeIconSize' === x.attr );
	assert.deepEqual( w?.value, { desktop: '18.807px' } );
} );

test( 'negative control: with no glyph ink the size is the stated one, as before', () => {
	const plain = styles( { 'decl:width': '44px', width: '44px' } );
	assert.equal( primitive( 'width', plain ), 44 );
	assert.equal( primitive( 'width', styles( { 'glyph:w': '', 'glyph:share': '0.5833', 'decl:width': '44px', width: '44px' } ) ), 44, 'a node that holds a drawing reads no ink' );
	assert.equal( primitive( 'width', styles( { 'glyph:w': '10', 'glyph:share': '', 'decl:width': '44px', width: '44px' } ) ), 44, 'a locator that names no share reads no glyph' );
	assert.equal( primitive( 'width', styles( { 'glyph:w': '0', 'glyph:share': '0.5833', 'decl:width': '44px', width: '44px' } ) ), 44 );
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

test( 'MUST FAIL: the page read measures a text glyph\'s ink at its font and none for a drawing or for words', async () => {
	await page.setContent( '<!doctype html><body><button id="a" style="width:44px;height:44px;font-size:26px;font-family:sans-serif">×</button><button id="b" style="width:44px;height:44px"><svg width="24" height="24"><path d="M0 0"/></svg>x</button><button id="c">Close it</button></body>' );
	const read = async ( pick ) => ( await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { g: { from: 'page', match: { tag: [ 'button' ] }, pick: { index: pick }, glyphInk: 0.5 }, n: { from: 'page', match: { tag: [ 'button' ] }, pick: { index: pick } } } }, names: [ 'g', 'n' ], props: READ_PROPS, pages: {} } ) );
	const a = await read( 0 );
	const ink = Number( a.g[ 0 ].styles[ 'glyph:w' ] );
	assert.ok( ink > 6 && ink < 20, `the x sign at 26px has an ink box of about 11px, got ${ ink }` );
	assert.equal( a.g[ 0 ].styles[ 'glyph:share' ], '0.5' );
	assert.equal( primitive( 'width', a.g[ 0 ].styles ), Math.round( ink / 0.5 * 1000 ) / 1000 );
	assert.equal( a.n[ 0 ].styles[ 'glyph:w' ], '', 'a part with no glyphInk reads none' );
	assert.equal( ( await read( 1 ) ).g[ 0 ].styles[ 'glyph:w' ], '', 'a button holding a drawing' );
	assert.equal( ( await read( 2 ) ).g[ 0 ].styles[ 'glyph:w' ], '', 'a button holding words' );
} );

test( 'MUST FAIL: a part whose live glyph is sized by its own ink (glyphDrawn) reads the drawn extent of the draft\'s svg, not its box', async () => {
	const arrow = ( style ) => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" style="${ style }"><path d="M5 9l7 7 7-7"></path></svg>`;
	await page.setContent( `<!doctype html><body><button aria-expanded="true"><span>Shape</span>${ arrow( '' ) }</button><button aria-expanded="false"><span>Size</span>${ arrow( 'transform:rotate(-90deg)' ) }</button><button>x</button></body>` );
	const read = ( match ) => page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { a: { from: 'page', match, glyphDrawn: true } } }, names: [ 'a' ], props: READ_PROPS, pages: {} } );
	const { a } = await read( { tag: [ 'svg' ] } );
	assert.equal( a.length, 2 );
	a.forEach( ( x ) => assert.ok( Math.abs( primitive( 'width', x.styles ) - 16 * 13 / 24 ) < 0.01, `${ primitive( 'width', x.styles ) }: a turned arrow has the same width` ) );
	assert.equal( ( await read( { tag: [ 'button' ] } ) ).a[ 0 ].styles[ 'glyph:w' ], '', 'a node that is no svg has no drawn extent' );
} );
