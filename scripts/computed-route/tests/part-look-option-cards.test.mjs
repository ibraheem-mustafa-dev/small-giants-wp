// The Checkout's option cards (the `optionCards` anchor in data/part-locators.json, read by the option-card and option-mark parts that
// decide the sgsOptionHideDot switch, Spec 27 FR-30-18a, Spec 48 FR-48-87): a card is one of a repeated row of buttons or labels inside a
// checkout step (the delivery and payment sections), whether or not it states an amount. Upsell buttons that carry an amount, on the
// page's side or in a section that is no step, are not cards. Planted checkouts in a real browser; the finder is
// lib/fill-part-look-page.mjs::findPartsInPage and the switch is lib/part-look-modes.mjs::evaluateModes.
// Tests marked MUST FAIL fail against the old locator (any repeated button or label with an amount anywhere on the page).
// Run: SGS_NO_SITE=1 node --test tests/part-look-option-cards.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const BLOCK = 'woocommerce/checkout';
const HEAD = '<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:1000px">';
const CARD = 'display:block;width:300px;margin:4px 0;padding:10px;border:1px solid #888;background:#fff;text-align:left';
const DOT = '<span style="display:inline-block;width:16px;height:16px;border:2px solid #333;border-radius:99px;margin-right:8px"></span>';
// Two upsell buttons that carry an amount, in the summary column.
const UPSELLS = `<aside style="margin-top:20px"><div><button type="button" style="${ CARD }"><span>Add gift wrap</span><span>£4.00</span></button><button type="button" style="${ CARD }"><span>Add a card</span><span>£2.50</span></button></div></aside>`;
const PLACE = '<button type="submit" style="padding:10px">Place order</button>';
const SUBMITS = '<div><button type="submit" style="padding:10px">Pay now</button><button type="submit" style="padding:10px">Save for later</button></div>';
const sectionStep = ( title, inner ) => `<section><h2 style="margin:0">${ title }</h2>${ inner }</section>`;
// A card: its words, and where the draft states one, its amount in a span of its own.
const cards = ( labels, mark = '' ) => labels.map( ( t ) => {
	const [ words, amount ] = t.split( ' | ' );
	return `<button type="button" style="${ CARD }">${ mark }<span>${ words }</span>${ amount ? `<span>${ amount }</span>` : '' }</button>`;
} ).join( '' );

// Eye Care's shape: sections led by a heading; delivery and payment cards carry no amount and no mark; upsell buttons carry an amount.
const NO_AMOUNT = `${ HEAD }<section><div><button type="button">Apple Pay</button><button type="button">G Pay</button></div></section>
${ sectionStep( 'Contact', '<input type="email" autocomplete="email">' ) }
${ sectionStep( 'Delivery', cards( [ 'Collect', 'Post' ] ) ) }
${ sectionStep( 'Payment', cards( [ 'Card', 'PayPal' ] ) ) }
${ UPSELLS }${ PLACE }</main></body>`;
// Real cards are labels around a radio input with no amount; the upsell buttons carry an amount and draw no mark.
const RADIOS = `${ HEAD }<form><fieldset><legend>Delivery</legend>
<label style="${ CARD }"><input type="radio" name="d" checked> Standard</label><label style="${ CARD }"><input type="radio" name="d"> Express</label></fieldset></form>
${ UPSELLS }${ PLACE }</main></body>`;
// Mama's shape: fieldset steps, button cards with a painted dot and an amount.
const AMOUNT_CARDS = `${ HEAD }<form><fieldset><legend>Your details</legend><input type="email" autocomplete="email"></fieldset>
<fieldset><legend>Delivery</legend>${ cards( [ 'Tracked 48 | £3.95', 'Next day | £5.95' ], DOT ) }</fieldset></form>${ PLACE }</main></body>`;
// The same card shape with no mark drawn.
const AMOUNT_CARDS_NO_MARK = AMOUNT_CARDS.replaceAll( DOT, '' );
// A checkout with no option cards at all: contact details with one lone button, payment details, a repeated row of upsell buttons, a repeated row of submit buttons.
const NO_CARDS = `${ HEAD }${ sectionStep( 'Contact', '<input type="email" autocomplete="email"><div><button type="button">Sign in</button></div>' ) }${ sectionStep( 'Payment', `<input type="text" autocomplete="cc-number">${ SUBMITS }` ) }${ UPSELLS }${ PLACE }</main></body>`;
// A step that holds repeated submit buttons next to a repeated pair of real cards.
const SUBMITS_BESIDE_CARDS = `${ HEAD }${ sectionStep( 'Delivery', `${ cards( [ 'Collect', 'Post' ] ) }${ SUBMITS }` ) }${ PLACE }</main></body>`;

// A details step: repeated field labels that wrap a text input, a select or a textarea, and repeated label-beside-input pairs (the label
// names its field by `for`). None is an option card.
const FIELD = ( kind, name ) => ( { input: `<input type="text" name="${ name }">`, email: `<input type="email" name="${ name }">`, select: `<select name="${ name }"><option>One</option></select>`, area: `<textarea name="${ name }"></textarea>` }[ kind ] );
const WRAPPED = [ [ 'input', 'First name' ], [ 'email', 'Email' ], [ 'select', 'Country' ], [ 'select', 'County' ], [ 'area', 'Note' ], [ 'area', 'Gate code' ] ].map( ( [ kind, words ], i ) => `<label style="display:block">${ words } ${ FIELD( kind, `w${ i }` ) }</label>` ).join( '' );
const BESIDE = [ 'City', 'Postcode', 'Phone' ].map( ( words, i ) => `<label for="b${ i }">${ words }</label><input id="b${ i }" type="${ 2 === i ? 'tel' : 'text' }">` ).join( '' );
const DETAILS = sectionStep( 'Your details', `<div>${ WRAPPED }</div><div>${ BESIDE }</div>` );
const DETAILS_AND_CARDS = `${ HEAD }${ DETAILS }${ sectionStep( 'Delivery', cards( [ 'Collect', 'Post' ] ) ) }${ PLACE }</main></body>`;
const DETAILS_ONLY = `${ HEAD }${ DETAILS }${ PLACE }</main></body>`;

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

async function read( html ) {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'option-card', 'option-mark' ], props: READ_PROPS, pages: { checkout: 'Checkout.html' } } );
}
const texts = ( l = [] ) => l.map( ( i ) => i.text.replace( /\s+/g, ' ' ) );
// The switch the Checkout look writes for a page, from the finder's own reading at all three widths.
function hideDot( found ) {
	const reads = Object.fromEntries( Object.entries( found ).map( ( [ part, list ] ) => [ part, { 1440: list, 768: list, 375: list } ] ) );
	const rules = MODES.blocks[ BLOCK ].rules.filter( ( r ) => 'sgsOptionHideDot' === r.setting );
	return evaluateModes( { block: BLOCK, rules, rows: [ { attr_name: 'sgsOptionHideDot' } ], reads } );
}

test( 'MUST FAIL: delivery and payment cards that carry no amount are the cards, and the upsell buttons that carry one are not', async () => {
	const r = await read( NO_AMOUNT );
	assert.deepEqual( texts( r[ 'option-card' ] ), [ 'Collect', 'Post', 'Card', 'PayPal' ] );
	assert.deepEqual( r[ 'option-mark' ], [] );
	const out = hideDot( r );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsOptionHideDot', true ] ] );
} );

test( 'MUST FAIL: radio cards with no amount keep the dot, and upsell buttons with an amount and no mark do not turn it off', async () => {
	const r = await read( RADIOS );
	assert.deepEqual( texts( r[ 'option-card' ] ), [ 'Standard', 'Express' ] );
	assert.equal( r[ 'option-mark' ].length, 2, 'each card holds a radio input' );
	const out = hideDot( r );
	assert.equal( out.writes.length, 0 );
	assert.equal( out.settings.sgsOptionHideDot.code, 'drawn' );
} );

test( 'negative control: fieldset cards with an amount are still found (the amount no longer decides), the dot is read, and its absence turns the dot off', async () => {
	const marked = await read( AMOUNT_CARDS );
	assert.deepEqual( texts( marked[ 'option-card' ] ), [ 'Tracked 48£3.95', 'Next day£5.95' ] );
	assert.equal( marked[ 'option-mark' ].length, 2 );
	assert.equal( hideDot( marked ).writes.length, 0 );
	const bare = await read( AMOUNT_CARDS_NO_MARK );
	assert.equal( bare[ 'option-card' ].length, 2 );
	assert.deepEqual( bare[ 'option-mark' ], [] );
	assert.equal( hideDot( bare ).writes.length, 1 );
} );

test( 'negative control: a checkout with only upsell buttons and submit buttons has no cards, so the switch is not written', async () => {
	const r = await read( NO_CARDS );
	assert.deepEqual( r[ 'option-card' ], [] );
	const out = hideDot( r );
	assert.equal( out.writes.length, 0 );
	assert.equal( out.settings.sgsOptionHideDot.code, 'neighboursNotFound' );
} );

test( 'a repeated row of submit buttons inside a step is no card, the real cards beside it still are', async () => {
	const r = await read( SUBMITS_BESIDE_CARDS );
	assert.deepEqual( texts( r[ 'option-card' ] ), [ 'Collect', 'Post' ] );
} );

test( 'MUST FAIL: field labels in a details step (wrapped around an input, select or textarea, or beside their input by `for`) are no option cards; the delivery cards beside them are', async () => {
	const r = await read( DETAILS_AND_CARDS );
	assert.deepEqual( texts( r[ 'option-card' ] ), [ 'Collect', 'Post' ] );
	const only = await read( DETAILS_ONLY );
	assert.deepEqual( only[ 'option-card' ], [] );
	const out = hideDot( only );
	assert.equal( out.writes.length, 0, 'labelled fields with no marks never turn the dot off' );
	assert.equal( out.settings.sgsOptionHideDot.code, 'neighboursNotFound' );
} );

test( 'negative control: a label wrapping a radio or tick box is still an option card', async () => {
	const r = await read( `${ HEAD }${ sectionStep( 'Delivery', `<label style="${ CARD }"><input type="radio" name="d"> Standard</label><label style="${ CARD }"><input type="checkbox" name="e"> Gift wrap</label>` ) }${ PLACE }</main></body>` );
	assert.deepEqual( texts( r[ 'option-card' ] ), [ 'Standard', 'Gift wrap' ] );
} );
