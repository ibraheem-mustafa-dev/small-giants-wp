// The shop look finder (lib/fill-part-look-page.mjs with data/part-locators.json) locates each part of a planted draft by structure
// (input type, role, autocomplete token, tag, position, repeated siblings, the kind of text an element holds) and never by wording.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-finder.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const PAGES = { cart: 'Basket.html', checkout: 'Checkout.html', account: 'Account.html', signin: 'SignIn.html' };
const LINE = ( name, variant, price ) => `<div class="l"><div style="width:56px;height:56px;background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)"></div><div><span>${ name }</span><span>${ variant }</span></div><div><span>${ price }</span></div></div>`;

const PAGE = `<!doctype html><body style="margin:0;font:16px sans-serif">
<header><button><svg width="10" height="10"></svg><span>Basket</span><span>2</span></button></header>
<main style="display:flex;gap:20px">
<form style="width:600px">
	<fieldset><legend>Your details</legend>
		<label>Email<input type="email" autocomplete="email"></label>
		<label>Phone<input type="tel" autocomplete="tel"></label>
		<input type="text" style="display:none">
	</fieldset>
	<fieldset><legend>Delivery</legend>
		<button type="button" style="display:flex"><span style="width:20px;height:20px;display:block"></span><span><b>Tracked 48</b></span><b>£3.95</b></button>
		<button type="button" style="display:flex"><span style="width:20px;height:20px;display:block"></span><span><b>Tracked 24</b></span><b>£5.45</b></button>
	</fieldset>
	<div>Name</div>
	<button type="submit">Pay</button>
</form>
<aside style="width:400px">
	${ LINE( 'Item A', 'Large', '£10.00' ) }${ LINE( 'Item B', 'Small', '£5.00' ) }
	<div><span>Subtotal</span><b>£15.00</b></div>
	<div><span>Total</span><b>£15.00</b></div>
</aside>
</main>
<div style="position:fixed;right:0;top:0;width:300px;height:300px"><div><span>Basket</span><span>£15.00</span></div><a href="Checkout.html">Go</a></div>
</body>`;

// One browser and one page for the whole file: a launch or a new context per test is what makes the suite slow on a loaded machine.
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

async function locate( html, group = 'wc', pages = PAGES ) {
	await page.setContent( html );
	const g = LOCATORS.groups[ group ];
	return page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: Object.keys( g.parts ), props: READ_PROPS, pages } );
}

const tags = ( list = [] ) => list.map( ( i ) => i.tag );

test( 'fields are found by input type and given their label and wrapper', async () => {
	const r = await locate( PAGE );
	assert.deepEqual( tags( r[ 'field-input' ] ), [ 'input', 'input' ] );
	assert.deepEqual( tags( r[ 'field-label' ] ), [ 'label', 'label' ] );
	assert.equal( r[ 'field-wrap' ].length, 2 );
} );

test( 'negative control: a field found by wording alone is not paired', async () => {
	const r = await locate( PAGE.replace( /<input[^>]*>/g, '<span>Email</span>' ) );
	assert.deepEqual( r[ 'field-input' ], [] );
	assert.deepEqual( r[ 'field-label' ], [] );
} );

test( 'step titles are the legends, and a heading-looking div is not one', async () => {
	const r = await locate( PAGE );
	assert.deepEqual( r[ 'step-title' ].map( ( i ) => i.tag ), [ 'legend', 'legend' ] );
	const none = await locate( PAGE.replace( /<legend>/g, '<div>' ).replace( /<\/legend>/g, '</div>' ) );
	assert.deepEqual( none[ 'step-title' ], [] );
} );

test( 'the summary card is the smallest box holding the totals and the order lines, and the fixed basket panel is outside the page', async () => {
	const r = await locate( PAGE );
	assert.equal( r.summary.length, 1 );
	assert.equal( r.summary[ 0 ].tag, 'aside' );
	assert.equal( r[ 'total-value' ].length, 1 );
	assert.equal( r[ 'total-value' ][ 0 ].text, '£15.00' );
	assert.equal( r[ 'summary-row-label' ].length, 1 );
	assert.equal( r[ 'summary-row-label' ][ 0 ].text, 'Subtotal' );
} );

test( 'an input the draft does not show is not a field', async () => {
	const r = await locate( PAGE );
	assert.equal( r[ 'field-input' ].length, 2 );
} );

test( 'a sentence that mentions an amount is words, so it is not a totals row', async () => {
	const r = await locate( PAGE.replace( '<b>£15.00</b></div>\n\t<div><span>Total', '<b>Spend £5 more today</b></div>\n\t<div><span>Total' ) );
	assert.deepEqual( r[ 'summary-row-label' ], [] );
	assert.equal( r[ 'total-label' ].length, 1 );
} );

test( 'order lines give one name, variant and price element each, in line order', async () => {
	const r = await locate( PAGE );
	assert.deepEqual( r[ 'line-item-name' ].map( ( i ) => i.text ), [ 'Item A', 'Item B' ] );
	assert.deepEqual( r[ 'line-item-variant' ].map( ( i ) => i.text ), [ 'Large', 'Small' ] );
	assert.deepEqual( r[ 'line-item-price' ].map( ( i ) => i.text ), [ '£10.00', '£5.00' ] );
	assert.equal( r[ 'line-item-image' ].length, 2 );
} );

test( 'radio cards need a currency amount and a small square mark', async () => {
	const r = await locate( PAGE );
	assert.equal( r.option.length, 2 );
	const bare = await locate( PAGE.replace( /<span style="width:20px;height:20px;display:block"><\/span>/g, '' ) );
	assert.deepEqual( bare.option, [] );
} );

test( 'the place order button is the last submit button, and the header basket is read from the header scope only', async () => {
	const r = await locate( PAGE );
	assert.equal( r[ 'primary-button' ][ 0 ].text, 'Pay' );
	const d = await locate( PAGE, 'drawer' );
	assert.equal( d.panel.length, 1 );
	assert.equal( d.trigger.length, 1 );
	assert.equal( d.badge[ 0 ].text, '2' );
} );

test( 'a link-to-a-page locator needs the page role: without it nothing matches', async () => {
	const withRole = await locate( PAGE, 'drawer' );
	assert.equal( withRole.checkout.length, 1 );
	const without = await locate( PAGE, 'drawer', {} );
	assert.deepEqual( without.panel, [] );
	assert.deepEqual( without.checkout, [] );
} );

test( 'a link to a different page than the role names does not count', async () => {
	const other = await locate( PAGE, 'drawer', { ...PAGES, checkout: 'Other.html' } );
	assert.deepEqual( other.panel, [] );
} );

test( 'a page element never counts the totals and checkout link of a fixed panel it wraps', async () => {
	const wrapped = '<!doctype html><body><div><header><button>Menu</button></header><div style="position:fixed;right:0;top:0;width:300px;height:300px"><div><span>Subtotal</span><b>£15.00</b></div><a href="Checkout.html">Go</a></div></div><main><label>Email<input type="email"></label></main></body>';
	const r = await locate( wrapped );
	assert.deepEqual( r.summary, [] );
	assert.deepEqual( r[ 'primary-button' ], [] );
} );

test( 'a part restricted to one block (the checkbox parts) carries that restriction in the data', () => {
	assert.deepEqual( LOCATORS.groups.wc.parts[ 'checkbox-input' ].blocks, [ 'woocommerce/checkout' ] );
} );

// ---- parts the draft may not draw (Task 4 follow-up) ----------------------------------------------------------------------

const LINES = ( extra = '' ) => `${ LINE( 'Item A', 'Large', '£10.00' ) }${ extra }${ LINE( 'Item B', 'Small', '£5.00' ) }`;
const wrapLines = ( before, lines = LINES() ) => `<!doctype html><body style="margin:0"><main style="width:700px"><div>${ before }${ lines }</div></main></body>`;

test( 'a row of column labels above the lines is the table header; a progress banner above them is not', async () => {
	const labels = await locate( wrapLines( '<div style="display:flex"><span>Product</span><span>Total</span></div>' ) );
	assert.equal( labels[ 'line-item-header' ].length, 1 );
	const banner = await locate( wrapLines( '<div><div><span>Add more for free delivery</span></div><div style="height:8px"><div style="height:8px;width:30%"></div></div></div>' ) );
	assert.deepEqual( banner[ 'line-item-header' ], [] );
	const none = await locate( wrapLines( '' ) );
	assert.deepEqual( none[ 'line-item-header' ], [] );
} );

test( 'the unit price is a second amount in a line beside the line total', async () => {
	const withUnit = wrapLines( '', LINE( 'Item A', 'Large', '£10.00' ).replace( '<span>£10.00</span>', '<span>£10.00</span><span>£5.00 each</span>' ).replace( '£5.00 each', '£5.00' ) + LINE( 'Item B', 'Small', '£5.00' ) );
	const r = await locate( withUnit );
	assert.equal( r[ 'line-item-unit-price' ].length, 1 );
	assert.deepEqual( ( await locate( wrapLines( '' ) ) )[ 'line-item-unit-price' ], [] );
} );

test( 'a rule between lines is found (a line with a top border, an hr); a boxed card is no rule, so its cell is the row itself', async () => {
	const ruled = await locate( wrapLines( '', LINES().replace( /<div class="l">/g, '<div class="l"><div style="border-top:1px solid #000;height:1px"></div>' ) ) );
	assert.equal( ruled[ 'line-item-cell' ].length, 2 );
	const hr = await locate( wrapLines( '', LINES( '<hr style="width:600px">' ) ) );
	assert.ok( hr[ 'line-item-cell' ].some( ( i ) => 'hr' === i.tag ) );
	const boxed = await locate( wrapLines( '', LINES().replace( /<div class="l">/g, '<div class="l" style="border:2px solid #000">' ) ) );
	assert.ok( boxed[ 'line-item-cell' ].length > 0 && boxed[ 'line-item-cell' ].every( ( i ) => 'hr' !== i.tag && i.styles[ 'border-top-width' ] === '2px' ), 'the boxed row is the cell, not a rule' );
} );

test( 'the wallet buttons are repeated word buttons outside a step, and the rule after them has an empty strip each side', async () => {
	const html = '<!doctype html><body style="margin:0"><main><form style="width:600px"><div><div><button type="button">Apple Pay</button><button type="button">Google Pay</button></div><div>or pay by card<span style="display:block;height:2px"></span><span style="display:block;height:2px"></span></div></div><fieldset><legend>Details</legend><button type="button">One</button><button type="button">Two</button></fieldset></form></main></body>';
	const r = await locate( html );
	assert.equal( r[ 'express-buttons' ].length, 1 );
	assert.equal( r[ 'express-buttons' ][ 0 ].text, 'Apple PayGoogle Pay' );
	assert.equal( r[ 'express-rule' ].length, 1 );
	assert.equal( r[ 'express-divider-line' ].length, 2 );
	const none = await locate( html.replace( /<div><div><button[^]*?<\/div><div>or pay[^]*?<\/div><\/div>/, '' ) );
	assert.deepEqual( none[ 'express-buttons' ], [] );
} );

test( 'terms follow the place order button and carry a link; the disclosure button of a coupon panel is a control with aria-expanded', async () => {
	const html = '<!doctype html><body><main><form><button type="submit">Pay</button><div>By ordering you agree to <a href="t.html">terms</a>.</div></form><aside><div><span>Subtotal</span><b>£5.00</b></div><div><span>Total</span><b>£5.00</b></div>' + LINES() + '<button aria-expanded="false">Add a coupon</button></aside></main></body>';
	const r = await locate( html );
	assert.equal( r.terms.length, 1 );
	assert.equal( r[ 'coupon-label' ].length, 1 );
	const without = await locate( html.replace( ' aria-expanded="false"', '' ) );
	assert.deepEqual( without[ 'coupon-label' ], [] );
} );

// ---- the product page and the shop listing ----------------------------------------------------------------------------------

async function locateIn( html, group, extra = {} ) {
	await page.setContent( html );
	const g = LOCATORS.groups[ group ];
	return page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts, ...extra }, names: Object.keys( g.parts ), props: READ_PROPS, pages: {} } );
}

const CARD = ( title, tag, desc, price, note, cta ) => `<div class="w"><div class="c" style="width:300px;border:2px solid #000"><a href="p.html" style="display:block;width:280px;height:280px;background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)"><span class="tg"><span>${ tag }</span></span></a><div><a href="p.html"><span>${ title }</span></a><p><span>${ desc }</span></p><div class="pr"><span><span>${ price }</span></span><span><span>${ note }</span></span></div><button type="button"><span>${ cta }</span></button></div></div></div>`;
const SHOP = ( ...cards ) => `<!doctype html><body style="margin:0"><main><section>${ cards.join( '' ) }</section></main></body>`;

test( 'a shop card is the smallest box holding a square picture link, an amount and a button, and its parts are found by structure', async () => {
	const r = await locateIn( SHOP( CARD( 'Trio', 'New', 'Three cookies', 'from £9.50', '£1.19 each', 'Add to basket' ), CARD( 'Box', 'Gift', 'A gift box', '£15', 'boxed', 'Build your box' ) ), 'productcard' );
	assert.equal( r.wrapper.length, 2 );
	assert.deepEqual( r.title.map( ( i ) => i.text ), [ 'Trio', 'Box' ] );
	assert.deepEqual( r.tag.map( ( i ) => i.text ), [ 'New', 'Gift' ] );
	assert.deepEqual( r.price.map( ( i ) => i.text ), [ 'from £9.50', '£15' ] );
	assert.deepEqual( r[ 'price-note' ].map( ( i ) => i.text ), [ '£1.19 each', 'boxed' ] );
	assert.deepEqual( r.cta.map( ( i ) => i.text ), [ 'Add to basket', 'Build your box' ] );
	assert.deepEqual( r.cta2, [] );
	assert.deepEqual( r.cardPicker, [] );
} );

test( 'negative control: a block with no button, or no amount, is not a card', async () => {
	const noButton = await locateIn( SHOP( CARD( 'Trio', 'New', 'x', '£5', 'n', 'Go' ).replace( /<button[^]*?<\/button>/, '' ) ), 'productcard' );
	assert.deepEqual( noButton.wrapper, [] );
	const noAmount = await locateIn( SHOP( CARD( 'Trio', 'New', 'x', 'free', 'n', 'Go' ) ), 'productcard' );
	assert.deepEqual( noAmount.wrapper, [] );
} );

test( 'repeated option buttons inside a card are a picker the card draws', async () => {
	const withPills = SHOP( CARD( 'Trio', 'New', 'x', '£5', 'n', 'Go' ).replace( '<button type="button"><span>Go</span></button>', '<button type="button">Small</button><button type="button">Large</button><button type="button"><span>Go</span></button>' ) );
	assert.deepEqual( ( await locateIn( withPills, 'productcard' ) ).cardPicker.map( ( i ) => i.text ), [ 'Small', 'Large' ] );
} );

const BUY = ( inner ) => `<!doctype html><body style="margin:0"><main><div data-sc-name="Root"><div style="width:600px">${ inner }</div></div></main></body>`;

test( 'a part the client\'s shop parts record names is the element with that template key in the page\'s own component', async () => {
	const html = BUY( '<button data-dc-tpl="108" type="button">Add to basket · £5</button><div data-sc-name="SiteHeader"><button data-dc-tpl="108" type="button">Other</button></div>' );
	const extra = { shopParts: { 'buybox-add-to-basket': [ { dc: 'Product', tpl: '108' } ] }, rootName: 'Product' };
	const r = await locateIn( html, 'buybox', extra );
	assert.deepEqual( r[ 'add-to-cart' ].map( ( i ) => i.text ), [ 'Add to basket · £5' ] );
	const other = await locateIn( html, 'buybox', { ...extra, shopParts: { 'buybox-add-to-basket': [ { dc: 'Product', tpl: '999' } ] } } );
	assert.deepEqual( other[ 'add-to-cart' ], [] );
} );

test( 'the gallery frame is the square before the thumbnail strip, and the strip is the parent of repeated empty square buttons', async () => {
	const thumb = '<button type="button" style="display:block;width:80px;height:80px" aria-label="Photo"></button>';
	const html = BUY( `<div><div style="width:500px;height:500px"><span><span>Build your own</span></span></div><div style="display:flex">${ thumb }${ thumb }${ thumb }</div></div>` );
	const r = await locateIn( html, 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.equal( r[ 'gallery-thumb' ].length, 3 );
	assert.equal( r.thumbs.length, 1 );
	assert.equal( r[ 'main-photo-frame' ].length, 1 );
	assert.equal( r[ 'gallery-sticker' ][ 0 ].text, 'Build your own' );
	const none = await locateIn( BUY( '<div><div style="width:500px;height:500px"></div></div>' ), 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( none[ 'main-photo-frame' ], [] );
} );

test( 'a picker\'s label is the element before the group of repeated option buttons', async () => {
	const pill = ( t ) => `<button type="button">${ t }</button>`;
	const html = BUY( `<div><div>1 · How many</div><div>${ pill( 'Eight' ) }${ pill( 'Twenty' ) }</div></div>` );
	const r = await locateIn( html, 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( r[ 'picker-label-text' ].map( ( i ) => i.text ), [ '1 · How many' ] );
} );

test( 'MUST FAIL: where the shop parts record names the option buttons, captioned gallery thumbnails are not option buttons and the picker\'s label is the picker\'s', async () => {
	const pill = ( t ) => `<button data-dc-tpl="7" type="button">${ t }</button>`;
	const thumb = ( t ) => `<button type="button" style="display:block;width:80px"><span style="display:block;width:80px;height:80px"></span><span>${ t }</span></button>`;
	const html = BUY( `<div><div>Photos</div><div style="display:flex">${ thumb( 'Front' ) }${ thumb( 'Side' ) }${ thumb( 'Back' ) }</div></div><div><div>1 · How many</div><div>${ pill( 'Eight' ) }${ pill( 'Twenty' ) }</div></div>` );
	const named = { shopParts: { 'buybox-option-picker': [ { dc: 'Product', tpl: '7' } ] }, rootName: 'Product' };
	const r = await locateIn( html, 'buybox', named );
	assert.deepEqual( r[ 'picker-label-text' ].map( ( i ) => i.text ), [ '1 · How many' ] );
	// Negative control: a record that names no option button leaves the structural read as it was (the thumbnails count again).
	const none = await locateIn( html, 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( none[ 'picker-label-text' ].map( ( i ) => i.text ), [ 'Photos', '1 · How many' ], 'no record entry, every repeated row of worded buttons has a label' );
} );

test( 'MUST FAIL: the buy box\'s price part is the element the shop parts record names for the price, the struck RRP beside it is not it', async () => {
	const html = BUY( '<div><span data-dc-tpl="21" style="font-size:38px">£139</span><s>£171</s></div>' );
	const named = { shopParts: { 'buybox-price': [ { dc: 'Product', tpl: '21' } ] }, rootName: 'Product' };
	const r = await locateIn( html, 'buybox', named );
	assert.deepEqual( r.price.map( ( i ) => i.text ), [ '£139' ] );
	assert.deepEqual( r[ 'rrp-price' ].map( ( i ) => i.text ), [ '£171' ] );
	// Negative control: a record that names no price locates no price part.
	assert.deepEqual( ( await locateIn( html, 'buybox', { shopParts: {}, rootName: 'Product' } ) ).price, [] );
} );

test( 'MUST FAIL: a picker\'s label, chosen value and size-guide link are the words inside its label row, not the row', async () => {
	const pill = ( t ) => `<button type="button">${ t }</button>`;
	const row = ( inner ) => `<div style="display:flex;justify-content:space-between">${ inner }</div>`;
	const html = BUY( `<div>${ row( '<span>Colour</span><span>Gold</span>' ) }<div>${ pill( 'Gold' ) }${ pill( 'Black' ) }</div></div><div>${ row( '<span>Size</span><button type="button">Which size am I?</button>' ) }<div>${ pill( 'S' ) }${ pill( 'M' ) }</div></div>` );
	const r = await locateIn( html, 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( r[ 'picker-label-text' ].map( ( i ) => i.text ), [ 'Colour', 'Size' ], 'the label words, not the row that also holds the value and the link' );
	assert.deepEqual( r[ 'picker-value' ].map( ( i ) => i.text ), [ 'Gold' ], 'the words of the row that echo one of its options' );
	assert.deepEqual( r[ 'picker-label-link' ].map( ( i ) => i.text ), [ 'Which size am I?' ] );
	// A hint beside a label (Mama's "Up to 3, split evenly") is not a chosen value: it echoes no option.
	const hint = await locateIn( BUY( `<div>${ row( '<span>Flavours</span><span>Up to 3, split evenly</span>' ) }<div>${ pill( 'Gold' ) }${ pill( 'Black' ) }</div></div>` ), 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( hint[ 'picker-label-text' ].map( ( i ) => i.text ), [ 'Flavours' ] );
	assert.deepEqual( hint[ 'picker-value' ], [], 'a hint is not the chosen value' );
	// Negative control: a label row that is one element of words has no value and no link.
	const plain = await locateIn( BUY( `<div><div>Colour</div><div>${ pill( 'Gold' ) }${ pill( 'Black' ) }</div></div>` ), 'buybox', { shopParts: {}, rootName: 'Product' } );
	assert.deepEqual( plain[ 'picker-label-text' ].map( ( i ) => i.text ), [ 'Colour' ] );
	assert.deepEqual( plain[ 'picker-value' ], [] );
	assert.deepEqual( plain[ 'picker-label-link' ], [] );
} );

test( 'MUST FAIL: the line the draft draws under the price row is the border of the row or a rule between the row and the stock line, and no other rule is', async () => {
	const named = { shopParts: { 'buybox-price': [ { dc: 'Product', tpl: '21' } ] }, rootName: 'Product' };
	const price = ( style ) => `<div style="${ style }"><span data-dc-tpl="21">£139</span></div>`;
	const stock = '<div style="display:flex"><span style="display:block;width:8px;height:8px"></span><span>In stock — dispatched next working day</span></div>';
	const hairline = 'border-bottom:1px solid #ccc;padding-bottom:20px';
	const border = await locateIn( BUY( `${ price( hairline ) }${ stock }` ), 'buybox', named );
	assert.equal( border[ 'price-row-rule' ].length, 1, 'the price row\'s own border' );
	assert.deepEqual( border[ 'stock-hairline' ], [], 'the row is not a rule element of its own, so no rule settings are read from it' );
	const rule = await locateIn( BUY( `${ price( '' ) }<hr style="margin:0">${ stock }` ), 'buybox', named );
	assert.equal( rule[ 'stock-hairline' ].length, 1, 'a rule between the row and the stock line' );
	assert.deepEqual( rule[ 'price-row-rule' ], [] );
	const none = await locateIn( BUY( `${ price( '' ) }${ stock }` ), 'buybox', named );
	assert.deepEqual( [ none[ 'stock-hairline' ], none[ 'price-row-rule' ] ], [ [], [] ], 'no line' );
	const after = await locateIn( BUY( `${ price( '' ) }${ stock }<hr style="margin:0">` ), 'buybox', named );
	assert.deepEqual( after[ 'stock-hairline' ], [], 'a rule after the stock line is not the one under the price' );
} );

test( 'MUST FAIL: the flow opener\'s note is the opener\'s second child; an opener with its words alone has no note', async () => {
	const opener = ( inner ) => BUY( `<button data-dc-tpl="5" type="button" style="display:flex;justify-content:space-between">${ inner }</button>` );
	const extra = { shopParts: { 'buybox-flow-opener': [ { dc: 'Product', tpl: '5' } ] }, rootName: 'Product' };
	const r = await locateIn( opener( '<span>Add my prescription</span><span style="color:#B8B0A4">from +£59</span>' ), 'buybox', extra );
	assert.deepEqual( r[ 'flow-opener-note' ].map( ( i ) => i.text ), [ 'from +£59' ] );
	const plain = await locateIn( opener( '<span>Add my prescription</span>' ), 'buybox', extra );
	assert.deepEqual( plain[ 'flow-opener-note' ], [], 'negative control: no second child, no note' );
} );

test( 'the Add to Cart icon is the svg inside the add-to-cart button and nothing outside it; a button that draws none has none', async () => {
	const extra = { shopParts: { 'buybox-add-to-basket': [ { dc: 'Product', tpl: '108' } ] }, rootName: 'Product' };
	const withIcon = await locateIn( BUY( '<svg width="20" height="20"></svg><button data-dc-tpl="108" type="button" style="display:flex"><svg width="16" height="16"></svg><span>Add to basket · £5</span></button>' ), 'buybox', extra );
	assert.deepEqual( tags( withIcon[ 'add-to-cart-icon' ] ), [ 'svg' ], 'the svg in the button, not the one beside it' );
	assert.equal( withIcon[ 'add-to-cart' ].length, 1 );
	const bare = await locateIn( BUY( '<svg width="20" height="20"></svg><button data-dc-tpl="108" type="button">Add to basket · £5</button>' ), 'buybox', extra );
	assert.deepEqual( bare[ 'add-to-cart-icon' ], [], 'an svg beside the button is no icon of the button (negative control)' );
	assert.equal( bare[ 'add-to-cart' ].length, 1, 'the button itself is still found' );
} );

// F-53: the buy box's price row is the parent of the price the shop parts record locates; inside it the recommended price is the
// line whose amount alone is struck (else the first other bare amount) and the saving pill the words holding an amount but not the RRP; the stock line is a dot and words after that
// row; the gallery's saving badge is an absolutely placed amount inside a square, never inside a repeated card. The planted page
// draws each value in its own span, as the draft runtime renders a hole.
test( 'MUST FAIL: the price row, RRP, saving pill, stock line and gallery saving badge are found by structure, and none where the draft draws none', async () => {
	const card = '<div style="display:flex"><div class="card"><div style="position:relative;width:200px;height:200px"><span style="position:absolute;bottom:12px;left:12px">Save <span>£9</span></span></div><p>Frame</p></div><div class="card"><div style="position:relative;width:200px;height:200px"></div><p>Frame</p></div></div>';
	const gallery = ( badge ) => `<div><div style="position:relative;width:500px;height:500px">${ badge }</div></div>`;
	const info = '<div><h1><span>Aviator</span></h1><div><span data-dc-tpl="366"><span>£139</span></span><span>RRP <span style="text-decoration:line-through"><span>£171</span></span></span><span>You save <span>£32</span></span></div><div><span style="display:inline-block;width:6px;height:6px"></span><span>In stock — dispatched next working day</span></div><button data-dc-tpl="396" type="button">Add to bag</button></div>';
	const extra = { shopParts: { 'buybox-price': [ { dc: 'Product', tpl: '366' } ], 'buybox-add-to-basket': [ { dc: 'Product', tpl: '396' } ] }, rootName: 'Product' };
	const r = await locateIn( BUY( gallery( '<span style="position:absolute;top:18px;right:18px">Save <span>£32</span> off RRP</span>' ) + info + card ), 'buybox', extra );
	assert.equal( r[ 'price-row' ].length, 1 );
	assert.deepEqual( r[ 'rrp-price' ].map( ( i ) => i.text ), [ 'RRP £171' ], 'the amount alone is struck, so the whole line is the recommended price' );
	assert.deepEqual( r[ 'rrp-pill' ].map( ( i ) => i.text ), [ 'You save £32' ] );
	assert.deepEqual( r.rrpChip.map( ( i ) => i.text ), [ 'You save £32' ] );
	assert.deepEqual( r.stock.map( ( i ) => i.text ), [ 'In stock — dispatched next working day' ] );
	assert.deepEqual( r.savingBadge.map( ( i ) => i.text ), [ 'Save £32 off RRP' ] );
	// Negative controls: no located price is no price row (and nothing in it); a badge in normal flow is no saving badge, and a
	// repeated card's badge never stands in for it.
	const bare = await locateIn( BUY( gallery( '<span>Save <span>£32</span> off RRP</span>' ) + info + card ), 'buybox', { ...extra, shopParts: { 'buybox-add-to-basket': extra.shopParts[ 'buybox-add-to-basket' ] } } );
	for ( const part of [ 'price-row', 'rrp-price', 'rrp-pill', 'stock', 'savingBadge' ] ) {
		assert.deepEqual( bare[ part ], [], part );
	}
} );

// Review fix: a price the shop parts record does not locate ("From £9.50", drawn as words around a value) is still a loose bare amount
// on the page; amounts inside a control (the add button, an option tile) or inside a repeated card are not.
test( 'MUST FAIL: a bare amount outside every control and repeated card is a loose price; amounts in buttons and cards are not', async () => {
	const pill = ( t ) => `<button type="button"><span>${ t }</span><span><span>£9.50</span></span></button>`;
	const cards = '<div><div class="c"><p>Trio</p><p><span>£5</span></p></div><div class="c"><p>Box</p><p><span>£15</span></p></div></div>';
	const page = ( price ) => BUY( `<div><h1><span>Zookies</span></h1>${ price }<div><div>1 · How many</div><div>${ pill( 'Eight' ) }${ pill( 'Twenty' ) }</div></div><button data-dc-tpl="108" type="button">Add to basket · <span>£21.50</span></button></div>${ cards }` );
	const extra = { shopParts: { 'buybox-add-to-basket': [ { dc: 'Product', tpl: '108' } ] }, rootName: 'Product' };
	assert.deepEqual( ( await locateIn( page( '<p>From <span>£9.50</span></p>' ), 'buybox', extra ) )[ 'loose-price' ].map( ( i ) => i.text ), [ '£9.50' ] );
	assert.deepEqual( ( await locateIn( page( '' ), 'buybox', extra ) )[ 'loose-price' ], [], 'prices only inside the controls and the cards' );
} );

// A checkout whose delivery choices are plain cards (no radio mark, the price words beside the title in a head row, the description set
// straight in the card) and whose pay button is a button with no submit type, followed by a line of small print with no link.
test( 'MUST FAIL: unmarked delivery cards, a pay button with no submit type and the small print after it are located', async () => {
	const field = '<input type="email" autocomplete="email" style="border:1px solid #ccc">';
	const card = ( title, price, words ) => `<button type="button" style="text-align:left;border:1px solid #ccc"><span style="display:flex;justify-content:space-between"><span>${ title }</span><span>${ price }</span></span><span style="display:block">${ words }</span></button>`;
	const page = ( pay, link = '' ) => `<!doctype html><body><main style="display:grid;grid-template-columns:1fr 300px"><div style="display:flex;flex-direction:column;gap:40px">
		<section><h2>Contact</h2>${ field }${ link }</section>
		<section><h2>Delivery</h2><div>${ card( 'Post it', 'Free', 'Tracked, two days.' ) }${ card( 'Collect', 'Free', 'Fitted in person.' ) }</div></section>
		<section><h2>Payment</h2><input inputmode="numeric" style="border:1px solid #ccc">${ pay }<p>Secure payment, held privately.</p></section>
	</div><aside>${ LINE( 'Item A', 'Large', '£10.00' ) }${ LINE( 'Item B', 'Small', '£5.00' ) }<div><span>Total</span><b>£15.00</b></div><button style="background:#000;color:#fff">Edit</button></aside></main></body>`;
	const r = await locate( page( '<button style="background:#141414;color:#fff;width:100%"><span>Pay now</span><span>£10.00</span></button>', '<button style="background:none;border:0;border-bottom:1px solid #000">Sign in</button>' ) );
	assert.deepEqual( r.option.map( ( i ) => i.tag ), [ 'button', 'button' ] );
	assert.deepEqual( r[ 'delivery-card-title' ].map( ( i ) => i.text ), [ 'Post it', 'Collect' ] );
	assert.deepEqual( r[ 'delivery-card-description' ].map( ( i ) => i.text ), [ 'Tracked, two days.', 'Fitted in person.' ] );
	assert.deepEqual( r[ 'place-order' ].map( ( i ) => i.tag ), [ 'button' ] );
	assert.match( r[ 'place-order' ][ 0 ].text, /^Pay now/ );
	assert.deepEqual( r.terms.map( ( i ) => i.text ), [ 'Secure payment, held privately.' ] );
	// Negative controls: a page with no boxed button after its fields has no pay button (the order summary's button never stands in),
	// and so no small print after one.
	const none = await locate( page( '<button style="background:none;border:0">Pay now</button>' ) );
	assert.deepEqual( none[ 'place-order' ], [] );
	assert.deepEqual( none.terms, [] );
} );

test( 'a card whose title and description stack in one box beside its price keeps the description as its second line of words', async () => {
	const stacked = '<!doctype html><body><form><fieldset><legend>Delivery</legend><label><input type="radio" name="d"><span><span>Tracked 48</span><span>Two days.</span></span><b>£3.95</b></label><label><input type="radio" name="d"><span><span>Tracked 24</span><span>Next day.</span></span><b>£5.45</b></label></fieldset></form></body>';
	const r = await locate( stacked );
	assert.deepEqual( r[ 'delivery-card-title' ].map( ( i ) => i.text ), [ 'Tracked 48', 'Tracked 24' ] );
	assert.deepEqual( r[ 'delivery-card-description' ].map( ( i ) => i.text ), [ 'Two days.', 'Next day.' ] );
} );

// A product page's pickers and buttons as the Eye Care draft draws them: a colour group of tiles (a swatch with its name beneath it) and a
// size group of boxes (a name with a second line), each a wrapper holding a label row and the row of options; a column of two buttons.
const PICKERS = `<div style="margin-top:26px"><div style="display:flex;margin-bottom:12px"><span>Colour</span><span>Gold</span></div><div style="display:flex;gap:8px">${ [ 'Gold', 'Black' ].map( ( c ) => `<button type="button" style="display:flex;flex-direction:column"><span style="display:block;width:100px;height:75px"></span><span>${ c }</span></button>` ).join( '' ) }</div></div>` +
	`<div style="margin-top:24px"><div style="display:flex;margin-bottom:10px"><span>Size</span><button type="button">Which size am I?</button></div><div style="display:flex;gap:8px">${ [ 'S', 'M' ].map( ( s ) => `<button type="button" style="display:flex;flex-direction:column"><span>${ s }</span><span>55□14 130</span></button>` ).join( '' ) }</div></div>` +
	'<div style="display:flex;flex-direction:column;gap:10px;margin-top:28px"><button type="button" data-dc-tpl="5">Add to bag</button><div data-dc-tpl="9"><span>Or 3 payments of £46.33 with</span> <b>Klarna</b></div></div>';

test( 'MUST FAIL: the buy box\'s picker groups, label rows, option rows, captions, pills, sub-labels, button column and instalments line are located by structure', async () => {
	const named = { shopParts: { 'buybox-add-to-basket': [ { dc: 'Product', tpl: '5' } ], 'buybox-instalments': [ { dc: 'Product', tpl: '9' } ] }, rootName: 'Product' };
	const r = await locateIn( BUY( PICKERS ), 'buybox', named );
	const texts = ( part ) => r[ part ].map( ( i ) => i.text );
	assert.equal( r[ 'picker-group' ].length, 2, 'the wrapper of each label row and option row' );
	assert.deepEqual( r[ 'picker-group' ].map( ( i ) => i.styles[ 'margin-top' ] ), [ '26px', '24px' ] );
	assert.deepEqual( r[ 'picker-label-row' ].map( ( i ) => i.styles[ 'margin-bottom' ] ), [ '12px', '10px' ] );
	assert.deepEqual( r[ 'picker-options' ].map( ( i ) => i.styles[ 'column-gap' ] ), [ '8px', '8px' ] );
	assert.deepEqual( texts( 'picker-option' ), [ 'Gold', 'Black' ], 'the name inside each tile that holds a swatch, whether the swatch is square or a 4:3 block' );
	assert.equal( r[ 'pick-swatch' ].length, 2, 'the text-less block of each tile, square or not' );
	assert.deepEqual( texts( 'picker-pill' ), [ 'S55□14 130', 'M55□14 130' ], 'the size boxes: options with no swatch, never a tile' );
	assert.deepEqual( texts( 'pick-sub-label' ), [ '55□14 130', '55□14 130' ], 'the second line of each box that has one' );
	assert.equal( r[ 'config-col' ].length, 1, 'the one column holding both picker groups (here the 600px block)' );
	assert.equal( r[ 'config-col' ][ 0 ].styles.display, 'block' );
	assert.match( r[ 'config-col' ][ 0 ].text, /Colour.*Size/, 'it holds both groups, not one group' );
	assert.equal( r[ 'cart-actions' ].length, 1 );
	assert.deepEqual( [ r[ 'cart-actions' ][ 0 ].styles[ 'margin-top' ], r[ 'cart-actions' ][ 0 ].styles[ 'row-gap' ] ], [ '28px', '10px' ] );
	assert.deepEqual( texts( 'instalmentsLine' ), [ 'Or 3 payments of £46.33 with Klarna' ], 'the element the shop parts record names' );
	// Negative controls: a draft that draws no swatch has no tile caption, no sub-label means none located, no record entry no instalments line.
	const plain = await locateIn( BUY( PICKERS.replace( /<span style="display:block;width:100px;height:75px"><\/span>/g, '' ).replace( /<span>55□14 130<\/span>/g, '' ) ), 'buybox', { ...named, shopParts: {} } );
	assert.deepEqual( plain[ 'picker-option' ], [] );
	assert.deepEqual( plain[ 'pick-sub-label' ], [] );
	assert.deepEqual( plain.instalmentsLine, [] );
} );
