// R159 and R167 (checkout parts the framework database names that had no draft locator, data/part-locators.json `wc`):
//   item-quantity-badge  the count drawn on a line's picture (an absolutely placed number inside the line, 22px round on Mama's draft);
//   item-image-img       the picture itself, one per line;
//   summary-bar          the closed "Show order summary" bar a phone shows above the form: a button whose two spans are words and an
//                        amount, drawn before the fields, that is not the pay button;
//   item-qty-button      the minus and plus buttons of every line's stepper;
//   shipping-value       the delivery amount, between the first row and the Total.
// Planted pages carry the shapes of Mama's and Eye Care's drafts. Clone side (the written look on the site) unverified.
// Run: node tools/run-tests.mjs tests/part-locators-checkout-parts.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 375, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
const read = ( html, names ) => page.setContent( html ).then( () => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names, props: READ_PROPS, pages: { checkout: 'checkout.html' } } ) );
const IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
// A line as Mama's draft draws it: the runtime wraps each interpolated value in its own span, so the badge's number sits one level down.
const LINE = ( name, price, n ) => `<div style="display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center"><div style="position:relative;width:56px;height:56px;background:#F3F0EB"><img alt="" src="${ IMG }" style="width:56px;height:56px;display:block">${ null === n ? '' : `<span style="position:absolute;top:-8px;right:-8px;min-width:22px;height:22px;border-radius:99px;display:flex;align-items:center;justify-content:center;font-size:12px"><span class="sc-interp">${ n }</span></span>` }</div><div><div>${ name }</div><div style="font-size:12px">Pack of 4</div></div><b>${ price }</b></div>`;
const PAGE = ( lines, bar = '' ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:375px">${ bar }<aside style="padding:16px">${ lines }<div style="display:flex;justify-content:space-between"><span>Subtotal</span><span>£21.50</span></div><div style="display:flex;justify-content:space-between"><span>Total</span><span>£21.50</span></div></aside><form><input type="email" autocomplete="email" placeholder="Email"><button type="submit" style="display:flex;justify-content:space-between;width:100%"><span>Place order</span><span>£21.50</span></button></form></main></body>`;

test( 'item-quantity-badge finds each line\'s count badge at its size, and item-image-img the picture, one per line', async () => {
	const r = await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ) + LINE( 'Brownies', '£9.50', 1 ) ), [ 'item-quantity-badge', 'item-image-img' ] );
	assert.deepEqual( r[ 'item-quantity-badge' ].map( ( i ) => [ i.text, i.styles.height, i.styles.position ] ), [ [ '2', '22px', 'absolute' ], [ '1', '22px', 'absolute' ] ] );
	assert.deepEqual( r[ 'item-image-img' ].map( ( i ) => [ i.tag, i.styles.width ] ), [ [ 'img', '56px' ], [ 'img', '56px' ] ] );
} );

test( 'control: a line with no badge, and a count drawn in the flow (a stepper\'s number), find no badge', async () => {
	const none = await read( PAGE( LINE( 'Banana bread', '£12.00', null ) + LINE( 'Brownies', '£9.50', null ) ), [ 'item-quantity-badge' ] );
	assert.deepEqual( none[ 'item-quantity-badge' ] || [], [] );
	const stepper = LINE( 'Banana bread', '£12.00', null ).replace( 'Pack of 4</div>', 'Pack of 4</div><div><button>-</button><span>2</span><button>+</button></div>' );
	const flow = await read( PAGE( stepper + stepper ), [ 'item-quantity-badge' ] );
	assert.deepEqual( flow[ 'item-quantity-badge' ] || [], [] );
	const one = await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ) + LINE( 'Brownies', '£9.50', null ) ), [ 'item-quantity-badge' ] );
	assert.deepEqual( one[ 'item-quantity-badge' ].map( ( i ) => i.text ), [ '2' ], 'only the line that draws a badge' );
} );

const BAR = '<button type="button" style="display:flex;justify-content:space-between;width:100%;min-height:60px;border:2px solid #3A2A22;border-radius:20px;padding:0 18px"><span>Show order summary</span><span>£21.50</span></button>';

test( 'summary-bar finds the closed order-summary bar drawn above the form, by its shape and with no aria state', async () => {
	const r = await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ), BAR ), [ 'summary-bar' ] );
	assert.deepEqual( r[ 'summary-bar' ].map( ( i ) => [ i.tag, /^Show order summary/.test( i.text ), i.styles[ 'border-top-left-radius' ] ] ), [ [ 'button', true, '20px' ] ] );
	const expanded = await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ), BAR.replace( '<button ', '<button aria-expanded="false" aria-controls="items" ' ) ), [ 'summary-bar' ] );
	assert.equal( expanded[ 'summary-bar' ].length, 1, 'a bar that also carries aria-expanded is found the same' );
} );

test( 'control: the pay button (words and an amount, after the fields), a drawer Checkout link and a page with no bar are not the summary bar', async () => {
	assert.deepEqual( ( await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ) ), [ 'summary-bar' ] ) )[ 'summary-bar' ] || [], [], 'the pay button after the form is not the bar' );
	const drawer = '<div role="dialog" aria-modal="true" style="position:fixed;right:0;top:0;width:300px;background:#fff"><a href="checkout.html" style="display:block">Checkout £21.50</a></div>';
	assert.deepEqual( ( await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ) ) + drawer, [ 'summary-bar' ] ) )[ 'summary-bar' ] || [], [] );
	const wordsOnly = BAR.replace( '<span>£21.50</span>', '' );
	assert.deepEqual( ( await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ), wordsOnly ), [ 'summary-bar' ] ) )[ 'summary-bar' ] || [], [], 'a button with words and no amount' );
} );

// Mama's checkout draws the thumbnail as a CSS background on the 56px square (`bg: url(...)`), Eye Care's as an img: item-image-img is the
// picture either way, one per line.
const BG_LINE = ( name, price ) => `<div style="display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center"><div style="position:relative;width:56px;height:56px;border-radius:12px;background-image:url(${ IMG });background-size:cover"></div><div><div>${ name }</div><div style="font-size:12px">Pack of 4</div></div><b>${ price }</b></div>`;

test( 'item-image-img is the 56px square of a thumbnail drawn as a CSS background, one per line', async () => {
	const r = await read( PAGE( BG_LINE( 'Banana bread', '£12.00' ) + BG_LINE( 'Brownies', '£9.50' ) ), [ 'item-image-img' ] );
	assert.deepEqual( ( r[ 'item-image-img' ] || [] ).map( ( i ) => [ i.tag, i.styles.width, i.styles.height, i.styles[ 'border-top-left-radius' ] ] ), [ [ 'div', '56px', '56px', '12px' ], [ 'div', '56px', '56px', '12px' ] ] );
} );

test( 'control: an img thumbnail is still the img (not its square), and a line with no picture finds none', async () => {
	const img = await read( PAGE( LINE( 'Banana bread', '£12.00', 2 ) + LINE( 'Brownies', '£9.50', 1 ) ), [ 'item-image-img' ] );
	assert.deepEqual( img[ 'item-image-img' ].map( ( i ) => i.tag ), [ 'img', 'img' ] );
	const none = await read( PAGE( '<div style="display:grid;grid-template-columns:1fr auto;gap:12px"><div><div>Banana bread</div><div style="font-size:12px">Pack of 4</div></div><b>£12.00</b></div><div style="display:grid;grid-template-columns:1fr auto;gap:12px"><div><div>Brownies</div><div style="font-size:12px">Pack of 2</div></div><b>£9.50</b></div>' ), [ 'item-image-img' ] );
	assert.deepEqual( none[ 'item-image-img' ] || [], [] );
} );

const STEPPER = '<div><button style="width:42px">−</button><span>2</span><button style="width:42px">+</button></div>';
const withStepper = LINE( 'Banana bread', '£12.00', null ).replace( 'Pack of 4</div>', `Pack of 4</div>${ STEPPER }<button>Remove</button>` );

test( 'MUST FAIL: item-qty-button finds both buttons of every line\'s stepper, never the line\'s Remove button', async () => {
	const r = await read( PAGE( withStepper + withStepper ), [ 'item-qty-button' ] );
	assert.deepEqual( r[ 'item-qty-button' ].map( ( i ) => [ i.text, i.styles.width ] ), [ [ '−', '42px' ], [ '+', '42px' ], [ '−', '42px' ], [ '+', '42px' ] ] );
	const none = await read( PAGE( LINE( 'Banana bread', '£12.00', null ) + LINE( 'Brownies', '£9.50', null ) ), [ 'item-qty-button' ] );
	assert.deepEqual( none[ 'item-qty-button' ] || [], [], 'a basket with no stepper has none' );
} );

const ROW = ( label, value, style = '' ) => `<div style="display:flex;justify-content:space-between"><span>${ label }</span><b style="${ style }">${ value }</b></div>`;
const summary = ( rows ) => `<!doctype html><body><main><aside>${ LINE( 'Banana bread', '£12.00', null ) }${ LINE( 'Brownies', '£9.50', null ) }${ rows }</aside><form><input type="email"><button type="submit">Pay £25.45</button></form></main></body>`;

test( 'MUST FAIL: shipping-value finds the delivery amount, and a summary with no delivery row has none', async () => {
	const r = await read( summary( ROW( 'Subtotal', '£21.50' ) + ROW( 'Delivery', '£3.95', 'font-weight:700;font-size:17px' ) + ROW( 'Total', '£25.45', 'font-size:30px' ) ), [ 'shipping-value' ] );
	assert.deepEqual( r[ 'shipping-value' ].map( ( i ) => [ i.text, i.styles[ 'font-size' ] ] ), [ [ '£3.95', '17px' ] ] );
	const two = await read( summary( ROW( 'Subtotal', '£21.50' ) + ROW( 'Total', '£21.50' ) ), [ 'shipping-value' ] );
	assert.deepEqual( two[ 'shipping-value' ] || [], [] );
} );
