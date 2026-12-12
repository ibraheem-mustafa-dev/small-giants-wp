// A buy box's price ladder and Pick a set preview are turned off where the draft draws none (R133, Mama's product page: the clone
// added a price list under the pack sizes and a large preview picture the draft does not have). Switches carry no css_element, so
// they are mode rules (data/part-look-modes.json `sgs/buybox` showLadder and pickHidePreview) over the `valueLadder` and `pick-preview`
// locators of data/part-locators.json group buybox, read in the served draft by lib/fill-part-look-page.mjs and decided by
// lib/part-look-modes.mjs::evaluateModes. A rule over a part with no locator would fire on every draft, so the locators are tested on
// planted pages: a product page shaped like Mama's draft (pack-size and flavour buttons that hold amounts, related product cards as list
// items, a delivery promise that holds an amount, a gallery picture) and one shaped like Eye Care's (swatch buttons, a stock line,
// a delivery list), neither drawing a ladder or a preview, and pages that do draw them. Planted readings and planted pages; no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-buybox-pick-modes.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const read = ( f ) => JSON.parse( fs.readFileSync( new URL( `../data/${ f }`, import.meta.url ), 'utf8' ) );
const RULES = read( 'part-look-modes.json' ).blocks[ 'sgs/buybox' ].rules;
const GROUP = read( 'part-locators.json' ).groups.buybox;
const SETTINGS = [ 'showLadder', 'pickHidePreview' ];
const ruleOf = ( s ) => RULES.find( ( r ) => r.setting === s );
const el = ( text ) => ( { key: text, tag: 'div', text, styles: { display: 'block' } } );
const at = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );
const run = ( reads ) => evaluateModes( { block: 'sgs/buybox', rules: RULES.filter( ( r ) => SETTINGS.includes( r.setting ) ), rows: SETTINGS.map( ( attr_name ) => ( { attr_name } ) ), reads } );
const written = ( out ) => Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'a product draft with no price ladder and no preview switches both off', () => {
	const out = run( { 'add-to-cart': at( [ el( 'Add to basket' ) ] ) } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ).sort(), [ [ 'pickHidePreview', true ], [ 'showLadder', false ] ], `wrote ${ JSON.stringify( out.writes ) }` );
} );

test( 'every part a Pick a set rule waits on has a buybox locator (else it would fire on every draft)', () => {
	for ( const s of SETTINGS ) {
		const r = ruleOf( s );
		assert.ok( r, `sgs/buybox has no ${ s } rule` );
		for ( const part of [].concat( r.whenAbsent ) ) {
			assert.ok( GROUP.parts[ part ], `rule ${ s } waits on part ${ part }, which has no locator in group buybox` );
		}
	}
} );

test( 'negative control: a draft that draws the ladder and the preview keeps both', () => {
	const drawn = { 'add-to-cart': at( [ el( 'Add to basket' ) ] ), valueLadder: at( [ el( '8 £1.19' ), el( '20 £1.08' ) ] ), 'pick-preview': at( [ el( 'preview' ) ] ) };
	assert.equal( run( drawn ).writes.length, 0 );
	assert.deepEqual( written( run( { ...drawn, valueLadder: undefined } ) ), { showLadder: false }, 'the ladder alone absent: only the ladder switches off' );
	assert.deepEqual( written( run( { ...drawn, 'pick-preview': undefined } ) ), { pickHidePreview: true }, 'the preview alone absent: only the preview hides' );
	assert.deepEqual( written( run( { valueLadder: at( [ el( '8 £1.19' ) ] ) } ) ), {}, 'a read with no buy box found is never read as an absence' );
} );

// ---- the locators, on planted pages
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

const found = async ( html ) => {
	await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
	const got = await page.evaluate( findPartsInPage, { spec: GROUP, names: [ 'valueLadder', 'pick-preview' ], props: READ_PROPS, pages: {} } );
	return { ladder: ( got.valueLadder || [] ).map( ( i ) => i.text ), preview: ( got[ 'pick-preview' ] || [] ).length };
};
const PIC = 'background-image:linear-gradient(#f9cf6e,#f9d5d3)';
const gallery = `<div style="width:600px;float:left"><div style="width:560px;height:560px;${ PIC }"><img alt="" style="width:100%;height:100%" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div><div class="strip"><button style="width:80px;height:80px;${ PIC }"></button><button style="width:80px;height:80px;${ PIC }"></button><button style="width:80px;height:80px;${ PIC }"></button></div></div>`;
const buttons = ( words ) => words.map( ( w ) => `<button style="height:60px;padding:0 16px">${ w }</button>` ).join( '' );
// Mama's draft (handoff Product.dc.html): pack sizes with their prices, flavours, a quantity stepper, the add button, a delivery promise
// with an amount, related products as list items (a picture, a link, a price).
const MAMA = ( extra = '' ) => `<main style="display:grid;grid-template-columns:600px 1fr">${ gallery }<section><h1>Zookies</h1><div><div class="size">${ buttons( [ '8 · £9.50', '20 · £21.50', '40 · £38' ] ) }</div><div class="flavour">${ buttons( [ 'Vanilla', 'Strawberry', 'Banana' ] ) }</div></div>${ extra }<button>Add to basket</button><div style="display:grid;grid-template-columns:1fr 1fr 1fr"><div><span>£</span><b>Free UK delivery over £35</b></div><div><span>✓</span><b>Baked fresh</b></div><div><span>✓</span><b>Tracked</b></div></div></section></main><ul>${ [ 'Brownie box £15', 'Cookie tin £25', 'Gift card £40' ].map( ( n ) => `<li><a href="#"><img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a><p>${ n.split( ' £' )[ 0 ] }</p><span>£${ n.split( ' £' )[ 1 ] }</span></li>` ).join( '' ) }</ul>`;
// Eye Care's draft: colour swatches, a stock line, a delivery list of words.
const EYE = ( extra = '' ) => `<main style="display:grid;grid-template-columns:600px 1fr">${ gallery }<section><h1>Aviator</h1><div>${ buttons( [ 'Gold', 'Silver', 'Black' ] ) }</div><p>In stock</p>${ extra }<button>Add to bag</button><ul><li>Free delivery over £50</li><li>30-day returns</li><li>Free case</li></ul></section></main><ul>${ [ 'Wayfarer', 'Round', 'Cat eye' ].map( ( n ) => `<li><a href="#"><img alt="" width="200" height="200" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a><p>${ n }</p><span>£120</span></li>` ).join( '' ) }</ul>`;
const LADDER_UL = '<ul class="ladder"><li><span>8 cookies</span><span>£1.19 each</span></li><li><span>20 cookies</span><span>£1.08 each</span><span>Save 9%</span></li><li><span>40 cookies</span><span>£0.95 each</span><span>Save 20%</span></li></ul>';
const LADDER_DIV = '<div class="ladder"><div><span>8 cookies</span><span>£1.19 each</span></div><div><span>20 cookies</span><span>£1.08 each</span></div><div><span>40 cookies</span><span>£0.95 each</span></div></div>';
// The pick groups' own row: a preview picture beside them (a drawing or a painted box).
const withPreview = ( inner ) => `<div class="pickbox" style="display:flex"><div class="groups"><div class="size">${ buttons( [ '8', '20', '40' ] ) }</div><div class="flavour">${ buttons( [ 'Vanilla', 'Strawberry' ] ) }</div></div>${ inner }</div>`;

test( 'MUST FAIL: Mama\'s-shaped and Eye Care-shaped product pages with no ladder and no preview locate neither (pack tiles, product cards, delivery promises and the gallery are not them)', async () => {
	for ( const html of [ MAMA(), EYE() ] ) {
		const f = await found( html );
		assert.deepEqual( f, { ladder: [], preview: 0 } );
	}
} );

test( 'MUST FAIL: a draft that draws a price ladder (list rows or plain rows) is found, so the block keeps its ladder', async () => {
	assert.equal( ( await found( MAMA( LADDER_UL ) ) ).ladder.length, 1, "the ladder is one box of three rows" );
	assert.equal( ( await found( EYE( LADDER_DIV ) ) ).ladder.length, 1 );
} );

test( 'MUST FAIL: a draft that draws a picture beside its pick groups (a painted box, a drawing) is found, so the block keeps its preview; the gallery is not one', async () => {
	const painted = `<div class="prev" style="width:250px;height:278px;${ PIC }"></div>`;
	const drawing = '<div class="prev"><svg width="250" height="278"><circle cx="100" cy="100" r="80"></circle></svg></div>';
	for ( const inner of [ painted, drawing ] ) {
		const f = await found( MAMA( withPreview( inner ) ) );
		assert.equal( f.preview > 0, true, `a preview is found beside the groups: ${ JSON.stringify( f ) }` );
	}
	assert.equal( ( await found( MAMA( withPreview( '' ) ) ) ).preview, 0, 'the same pick row with no picture has none' );
} );

test( 'negative control: one amount row alone, or product cards as list items, is no ladder', async () => {
	assert.equal( ( await found( MAMA( '<ul><li><span>8 cookies</span><span>£1.19 each</span></li></ul>' ) ) ).ladder.length, 0 );
} );

test( 'MUST FAIL: the located readings drive the rules: Mama\'s page switches both off, a page with a ladder and a preview writes nothing', async () => {
	const reads = async ( html ) => {
		await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
		const got = await page.evaluate( findPartsInPage, { spec: GROUP, names: [ 'valueLadder', 'pick-preview' ], props: READ_PROPS, pages: {} } );
		const mk = ( list ) => ( list?.length ? at( list.map( ( i ) => ( { key: i.key, tag: i.tag, text: i.text, styles: i.styles } ) ) ) : undefined );
		return { 'add-to-cart': at( [ el( 'Add to basket' ) ] ), valueLadder: mk( got.valueLadder ), 'pick-preview': mk( got[ 'pick-preview' ] ) };
	};
	assert.deepEqual( written( run( await reads( MAMA() ) ) ), { showLadder: false, pickHidePreview: true } );
	assert.deepEqual( written( run( await reads( MAMA( LADDER_UL + withPreview( `<div style="width:250px;height:278px;${ PIC }"></div>` ) ) ) ) ), {} );
} );
