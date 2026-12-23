// lib/act-checks.mjs: what a press, a scroll, a paint and a declared line width show, draft against clone. The rows are built from what each case
// read on a clone; the in-page reads run on fixture pages.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import * as act from '../lib/act-checks.mjs';
import { compareVisible } from '../lib/sweep-visible.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

// RGBA pixels of a w by h box: `at( x, y )` gives each pixel's colour.
const pixels = ( w, h, at ) => Uint8ClampedArray.from( Array.from( { length: w * h }, ( _, i ) => [ ...at( i % w, Math.floor( i / w ) ), 255 ] ).flat() );
const BLUE = [ 6, 78, 107 ];
const WHITE = [ 255, 255, 255 ];
const corner = ( x, y, w, h, r ) => Math.hypot( Math.max( r - x - 0.5, x + 0.5 - ( w - r ), 0 ), Math.max( r - y - 0.5, y + 0.5 - ( h - r ), 0 ) ) > r;

test( 'MUST FAIL: the white page at a round button\'s corners is not the button\'s ink; white lines inside it are', () => {
	const plain = pixels( 44, 44, ( x, y ) => ( corner( x, y, 44, 44, 22 ) ? WHITE : BLUE ) );
	assert.equal( act.paintFromPixels( plain, 44, 44, 22 ).ink, null, 'one flat tone inside the circle' );
	const lined = pixels( 44, 44, ( x, y ) => ( corner( x, y, 44, 44, 22 ) || ( x > 11 && x < 33 && y > 14 && y < 18 ) ? WHITE : BLUE ) );
	assert.equal( act.paintFromPixels( lined, 44, 44, 22 ).ink, '255,255,255' );
} );

test( 'negative control: a square button\'s corners are its own, and a pill keeps what is drawn between its round ends', () => {
	const square = pixels( 44, 44, ( x, y ) => ( x < 8 && y < 8 ? WHITE : BLUE ) );
	assert.equal( act.paintFromPixels( square, 44, 44, 0 ).ink, '255,255,255' );
	const pill = pixels( 80, 30, ( x, y ) => ( corner( x, y, 80, 30, 15 ) ? WHITE : y > 12 && y < 18 && x > 20 && x < 60 ? [ 200, 160, 40 ] : BLUE ) );
	assert.deepEqual( act.paintFromPixels( pill, 80, 30, 15 ), { ground: BLUE.join(), ink: '200,160,40' } );
} );

test( 'MUST FAIL: a header button whose lines take the ground\'s colour under the pointer is one row; a pair that paints alike is none', async () => {
	const ctx = await browser.newContext( { viewport: { width: 375, height: 600 } } );
	const read = async ( hoverInk ) => {
		const p = await ctx.newPage();
		await p.setContent( `<header style="height:80px;background:#fff"><button aria-label="Open menu" style="width:44px;height:44px;border:0;border-radius:50%;background:#064e6b;padding:0;display:block;position:relative"><span style="position:absolute;left:11px;top:20px;width:22px;height:4px;background:#fff"></span></button></header><style>button:hover span{background:${ hoverInk }!important}</style>` );
		const [ c ] = await p.evaluate( act.headerControlsInPage );
		const paint = async () => p.evaluate( act.paintInPage, [ ( await p.screenshot( { clip: c.box } ) ).toString( 'base64' ), c.radius, act.PAINT_SRC ] );
		await p.mouse.move( 374, 599 );
		const rest = await paint();
		await p.mouse.move( c.box.x + 22, c.box.y + 22 );
		return [ { key: 'menu', name: c.name, picture: c.picture, rest, hover: await paint() } ];
	};
	const [ draft, lost, same ] = [ await read( '#fff' ), await read( '#064e6b' ), await read( '#fff' ) ];
	assert.deepEqual( act.judgePaint( draft, lost ).map( ( r ) => [ r.label, r.live ] ), [ [ '"Open menu" painted ink under the pointer', 'nothing (one flat tone)' ] ] );
	assert.deepEqual( act.judgePaint( draft, same ), [] );
	await ctx.close();
} );

const words = ( ...list ) => ( { height: 600, words: list.map( ( [ key, top ] ) => ( { key, text: key, top, bottom: top + 24 } ) ) } );
const DRAFT = { before: words( [ 'trade', 545 ], [ 'about', 80 ] ), after: words( [ 'trade', 545 ], [ 'contact', 400 ] ) };

test( 'MUST FAIL: a drawer bar that scrolls off, or moves up, is a row', () => {
	assert.equal( act.judgeStays( DRAFT, { before: words( [ 'trade', 545 ] ), after: words( [ 'contact', 479 ] ) } )[ 0 ].live, 'scrolled off the screen' );
	assert.equal( act.judgeStays( DRAFT, { before: words( [ 'trade', 545 ] ), after: words( [ 'trade', 170 ] ) } )[ 0 ].live, 'moved from 545 to 170' );
	assert.equal( act.judgeStays( DRAFT, { before: words( [ 'trade', 300 ] ), after: words( [ 'trade', 300 ] ) } )[ 0 ].live, 'not at the foot when the drawer opens (bottom 324 of 600)' );
} );

test( 'negative control: a bar that stays is no row, and a draft whose foot words scroll away holds the clone to nothing', () => {
	assert.deepEqual( act.judgeStays( DRAFT, DRAFT ), [] );
	const scrolls = { before: words( [ 'help', 560 ] ), after: words( [ 'help', 200 ] ) };
	assert.deepEqual( act.judgeStays( scrolls, { before: words(), after: words() } ), [] );
} );

test( 'MUST FAIL: the panel\'s sections are opened before it is scrolled, so a bar that only a long panel pushes away is caught', async () => {
	const drawer = ( sticky ) => `<button onclick="d.style.display='block'">Menu</button><div id="d" style="display:none;position:fixed;inset:0;background:#fff;overflow:auto"><button aria-expanded="false" onclick="this.setAttribute('aria-expanded','true');m.style.display='block'">About</button><div id="m" style="display:none">${ '<p>a link in the section</p>'.repeat( 20 ) }</div><div style="${ sticky ? 'position:sticky;bottom:0;' : 'position:absolute;top:560px;' }background:#fff;height:40px">Become a customer</div></div>`;
	const read = async ( sticky ) => {
		const p = await browser.newPage( { viewport: { width: 375, height: 600 } } );
		await p.setContent( drawer( sticky ) );
		await p.click( 'text=Menu' );
		const src = [ act.openLayerSrc.toString() ];
		assert.equal( await p.evaluate( act.pressSectionInPage, src ), true );
		assert.equal( await p.evaluate( act.sectionOpenedInPage ), true );
		assert.equal( await p.evaluate( act.pressSectionInPage, src ), false, 'each section is tried once' );
		const before = await p.evaluate( act.panelWordsInPage, src );
		await p.evaluate( act.scrollPanelInPage, src );
		const after = await p.evaluate( act.panelWordsInPage, src );
		await p.close();
		return { before, after };
	};
	const [ draft, stays, goes ] = [ await read( true ), await read( true ), await read( false ) ];
	assert.deepEqual( act.judgeStays( draft, stays ), [] );
	assert.deepEqual( act.judgeStays( draft, goes ).map( ( r ) => r.label ), [ 'drawer foot "Become a customer" after scrolling' ] );
} );

test( 'MUST FAIL: a basket that shows its contents only after two answers in a row, and an add that shows a message where the draft opens the basket', () => {
	const rows = act.judgeBasket( { open: { draft: 60, live: 6364 }, press: { draft: 'the basket opens', live: 'a message ("Added to your basket.")' } } );
	assert.deepEqual( rows.map( ( r ) => r.label.split( ' ' )[ 0 ] ), [ 'first', 'pressing' ] );
	assert.match( rows[ 0 ].live, /after 2 answers in a row/ );
	assert.match( act.judgeBasket( { open: { draft: 1, live: act.OPEN_LIMIT_MS } } )[ 0 ].live, /no contents within/ );
	assert.equal( act.judgeBasket( { press: { draft: 'a new page', live: 'nothing shows' } } ).length, 1 );
} );

test( 'negative control: the same answer to "Add to basket" in other words is no row, nor a basket as slow as the draft\'s own', () => {
	assert.deepEqual( act.judgeBasket( { open: { draft: 2, live: 400 }, press: { draft: 'a message ("Added to bag")', live: 'a message ("Added to your basket.")' } } ), [] );
	assert.deepEqual( act.judgeBasket( { open: { draft: 3000, live: 3100 } } ), [] );
} );

test( 'the press is read from what the page newly shows: a panel, a message, or nothing', async () => {
	const press = async ( html ) => {
		const p = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await p.setContent( `<button onclick="n.style.display='block'">Add to basket</button>${ html }` );
		await p.evaluate( act.changesInPage, { mode: 'mark' } );
		const at = await p.evaluate( act.controlByNameInPage, [ act.ADD_TO_BASKET ] );
		await p.mouse.click( at.x, at.y );
		const got = act.pressResult( await p.evaluate( act.changesInPage, { mode: 'fresh' } ) );
		await p.close();
		return got;
	};
	assert.equal( await press( '<aside id="n" style="display:none;position:fixed;top:0;right:0;width:320px;height:600px">Your basket</aside>' ), 'the basket opens' );
	assert.equal( await press( '<div id="n" role="status" style="display:none">Added to bag</div>' ), 'a message ("Added to bag")' );
	assert.equal( await press( '<div id="n" style="display:none">in the page, not over it</div>' ), 'nothing shows' );
} );

test( 'a control a press would not reach is passed over, and "Add your prescription" is not an add to the basket', async () => {
	const p = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	await p.setContent( '<div style="position:fixed;left:900px;top:0"><button>Add to basket</button></div><button style="position:absolute;top:10px">Add your prescription</button><button style="position:absolute;top:100px;left:0;width:100px;height:40px">Add to bag</button>' );
	const at = await p.evaluate( act.controlByNameInPage, [ act.ADD_TO_BASKET ] );
	assert.deepEqual( [ at.x, at.y ], [ 50, 120 ] );
	await p.close();
} );

const manifest = { product: { target: { template: 'single-product' }, walker: 'qa/parity/product.fill-base.mjs', draftIndex: 'Product Page.dc.html' } };
const where = { base: 'http://localhost:8189/', draftUrl: 'http://127.0.0.1:5000/' };

test( 'the product page of each side comes from the saved walker: the live address on this run\'s site, the draft\'s state kept', () => {
	const text = 'draft: { url: process.env.SGS_DRAFT_URL || "http://127.0.0.1:63564/#@state/page=product" },\nlive: { url: "http://localhost:1/frames/aviator/" },';
	assert.deepEqual( act.productPages( manifest, () => text, where ), { live: 'http://localhost:8189/frames/aviator/', draft: 'http://127.0.0.1:5000/Product%20Page.dc.html#@state/page=product' } );
	assert.match( act.productPages( manifest, () => null, where ).why, /no saved address/ );
	assert.equal( act.productPages( { home: { target: { postId: 1 } } }, () => text, where ), null );
} );

const view = { w: 800, h: 600 };
const boxed = ( w, style = 'solid' ) => ( { ledger: [], tag: 'div', cls: '', label: 'This is a gift', fade: 1, box: { x: 0, y: 0, w: 300, h: 60 }, paint: { bg: null, image: '', shadow: '', radius: 12, borders: Array( 4 ).fill( { w, c: [ 220, 170, 170, 1 ], style } ) } } );
const lines = ( a, b, strictLines = true ) => act.lineRows( compareVisible( { things: [ a ], viewport: view }, { things: [ b ], viewport: view }, { strictLines } ) );

test( 'MUST FAIL: on a sharp screen 1.5px against 1px, and dashed against dotted, are rows', () => {
	assert.deepEqual( lines( boxed( 1.5 ), boxed( 1 ) ).map( ( r ) => [ r.draft, r.live ] ), [ [ '1.5px', '1px' ] ] );
	assert.deepEqual( lines( boxed( 1.5, 'dashed' ), boxed( 1.5, 'dotted' ) ).map( ( r ) => [ r.draft, r.live ] ), [ [ 'dashed', 'dotted' ] ] );
	assert.equal( lines( boxed( 2.5 ), boxed( 3 ) ).length, 1 );
} );

test( 'negative control: one width on both sides is no row, and the sweep\'s own compare still allows half a pixel', () => {
	assert.deepEqual( lines( boxed( 1.5, 'dashed' ), boxed( 1.5, 'dashed' ) ), [] );
	assert.deepEqual( lines( boxed( 1.5 ), boxed( 1 ), false ), [] );
} );

test( 'one row per part, label and difference, with every width it shows at', () => {
	const row = ( width, live ) => ( { part: 'lines', label: 'outline "x"', draft: '1.5px', live, width } );
	const rows = act.byWidth( [ row( 375, '1px' ), row( 1440, '1px' ), row( 1440, 'dotted' ) ] );
	assert.deepEqual( rows.map( ( r ) => [ r.prop, r.live, r.widths ] ), [ [ 'lines', '1px', [ 375, 1440 ] ], [ 'lines', 'dotted', [ 1440 ] ] ] );
} );
