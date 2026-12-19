// R166 (D-06): a checkout step heading drawn straddling its box's top border (a fieldset legend) is cut out of the border: part-look
// writes the title's ground (sgsStepTitleBackground, the colour behind the box) and a negative top margin on the heading container
// (sgsStepHeadingContainerMargin). Planted fieldset checkout in Chromium, the wc locators through buildLook; no site.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const PAGE = `<!doctype html><body style="margin:0;font:16px sans-serif;background:#FFF8EE"><main style="width:900px;padding:40px">
<form><fieldset style="border:2px solid #3A2A22;border-radius:12px;padding:24px;margin:0 0 32px"><legend style="background:#FFF8EE;padding:0 12px;font-size:14px;font-weight:700">1 · Your details</legend><input type="email" autocomplete="email"></fieldset>
<fieldset style="border:2px solid #3A2A22;border-radius:12px;padding:24px"><legend style="background:#FFF8EE;padding:0 12px;font-size:14px;font-weight:700">2 · Delivery</legend><input type="text" autocomplete="address-line1"></fieldset></form></main></body>`;
const row = ( attr_name, attr_type, css_property, css_element, extra = {} ) => ( { attr_name, attr_type, css_property, css_element, css_state: null, css_tier: null, is_responsive: 'object' === attr_type ? 1 : 0, tier_shape: 'object' === attr_type ? 'tier_object' : null, enum_values: null, default_value: null, ...extra } );
const ROWS = [ row( 'sgsStepTitleBackground', 'string', 'background-color', 'step-title' ), row( 'sgsStepHeadingContainerMargin', 'object', 'margin', 'step-heading-container' ), row( 'sgsStepHeadingMargin', 'object', 'margin', 'step-heading' ) ];
// An ordinary box: its heading sits inside the box's padding, no line runs behind it.
const INSIDE = `<!doctype html><body style="margin:0;font:16px sans-serif;background:#FFF8EE"><main style="width:900px;padding:40px"><form><fieldset style="border:2px solid #3A2A22;border-radius:12px;padding:24px;margin:0 0 32px"><legend style="padding:0;float:left;width:100%;font-size:14px;font-weight:700">1 · Your details</legend><input type="email" autocomplete="email"></fieldset><fieldset style="border:2px solid #3A2A22;border-radius:12px;padding:24px"><legend style="padding:0;float:left;width:100%;font-size:14px;font-weight:700">2 · Delivery</legend><input type="text" autocomplete="address-line1"></fieldset></form></main></body>`;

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

async function look( html ) {
	await page.setContent( html );
	const reads = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: Object.keys( G.parts ), props: READ_PROPS, pages: { checkout: 'Checkout.html' }, pxTol: PX_TOL } );
	const byWidth = Object.fromEntries( Object.entries( reads ).map( ( [ part, list ] ) => [ part, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) ) ] ) );
	const out = buildLook( { block: 'woocommerce/checkout', rows: [ row( 'sgsStepTitleFontWeight', 'string', 'font-weight', 'step-title' ), ...ROWS ], names: [ 'sgsStepTitleFontWeight', ...ROWS.map( ( r ) => r.attr_name ) ], locators: { anchors: G.anchors, parts: G.parts }, reads: byWidth } );
	return { reads, got: Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
}

test( 'a legend cut out of its box\'s top border writes the colour behind the box and a negative top margin on the heading container', async () => {
	const { reads, got } = await look( PAGE );
	assert.equal( got.sgsStepTitleBackground, '#FFF8EE', `sgsStepTitleBackground is ${ JSON.stringify( got.sgsStepTitleBackground ) } (writes: ${ JSON.stringify( got ) })` );
	const top = parseFloat( got.sgsStepHeadingContainerMargin?.desktop?.top );
	assert.ok( top < 0, `sgsStepHeadingContainerMargin top is ${ JSON.stringify( got.sgsStepHeadingContainerMargin ) }, expected a negative px length` );
	// The offset is the legend's top above where a box drawn from the line down starts its content: the line runs through the middle of
	// the legend, then come the 2px border and the 24px padding, which is also the space the legend keeps above the content.
	const legend = reads[ 'step-heading-container' ][ 0 ];
	const fieldset = reads.step[ 0 ];
	const expected = legend.box.y - ( fieldset.box.y + ( legend.box.h - 2 ) / 2 ) - 2 - 24;
	assert.ok( Math.abs( top - expected ) < 1.5, `the margin is ${ top }px, the legend rides ${ expected }px above the box's content` );
	assert.ok( top < -24 - legend.box.h / 2 + 1.5, 'the legend is lifted until its middle sits on the line' );
	assert.equal( got.sgsStepHeadingContainerMargin.desktop.bottom, '24px' );
} );

test( 'the heading part (the text inside the container) takes no negative top margin: the container carries the lift once', async () => {
	const { got } = await look( PAGE );
	const heading = parseFloat( got.sgsStepHeadingMargin?.desktop?.top ?? 0 );
	assert.ok( heading >= 0, `sgsStepHeadingMargin top is ${ JSON.stringify( got.sgsStepHeadingMargin ) }` );
} );

test( 'negative control: a heading inside its box (no line behind it) writes no negative top margin and no cut-out ground', async () => {
	const { reads, got } = await look( INSIDE );
	assert.equal( reads[ 'step-heading-container' ][ 0 ].styles[ 'border:cut' ], '', 'no cut is read' );
	const top = parseFloat( got.sgsStepHeadingContainerMargin?.desktop?.top ?? 0 );
	assert.ok( top >= 0, `sgsStepHeadingContainerMargin top is ${ JSON.stringify( got.sgsStepHeadingContainerMargin ) }` );
} );

// Every route call of the in-page reader passes the shared px tolerance, so a cut border is read on a real run (the reader
// reads none without it).
test( 'every route call of findPartsInPage passes pxTol', () => {
	const dir = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'lib' );
	const calls = [];
	for ( const f of fs.readdirSync( dir ).filter( ( n ) => n.endsWith( '.mjs' ) ) ) {
		const src = fs.readFileSync( path.join( dir, f ), 'utf8' );
		for ( const m of src.matchAll( /evaluate\(\s*(?:findPartsInPage|find)\s*,[^;]*;/g ) ) {
			calls.push( { f, ok: /pxTol:\s*PX_TOL/.test( m[ 0 ] ) } );
		}
	}
	assert.ok( calls.length >= 7, `found ${ calls.length } calls` );
	assert.deepEqual( calls.filter( ( c ) => ! c.ok ).map( ( c ) => c.f ), [] );
} );
