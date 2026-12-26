// The checkout parts whose live markup nests boxes the draft does not draw (the summary's title row, lines and rows), the space above the
// Pay button, a button laid apart, a delivery price drawn as a word, and the chosen delivery card of a draft that marks it by its look
// alone. Two planted checkouts, read through the `wc` locators: one whose summary has boxes of its own and whose Pay button stands in the
// last step (an optician's), one whose summary and form hold everything directly (a bakery's).
// Run: SGS_NO_SITE=1 node --test tests/part-look-checkout-summary.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, readPart, READ_PROPS } from '../lib/fill-part-look.mjs';
import { longhandDrafts, resolveRow } from '../lib/part-look-resolve.mjs';
import { chosenBefore, readChoose } from '../lib/part-look-choose.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const SPEC = { anchors: G.anchors, parts: G.parts, probe: G.probe };
const INPUT = ( attrs ) => `<input type="text" ${ attrs } style="height:48px;box-sizing:border-box;border:1px solid #ccc">`;
const CARD = ( name, on ) => `<button type="button" class="card" style="display:block;padding:18px 20px;min-height:80px;border:1px solid ${ on ? '#141414' : '#ddd' };background:${ on ? '#f3f0eb' : '#fff' }"><span style="display:flex;justify-content:space-between"><span>${ name }</span><span style="font-weight:500">Free</span></span><span style="display:block;margin-top:4px">In a few days.</span></button>`;
const LINE = ( name, price ) => `<div style="display:grid;grid-template-columns:72px 1fr auto;gap:14px"><div style="width:72px;height:72px;background-image:linear-gradient(#000,#fff)"></div><div><div>${ name }</div><div>Size M</div></div><div>${ price }</div></div>`;
const ROW = ( words, price, style = '' ) => `<div style="display:flex;justify-content:space-between;${ style }"><span>${ words }</span><span>${ price }</span></div>`;

const OPTICIAN = `<!doctype html><body style="margin:0;font:16px sans-serif"><main><div style="display:grid;grid-template-columns:648px 400px;gap:48px"><div style="display:flex;flex-direction:column;gap:40px">
<section><h2 style="margin:0 0 16px"><span>1</span>Contact</h2><div style="display:grid;gap:8px">${ INPUT( 'autocomplete="email" placeholder="Email"' ) }${ INPUT( 'autocomplete="tel" placeholder="Phone"' ) }</div></section>
<section><h2 style="margin:0 0 16px"><span>2</span>Delivery</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${ CARD( 'Post it to me', true ) }${ CARD( 'Collect in person', false ) }</div><div style="display:grid;gap:8px">${ INPUT( 'placeholder="Address"' ) }${ INPUT( 'placeholder="City"' ) }</div></section>
<section><h2 style="margin:0 0 16px"><span>3</span>Payment</h2><div style="display:grid;gap:8px">${ INPUT( 'inputmode="numeric" placeholder="Card number"' ) }</div>
<button type="button" id="pay" style="display:flex;justify-content:space-between;width:100%;height:56px;margin:22px 0 0;padding:0 22px;background:#141414;color:#fff"><span>Pay now</span><span>£428</span></button><p style="margin:12px 0 0">Secure payment, held under UK law.</p></section></div>
<aside style="padding:24px;border:1px solid #ddd;background:#fff"><div style="display:flex;justify-content:space-between;margin:0 0 16px"><span style="text-transform:uppercase">Your bag</span><a href="#" style="border-bottom:1px solid #ccc;font-size:12px">Edit</a></div>
<div style="display:flex;flex-direction:column;gap:14px">${ LINE( 'Aviator', '£139' ) }${ LINE( 'Oversized', '£289' ) }</div>
<div style="display:flex;flex-direction:column;gap:8px;padding:14px 0 0;border-top:1px solid #ddd">${ ROW( 'Subtotal', '£428' ) }${ ROW( 'Gift box', '£4' ) }${ ROW( 'Total', '£432', 'margin:4px 0 0;' ) }</div></aside></div></main>
<script>document.querySelectorAll( '.card' ).forEach( ( b ) => b.addEventListener( 'click', () => document.querySelectorAll( '.card' ).forEach( ( o ) => { o.style.borderColor = o === b ? '#141414' : '#ddd'; o.style.background = o === b ? '#f3f0eb' : '#fff'; } ) ) );</script></body>`;

const BAKERY = `<!doctype html><body style="margin:0;font:16px sans-serif"><main><div style="display:grid;grid-template-columns:643px 477px;gap:40px"><form style="display:flex;flex-direction:column;gap:22px">
<fieldset style="margin:0;border:2px solid #000"><legend>Your details</legend>${ INPUT( 'autocomplete="email"' ) }</fieldset><fieldset style="margin:0;border:2px solid #000"><legend>Payment</legend>${ INPUT( 'autocomplete="cc-number"' ) }</fieldset>
<button type="submit" style="width:100%;height:66px;background:#f9cf6e">Pay <span>£30.45</span></button><div>By placing your order you agree to our <a href="Help.html">terms</a>.</div></form>
<aside style="display:flex;flex-direction:column;gap:14px;padding:24px;border:2px solid #000;background:#f9d5d3"><div style="font-size:24px">Your order</div>${ LINE( 'Zookies', '£21.50' ) }${ LINE( 'Trio', '£5.00' ) }
${ ROW( 'Subtotal', '£26.50', 'padding:12px 0 0;border-top:2px dashed #000;' ) }${ ROW( 'Delivery', '£3.95' ) }${ ROW( 'Total', '£30.45', 'padding:12px 0 0;' ) }</aside></div></main></body>`;

const row = ( attr_name, css_property, css_element, attr_type = 'object' ) => ( { attr_name, attr_type, css_property, css_element, css_state: null, css_tier: null, is_responsive: 'object' === attr_type ? 1 : 0, tier_shape: 'object' === attr_type ? 'tier_object' : null, enum_values: null, inspector_control_type: null } );
const ROWS = [
	row( 'card', 'padding', 'summary' ), row( 'wallet', 'margin', 'express-rule' ), row( 'wrap', 'padding', 'cart-items-wrap' ), row( 'inner', 'padding', 'summary-inner' ), row( 'rows', 'padding', 'summary-rows' ), row( 'titleRow', 'margin', 'summary-title-box' ), row( 'titleFlex', 'margin', 'summary-title-flex' ), row( 'titleText', 'margin', 'summary-title-text' ),
	row( 'itemPad', 'padding', 'totals-item' ), row( 'coupon', 'padding', 'coupon-panel' ), row( 'itemGap', 'margin', 'totals-item' ), row( 'actions', 'margin', 'actions' ), row( 'terms', 'margin', 'terms' ), row( 'payment', 'margin', 'payment-method' ), row( 'label', 'width', 'place-order-label' ), row( 'free', 'text-transform', 'shipping-free', 'string' ), row( 'edit', 'font-size', 'summary-edit', 'number' ), row( 'tick', 'align-items', 'create-account-row' ),
];

let browser;
let page;
before( async () => {
	browser = await ( await loadChromium() ).chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
const read = () => page.evaluate( findPartsInPage, { spec: SPEC, names: Object.keys( G.parts ), props: READ_PROPS, pages: { checkout: 'Checkout.html', cart: 'Bag.html' }, pxTol: PX_TOL } );
async function look( html ) {
	await page.setContent( html );
	const reads = await read();
	const byWidth = Object.fromEntries( Object.entries( reads ).map( ( [ part, list ] ) => [ part, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) ) ] ) );
	const out = buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: ROWS.map( ( r ) => r.attr_name ), locators: { anchors: G.anchors, parts: G.parts }, reads: byWidth } );
	return { reads, out, got: Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
}
const box = ( top, right, bottom, left ) => ( { desktop: { top: `${ top }px`, right: `${ right }px`, bottom: `${ bottom }px`, left: `${ left }px` } } );

test( 'MUST FAIL: a summary with boxes of its own gives each box its padding and its title row the space below it, written once', async () => {
	const { got } = await look( OPTICIAN );
	assert.deepEqual( got.titleRow, box( 0, 0, 16, 0 ) );
	assert.deepEqual( got.titleFlex, box( 0, 0, 16, 0 ) );
	assert.equal( got.titleText?.desktop?.bottom ?? '0px', '0px' );
	assert.deepEqual( got.rows, box( 14, 0, 0, 0 ) );
	assert.deepEqual( got.inner, box( 0, 0, 0, 0 ) );
	assert.equal( got.itemGap.desktop.bottom, '8px' );
} );

test( 'MUST FAIL: a summary that holds its title, lines and rows directly pads none of the live boxes inside it, and its own gap is the space below the title and between the rows', async () => {
	const { got } = await look( BAKERY );
	assert.deepEqual( got.card, box( 24, 24, 24, 24 ) );
	for ( const k of [ 'wrap', 'inner', 'rows' ] ) {
		assert.deepEqual( got[ k ], box( 0, 0, 0, 0 ), k );
	}
	assert.equal( got.titleRow.desktop.bottom, '14px' );
	assert.equal( got.itemGap.desktop.bottom, '14px' );
} );

test( 'MUST FAIL: rows that agree on three sides write those three and report the fourth; copies that agree on none write nothing', async () => {
	const { got, out } = await look( BAKERY );
	assert.deepEqual( got.itemPad, { desktop: { right: '0px', bottom: '0px', left: '0px' } } );
	assert.deepEqual( out.conflicts.find( ( c ) => 'itemPad' === c.attr ).conflicts[ 0 ].sides, [ 'top' ] );
	const at = ( n ) => ( { key: String( n ), styles: Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `margin-${ s }`, `${ n }px` ] ) ) } );
	assert.equal( readPart( 'margin', { 1440: [ at( 1 ), at( 9 ) ] }, ROWS[ 0 ] ).perWidth[ 1440 ], undefined );
	assert.deepEqual( longhandDrafts( { family: 'box', property: 'padding', plain: { right: 0, left: 4 }, styles: {} } ), { 'padding-right': '0px', 'padding-left': '4px' } );
} );

test( 'MUST FAIL: the discount row of a draft that draws none lines up with the summary\'s rows; a draft that draws one gives its own', async () => {
	assert.deepEqual( ( await look( OPTICIAN ) ).got.coupon, { desktop: { right: '0px', left: '0px' } } );
	const drawn = BAKERY.replace( ROW( 'Subtotal', '£26.50', 'padding:12px 0 0;border-top:2px dashed #000;' ), `<div style="display:flex;gap:8px;padding:0 6px"><input type="text" placeholder="Discount code"><button type="button">Apply</button></div>${ ROW( 'Subtotal', '£26.50' ) }` );
	assert.deepEqual( ( await look( drawn ) ).got.coupon, box( 0, 6, 0, 6 ) );
} );

test( 'MUST FAIL: the space above the Pay button and above the words after it is the form\'s gap, or their own margin in a step', async () => {
	const bakery = ( await look( BAKERY ) ).got;
	assert.equal( bakery.actions.desktop.top, '22px' );
	assert.equal( bakery.terms.desktop.top, '22px' );
	const optician = ( await look( OPTICIAN ) ).got;
	assert.equal( optician.actions.desktop.top, '22px' );
	assert.equal( optician.terms.desktop.top, '12px' );
	assert.equal( optician.payment?.desktop?.bottom ?? '0px', '0px', 'the last step has nothing below it' );
	assert.equal( bakery.payment.desktop.bottom !== '0px', true, 'a payment step the form goes on after keeps the gap' );
} );

test( 'MUST FAIL: a button that lays its words and price apart gives its label the whole row; one that runs them together does not', async () => {
	assert.deepEqual( ( await look( OPTICIAN ) ).got.label, { desktop: '100%' } );
	assert.equal( ( await look( BAKERY ) ).got.label, undefined );
	const centred = OPTICIAN.replace( 'display:flex;justify-content:space-between;width:100%;height:56px', 'display:flex;justify-content:center;width:100%;height:56px' );
	assert.equal( ( await look( centred ) ).got.label, undefined, 'words and price side by side in the middle' );
} );

test( 'MUST FAIL: a delivery price drawn as a word is the free price, its capitals left as typed, and the Edit link beside the bag heading is found by its place', async () => {
	const { got, reads } = await look( OPTICIAN );
	assert.deepEqual( reads[ 'shipping-free' ].map( ( e ) => e.text ), [ 'Free', 'Free' ] );
	assert.equal( got.free, 'none' );
	assert.deepEqual( reads[ 'summary-edit' ].map( ( e ) => e.text ), [ 'Edit' ] );
	assert.equal( got.edit, 12 );
	assert.equal( ( await look( BAKERY ) ).reads[ 'summary-edit' ].length, 0 );
} );

test( 'MUST FAIL: the chosen delivery card of a draft that marks it by its look alone is told by pressing the other', async () => {
	await page.setContent( OPTICIAN );
	const found = await read();
	assert.equal( found[ 'option-chosen' ].length, 0 );
	assert.equal( await readChoose( { page, found, spec: SPEC, pages: {}, settleMs: 50 } ), 0 );
	assert.equal( found[ 'option-chosen' ][ 0 ].key, found.option[ 0 ].key );
	assert.equal( found[ 'option-chosen' ][ 0 ].styles[ 'background-color' ], 'rgb(243, 240, 235)', 'the look the page first showed' );
} );

test( 'negative control: cards that all look alike, and cards no press changes, name no chosen card', async () => {
	for ( const html of [ OPTICIAN.replace( CARD( 'Post it to me', true ), CARD( 'Post it to me', false ) ), OPTICIAN.replace( /<script>.*<\/script>/s, '' ) ] ) {
		await page.setContent( html );
		const found = await read();
		assert.equal( found.option.length, 2 );
		assert.equal( await readChoose( { page, found, spec: SPEC, pages: {}, settleMs: 50 } ), -1 );
		assert.equal( found[ 'option-chosen' ].length, 0 );
	}
	// Pressing the chosen card again changes nothing, and a press that changes two others names neither.
	assert.equal( chosenBefore( [ 'on', 'off' ], [ 'on', 'off' ], 0 ), -1 );
	assert.equal( chosenBefore( [ 'on', 'off' ], [ 'x', 'y' ], 1 ), -1, 'the pressed card took no look another gave up' );
	assert.equal( chosenBefore( [ 'on', 'off', 'x' ], [ 'off', 'on', 'y' ], 1 ), -1 );
	assert.equal( chosenBefore( [ 'on', 'off', 'off' ], [ 'off', 'off', 'on' ], 2 ), 0 );
} );

test( 'MUST FAIL: a space the block gives some copies and not others is compared with no default, so the draft\'s 0 is asked for', () => {
	const asked = [];
	const resolver = { cal: { settings: { field: { slot: 'wrapper' } }, elements: { wrapper: { 1440: { 'margin-top': '0px' } } } }, placement: () => ( { slots: [ 'wrapper' ] } ), log: [], resolve: ( o ) => ( asked.push( o.baseline( 'wrapper', 1440 ) ), { status: 'equal' } ) };
	const styles = ( varies ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { 'keep:varies': varies } ] ) );
	const ask = ( varies ) => resolveRow( { resolver, row: row( 'field', 'margin', 'field-in-step' ), family: 'box', plainAt: { 1440: { top: 0 } }, stylesAt: styles( varies ) } );
	ask( 'margin' );
	ask( '' );
	assert.deepEqual( asked, [ undefined, '0px' ], 'any other part is compared with the block\'s default' );
	assert.deepEqual( G.parts[ 'field-in-step' ].varies, [ 'margin' ] );
	assert.equal( G.probe, 'choose' );
} );

test( 'MUST FAIL: the discount row of a draft that draws none takes the side room of the summary rows alone, never their room above or below', async () => {
	for ( const html of [ OPTICIAN, BAKERY ] ) {
		const { got } = await look( html );
		assert.deepEqual( got.coupon, { desktop: { right: '0px', left: '0px' } } );
	}
} );

test( 'MUST FAIL: the divider that closes the wallet group takes the gap below the group, and the drop of the next box\'s line', async () => {
	const walletDraft = ( next ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><form style="display:flex;flex-direction:column;gap:22px;width:600px">
<div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><button type="button">Apple Pay</button><button type="button">Google Pay</button><button type="button">PayPal</button></div>
<div style="display:flex;gap:12px;margin-top:18px"><span style="flex:1;border-top:2px dashed #000"></span>or pay by card<span style="flex:1;border-top:2px dashed #000"></span></div></div>${ next }</form></main></body>`;
	const plain = await look( walletDraft( `<section><h2>Contact</h2>${ INPUT( 'autocomplete="email"' ) }</section>` ) );
	assert.equal( plain.got.wallet?.desktop?.bottom, '22px' );
	const cut = await look( walletDraft( `<fieldset style="margin:0;border:2px solid #000"><legend style="font-size:22px;line-height:29px">Your details</legend>${ INPUT( 'autocomplete="email"' ) }</fieldset>` ) );
	assert.ok( parseFloat( cut.got.wallet?.desktop?.bottom ) > 30, cut.got.wallet?.desktop?.bottom );
} );

test( 'MUST FAIL: a tick box the draft centres against its words and the line under them is centred, not left at the top', async () => {
	const { got } = await look( `<!doctype html><body style="margin:0;font:16px sans-serif"><main><form><label style="display:flex;align-items:center;gap:12px;min-height:52px"><input type="checkbox" style="width:24px;height:24px"><span style="display:flex;flex-direction:column"><span>Create an account</span><span style="font-size:14px">Reorder next time.</span></span></label></form></main></body>` );
	assert.equal( got.tick?.desktop, 'center' );
} );
