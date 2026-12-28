// The example words inside a text box that shows its label (the checkout's email box): their colour is read where the draft
// states it, and left to the site where only the browser's own applies. Run: SGS_NO_SITE=1 node --test tests/part-look-field-placeholder.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const PAGE = ( css, boxes ) => `<!doctype html><style>${ css }</style><body><form><h2>Your details</h2>${ boxes }<button type="submit">Pay</button></form></body>`;
const BOX = ( label, attrs ) => `<label>${ label }<input type="text" ${ attrs }></label>`;
const ROWS = [ { attr_name: 'sgsFieldPlaceholderColour', attr_type: 'string', css_property: 'color', css_element: 'field-placeholder', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null } ];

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
async function words( css, boxes ) {
	await page.setContent( PAGE( css, boxes ) );
	const reads = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'field-placeholder' ], props: READ_PROPS, pages: { checkout: 'Checkout.html' }, pxTol: PX_TOL } );
	return reads[ 'field-placeholder' ] || [];
}
const EMAIL = BOX( 'Email', 'placeholder="you@example.com"' ) + BOX( 'Mobile', '' );

test( 'a stated colour of the example words is read and written', async () => {
	const found = await words( 'input::placeholder{color:#8A7666}', EMAIL );
	assert.equal( found.length, 1 );
	assert.equal( found[ 0 ].styles.color, 'rgb(138, 118, 102)' );
	const out = buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: [ 'sgsFieldPlaceholderColour' ], locators: { anchors: G.anchors, parts: G.parts }, reads: { 'field-placeholder': { 375: found, 768: found, 1440: found } } } );
	assert.match( String( Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) ).sgsFieldPlaceholderColour ), /138, ?118, ?102|8a7666/i );
} );
test( 'a colour the draft does not state is left to the site', async () => {
	const found = await words( 'input{color:#3a2a22}', EMAIL );
	assert.equal( found[ 0 ].styles.color, '' );
	const out = buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: [ 'sgsFieldPlaceholderColour' ], locators: { anchors: G.anchors, parts: G.parts }, reads: { 'field-placeholder': { 375: found, 768: found, 1440: found } } } );
	assert.deepEqual( out.writes.filter( ( w ) => 'sgsFieldPlaceholderColour' === w.attr && w.value ), [] );
} );
test( 'words standing where a label would be are the label, not example words', async () => {
	const found = await words( '::placeholder{color:#8A7666}', '<input type="text" aria-label="Email" placeholder="Email">' );
	assert.equal( found.length, 0 );
} );
