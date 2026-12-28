// A checkout step drawn as a fieldset (Mama's): the browser draws the box's line through the middle of the legend, and WooCommerce's live
// step is a plain box whose title is lifted onto its line. The space round the legend, the title's ground, the space between the fields of a
// step and the place of the quantity mark are read from a planted checkout through the `wc` locators. Run: SGS_NO_SITE=1 node --test tests/part-look-legend-step.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, primitive, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const FIELD = ( words, attrs = '' ) => `<label style="display:flex;flex-direction:column;gap:6px;font-size:15px">${ words }<input type="text" ${ attrs } style="height:54px;box-sizing:border-box"></label>`;
const STEP = ( title, inner, legend = '' ) => `<fieldset style="margin:0;min-width:0;border:2px solid #3A2A22;background:#FFFAF0;padding:20px 26px 26px;display:flex;flex-direction:column;gap:14px"><legend style="font-size:22px;line-height:31px;padding:0 8px;${ legend }">${ title }</legend>${ inner }</fieldset>`;
const OPTION = ( name, price, on ) => `<button type="button" aria-pressed="${ on }" style="display:flex;gap:12px;min-height:66px"><span style="width:22px;height:22px;border-radius:99px"></span><span><b>${ name }</b><span>Arrives soon</span></span><b>${ price }</b></button>`;
const LINE = ( name, price ) => `<div style="display:grid;grid-template-columns:56px 1fr auto;gap:12px"><div style="position:relative;width:56px;height:56px;box-sizing:border-box;border:2px solid #000;background-image:linear-gradient(#000,#fff)"><span style="position:absolute;top:-8px;right:-8px;width:22px;height:22px">1</span></div><div><div>${ name }</div><div>Oat choc</div></div><span>${ price }</span></div>`;
const PAGE = ( legend ) => `<!doctype html><body style="margin:0;font:16px sans-serif;background:#FBF3DC"><div style="display:grid;grid-template-columns:643px 477px;gap:40px"><form style="display:flex;flex-direction:column;gap:22px">
${ STEP( '1 · Your details', FIELD( 'Email', 'autocomplete="email"' ) + FIELD( 'Mobile' ), legend ) }
${ STEP( '2 · Delivery', `<div style="display:grid;grid-template-columns:1fr auto;gap:10px">${ FIELD( 'Postcode' ) }<button type="button">Find</button></div>${ FIELD( 'Address line 1', 'autocomplete="address-line1"' ) }<div style="display:flex;flex-direction:column;gap:10px">${ OPTION( 'Tracked 48', '£3.95', true ) }${ OPTION( 'Tracked 24', '£5.45', false ) }</div>`, legend ) }
${ STEP( '3 · Payment', FIELD( 'Card number', 'autocomplete="cc-number"' ) + FIELD( 'Expiry' ), legend ) }
<button type="submit">Pay</button></form><aside>${ LINE( 'Zookies', '£21.50' ) }${ LINE( 'Trio', '£5.00' ) }<div><span>Subtotal</span><span>£26.50</span></div><div><span>Total</span><span>£30.45</span></div></aside></div></body>`;
const row = ( attr_name, css_property, css_element, attr_type = 'object' ) => ( { attr_name, attr_type, css_property, css_element, css_state: null, css_tier: null, is_responsive: 'object' === attr_type ? 1 : 0, tier_shape: 'object' === attr_type ? 'tier_object' : null, enum_values: null, default_value: null } );
const ROWS = [
	row( 'ground', 'background-color', 'step-title', 'string' ), row( 'lift', 'margin', 'step-heading-container' ), row( 'step', 'margin', 'step' ), row( 'payment', 'margin', 'payment-method' ),
	row( 'address', 'margin', 'shipping-fields' ), row( 'options', 'margin', 'shipping-option' ), row( 'field', 'margin', 'field-in-step' ), row( 'optionGap', 'margin-bottom', 'payment-option' ), row( 'listGap', 'gap', 'shipping-option-control' ),
	row( 'outline', 'border-top-style', 'option-group-outline' ),
];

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
	const out = buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: ROWS.map( ( r ) => r.attr_name ), locators: { anchors: G.anchors, parts: G.parts }, reads: byWidth } );
	return { reads, out, got: Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
}

// The legend is 31px tall and the line 2px: the line runs 14.5px below the fieldset's own top.
test( 'MUST FAIL: the title is lifted until its middle sits on the line, keeps the box\'s top padding below it and takes the colour behind the box', async () => {
	const { got } = await look( PAGE() );
	assert.deepEqual( got.lift, { desktop: { top: '-36.5px', right: '0px', bottom: '20px', left: '0px' } } );
	assert.match( String( got.ground ), /^#FBF3DC$/i );
} );

test( 'MUST FAIL: a step followed by a step, the delivery and options included, stands the gap plus the legend\'s rise above the next line; the payment step before the Pay button stands the gap alone', async () => {
	const { got } = await look( PAGE() );
	assert.equal( got.payment?.desktop?.bottom, '22px', 'payment: a button follows it, and a button has no legend' );
	for ( const k of [ 'step', 'address', 'options' ] ) {
		assert.equal( got[ k ]?.desktop?.bottom, '36.5px', k );
	}
} );

test( 'negative control: a legend laid inside the box (floated) lifts nothing, takes no ground and adds nothing between the steps', async () => {
	const { got, reads } = await look( PAGE( 'float:left;width:100%;' ) );
	assert.equal( reads[ 'step-heading-container' ][ 0 ].styles[ 'border:cut' ], '' );
	assert.equal( got.ground, undefined );
	assert.equal( got.lift?.desktop?.top ?? '0px', '0px' );
	assert.equal( got.step.desktop.bottom, '22px' );
} );

test( 'negative control: a legend with its own fill keeps it', async () => {
	assert.match( String( ( await look( PAGE( 'background:#FCEBBE;' ) ) ).got.ground ), /^#FCEBBE$/i );
} );

test( 'MUST FAIL: the fields of a step are 14px apart, the one that shares its row with a button too, and a label\'s own inner gap is never that space', async () => {
	const { got, reads } = await look( PAGE() );
	assert.deepEqual( reads[ 'field-in-step' ].map( ( f ) => f.styles[ 'stack:gap' ] ), Array( 6 ).fill( '14px' ) );
	assert.equal( got.field.desktop.bottom, '14px' );
} );

test( 'MUST FAIL: the space between the option cards is read for the list and for each payment option, and a list with no border of its own draws no group line', async () => {
	const { got } = await look( PAGE() );
	assert.deepEqual( got.listGap, { desktop: '10px' } );
	assert.deepEqual( got.optionGap, { desktop: '10px' } );
	assert.equal( got.outline?.desktop?.style, 'none' );
} );

test( 'MUST FAIL: a field read in a stack that has no gap below it keeps 0; only a label read on its own takes its inner gap', () => {
	const styles = { 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'label:gap': '6px', 'stack:gap': '' };
	const bottom = ( s ) => [ primitive( 'margin', s )?.bottom, primitive( 'margin-bottom', s ) ].map( ( v ) => parseFloat( v ) || 0 );
	assert.deepEqual( bottom( { ...styles, 'stack:read': 'true' } ), [ 0, 0 ] );
	assert.deepEqual( bottom( { ...styles, 'stack:read': '' } ), [ 6, 6 ] );
} );

// WooCommerce places the quantity mark by its centre (moved half its own size out of the picture's corner). The draft's picture carries a
// 2px line, so its -8px is 6px outside the picture as drawn: the live picture draws the line itself, and the offset is measured from it.
test( 'MUST FAIL: the quantity mark\'s offsets are where its centre sits from the picture\'s corner as drawn, its line included', async () => {
	const { reads } = await look( PAGE() );
	const styles = reads[ 'item-quantity-badge' ][ 0 ].styles;
	assert.equal( styles.top, '-8px' );
	assert.equal( primitive( 'top', styles ), '5px' );
	assert.equal( primitive( 'right', styles ), '5px' );
	assert.equal( primitive( 'top', { ...styles, 'centre:top': '' } ), '-8px' );
} );

test( 'a mark on a picture with no line keeps its own offset plus half its size', async () => {
	const { reads } = await look( PAGE().replaceAll( 'border:2px solid #000;', '' ) );
	const styles = reads[ 'item-quantity-badge' ][ 0 ].styles;
	assert.equal( primitive( 'top', styles ), '3px' );
	assert.equal( primitive( 'right', styles ), '3px' );
} );
