// R146 (MM-024): the empty basket drawer shows the draft's picture and its add button. The settings the existing rule shape
// (panelEmptyPlacement, tests/part-look-modes-empty-placement.test.mjs) does not carry:
//   emptyProductId    the site product the draft's empty-state button adds, found by the button's words ("Add a Taster Trio · £5" is
//                     "Taster Trio") through lib/site-build-cart-content.mjs::productFor (exact title, else the same in other letter case;
//                     two or none is a gap, never a guess)
//   emptyButtonLabel  the button's words with its price put back as the block's {price} token; written only where emptyProductId is
//   emptyImageSource  the draft's empty-state picture as the media-map attachment of the file it draws (lib/skeleton-carried.mjs::pictureOf,
//                     chosen by the file's sha256 like the logo's), shaped by lib/media/write.mjs::itemSource
//   emptyImageWidth   the picture's rendered width per device ({ desktop, tablet, mobile }, each tier only where it differs from the one above)
// The rules are data (data/part-look-modes.json) over the located parts emptyAddButton and emptyImage (data/part-locators.json, drawer
// group). Mama's real drawer markup for the empty state is planted; the Browse link beside the button is never the add button.
// Run: node tools/run-tests.mjs tests/fix-R146.test.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { modeInputs } from '../lib/part-look-run.mjs';
import { pictureOf } from '../lib/skeleton-carried.mjs';
import { productFor } from '../lib/site-build-cart-content.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.drawer;
const ATTRS = [ 'emptyProductId', 'emptyButtonLabel', 'emptyImageSource', 'emptyImageWidth' ];
const RULES = MODES.blocks[ 'sgs/cart' ].rules.filter( ( r ) => ATTRS.includes( r.setting ) );
const ROWS = ATTRS.map( ( attr_name ) => ( { attr_name } ) );

const PRODUCTS = [
	{ id: 31, title: 'Classic Zookie', type: 'simple', purchasable: true, path: '/product/classic/' },
	{ id: 77, title: 'Taster Trio', type: 'simple', purchasable: true, path: '/product/taster-trio/' },
];
const inst = ( over = {} ) => ( { key: 'k', tag: 'button', text: '', box: { w: 100, h: 40, x: 0, y: 0 }, styles: {}, ...over } );
const run = ( reads, extra = {} ) => evaluateModes( { block: 'sgs/cart', rules: RULES, rows: ROWS, reads, ...extra } );
const at = ( list ) => ( { 1440: list, 768: list, 375: list } );
const valueOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr )?.value;
const wrote = ( out, attr ) => out.writes.some( ( w ) => w.attr === attr );
const BUTTON = { emptyAddButton: at( [ inst( { text: 'Add a Taster Trio · £5' } ) ] ) };

// ---------------------------------------------------------------- emptyProductId

test( 'a button that adds a product writes the id of the site product its words name', () => {
	const out = run( BUTTON, { products: PRODUCTS } );
	assert.equal( valueOf( out, 'emptyProductId' ), 77, JSON.stringify( out ) );
} );

test( 'the product lookup is productFor\'s: a name in other letter case still names the one product', () => {
	assert.equal( productFor( PRODUCTS, 'taster trio' ).id, 77 );
	const out = run( { emptyAddButton: at( [ inst( { text: 'Add a taster TRIO · £5' } ) ] ) }, { products: PRODUCTS } );
	assert.equal( valueOf( out, 'emptyProductId' ), 77 );
} );

test( 'control: two products with the name, none with it, or no product list write no id and say why', () => {
	const two = run( BUTTON, { products: [ ...PRODUCTS, { ...PRODUCTS[ 1 ], id: 78 } ] } );
	assert.equal( wrote( two, 'emptyProductId' ), false );
	assert.match( JSON.stringify( two.gaps ), /2 products titled/ );
	const none = run( { emptyAddButton: at( [ inst( { text: 'Shop sunglasses' } ) ] ) }, { products: PRODUCTS } );
	assert.equal( wrote( none, 'emptyProductId' ), false );
	assert.match( none.gaps[ 0 ].what, /no product titled "Shop sunglasses"/ );
	const unread = run( BUTTON, { products: null } );
	assert.equal( wrote( unread, 'emptyProductId' ), false );
	assert.equal( unread.gaps.some( ( g ) => 'emptyProductId' === g.setting ), true );
	assert.equal( wrote( run( {}, { products: PRODUCTS } ), 'emptyProductId' ), false, 'no button drawn writes nothing' );
} );

test( 'the site\'s products are read only when a button adds one, and once', () => {
	let calls = 0;
	const lazy = () => ( calls++, PRODUCTS );
	run( {}, { products: lazy } );
	assert.equal( calls, 0 );
	run( BUTTON, { products: lazy } );
	assert.equal( calls, 1 );
	const noName = run( { emptyAddButton: at( [ inst( { text: '£5' } ) ] ) }, { products: lazy } );
	assert.equal( calls, 1, 'words that name no product read no products' );
	assert.match( noName.gaps[ 0 ].what, /name no product/ );
} );

// ---------------------------------------------------------------- emptyButtonLabel

test( 'the button\'s words are its label with the price put back as the {price} token', () => {
	const out = run( BUTTON, { products: PRODUCTS } );
	assert.equal( valueOf( out, 'emptyButtonLabel' ), 'Add a Taster Trio · {price}' );
} );

test( 'a button whose words carry no price keeps its words as the label', () => {
	const out = run( { emptyAddButton: at( [ inst( { text: 'Add a Taster Trio' } ) ] ) }, { products: PRODUCTS } );
	assert.equal( valueOf( out, 'emptyButtonLabel' ), 'Add a Taster Trio' );
} );

test( 'control: a label is written only where the product is (the block prints no button without one)', () => {
	const out = run( { emptyAddButton: at( [ inst( { text: 'Shop sunglasses' } ) ] ) }, { products: PRODUCTS } );
	assert.equal( wrote( out, 'emptyProductId' ), false );
	assert.equal( wrote( out, 'emptyButtonLabel' ), false );
} );

// ---------------------------------------------------------------- emptyImageSource and emptyImageWidth

const PICTURE = { emptyImage: { 1440: [ inst( { tag: 'img', src: 'assets/logo-round.png', box: { w: 120, h: 120, x: 0, y: 0 } } ) ], 768: [ inst( { tag: 'img', src: 'assets/logo-round.png', box: { w: 120, h: 120, x: 0, y: 0 } } ) ], 375: [ inst( { tag: 'img', src: 'assets/logo-round.png', box: { w: 90, h: 90, x: 0, y: 0 } } ) ] } };
const HIT = { hit: { id: 9, url: 'https://shop.test/wp-content/uploads/logo-round.png', asset: 'assets/logo-round.png' } };

test( 'a picture the draft draws writes the attachment of its file as the Source', () => {
	const asked = [];
	const out = run( PICTURE, { pictures: ( src ) => ( asked.push( src ), HIT ) } );
	assert.deepEqual( valueOf( out, 'emptyImageSource' ), { desktop: { kind: 'image', id: 9, url: HIT.hit.url, mime: 'image/png' } } );
	assert.deepEqual( asked, [ 'assets/logo-round.png' ] );
} );

test( 'a picture drawn at a width writes that width per device, each tier only where it differs from the one above', () => {
	const out = run( PICTURE, { pictures: () => HIT } );
	assert.deepEqual( valueOf( out, 'emptyImageWidth' ), { desktop: '120px', mobile: '90px' } );
	const flat = run( { emptyImage: at( [ inst( { tag: 'img', src: 'a.png', box: { w: 120, h: 80, x: 0, y: 0 } } ) ] ) }, { pictures: () => HIT } );
	assert.deepEqual( valueOf( flat, 'emptyImageWidth' ), { desktop: '120px' } );
} );

test( 'control: a picture with no uploaded file writes no Source and says so; no picture drawn writes neither setting', () => {
	const out = run( PICTURE, { pictures: () => ( { reason: 'assets/logo-round.png is not in the media map' } ) } );
	assert.equal( wrote( out, 'emptyImageSource' ), false );
	assert.match( JSON.stringify( out.gaps ), /not in the media map/ );
	const none = run( {}, { pictures: () => HIT } );
	assert.equal( none.writes.length, 0 );
	const unresolved = run( PICTURE, {} );
	assert.equal( wrote( unresolved, 'emptyImageSource' ), false );
	assert.equal( unresolved.gaps.some( ( g ) => 'emptyImageSource' === g.setting ), true );
} );

test( 'control: a picture that is a different file at another width writes no Source and says so', () => {
	const split = { emptyImage: { ...PICTURE.emptyImage, 375: [ inst( { tag: 'img', src: 'assets/other.png', box: { w: 90, h: 90, x: 0, y: 0 } } ) ] } };
	const out = run( split, { pictures: () => HIT } );
	assert.equal( wrote( out, 'emptyImageSource' ), false );
	assert.match( out.gaps.find( ( g ) => 'emptyImageSource' === g.setting ).what, /different file at different widths/ );
} );

test( 'control: a picture the draft draws at no readable size writes no width', () => {
	const out = run( { emptyImage: at( [ inst( { tag: 'img', src: 'a.png', box: { w: 0, h: 0, x: 0, y: 0 } } ) ] ) }, { pictures: () => HIT } );
	assert.equal( wrote( out, 'emptyImageWidth' ), false );
} );

// ---------------------------------------------------------------- the media-map lookup (the same one the logo uses)

// A client folder with one draft file (sites/zk/handoff/assets/logo-round.png) and its media-map entry on site zk-test.
function plant() {
	const repo = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'r146-' ) );
	const handoff = path.join( repo, 'sites', 'zk', 'handoff', 'assets' );
	fs.mkdirSync( handoff, { recursive: true } );
	fs.mkdirSync( path.join( repo, 'sites', 'zk', 'build' ), { recursive: true } );
	const bytes = Buffer.from( 'logo-bytes' );
	fs.writeFileSync( path.join( handoff, 'logo-round.png' ), bytes );
	const sha256 = crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' );
	fs.writeFileSync( path.join( repo, 'sites', 'zk', 'build', 'media-map.json' ), JSON.stringify( { sites: { 'zk-test': { files: [ { asset: 'assets/logo-round.png', sha256, id: 9, url: 'https://shop.test/u/logo-round.png' } ] } } } ) );
	return { repo, file: path.join( handoff, 'logo-round.png' ) };
}

test( 'pictureOf finds the media-map attachment by the sha256 of the draft file the src names', () => {
	const { repo, file } = plant();
	const got = pictureOf( { repo, client: 'zk', site: 'zk-test', src: './assets/logo-round.png?v=2' } );
	assert.deepEqual( got, { hit: { id: 9, url: 'https://shop.test/u/logo-round.png', asset: 'assets/logo-round.png' } } );
	assert.match( pictureOf( { repo, client: 'zk', site: 'zk-test', src: 'assets/other.png' } ).reason, /not a file of the draft/ );
	assert.match( pictureOf( { repo, client: 'zk', site: 'zk-test', src: 'https://cdn.test/x.png' } ).reason, /not a file of the draft/ );
	fs.writeFileSync( file, Buffer.from( 'changed' ) );
	assert.match( pictureOf( { repo, client: 'zk', site: 'zk-test', src: 'assets/logo-round.png' } ).reason, /not in the media map/ );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

// ---------------------------------------------------------------- the part-look run hands the rules the site's products and uploads

test( 'modeInputs reads the site\'s products through the product reader and the pictures through the media map; no site gives neither', () => {
	assert.deepEqual( modeInputs( { client: 'zk', site: null } ), { products: null, pictures: null } );
	const seen = [];
	const { products, pictures } = modeInputs( { client: 'zk', site: 'local-zk', runPhp: ( php ) => ( seen.push( php ), `notice\n${ JSON.stringify( { products: PRODUCTS } ) }` ) } );
	assert.equal( seen.length, 0, 'nothing is read until a rule asks' );
	assert.deepEqual( products(), PRODUCTS );
	assert.match( seen[ 0 ], /post_type' => 'product'/ );
	assert.match( pictures( 'assets/x.png' ).reason, /media-map\.json does not exist/ );
	const { repo } = plant();
	assert.equal( modeInputs( { repo, client: 'zk', site: 'zk-test' } ).pictures( 'assets/logo-round.png' ).hit.id, 9, 'the picture is looked up for the run\'s site' );
	fs.rmSync( repo, { recursive: true, force: true } );
	const down = modeInputs( { client: 'zk', site: 'local-zk', runPhp: () => { throw new Error( 'no site contact' ); } } );
	assert.equal( down.products(), null );
} );

// ---------------------------------------------------------------- the locators, on the real drawer markup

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

// Mama's SiteHeader empty state, as drawn: the round logo, the heading, the line, the add button and the Browse link.
const MAMAS = `<aside style="width:420px;height:700px;display:flex;flex-direction:column"><div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px 28px;gap:14px"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" style="width:120px;height:auto"><div style="font-size:26px">Your basket is empty</div><p style="max-width:300px">New to Zookies? The Taster Trio is 3 cookies for £5, postage included.</p><button style="height:56px;padding:0 28px">Add a Taster Trio · £5</button><a href="/shop/" style="padding:10px">Browse the shop</a></div></aside>`;
const EYE = `<aside style="width:420px;height:700px"><div style="text-align:center;padding:60px 0"><div style="font-size:26px;margin-bottom:8px">Nothing in here yet.</div><button style="margin-top:12px;min-height:44px">Shop sunglasses</button></div></aside>`;

async function read( html, names ) {
	await page.setContent( html );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: { ...G.anchors, drawer: { from: 'page', match: { tag: [ 'aside' ] } } }, parts: G.parts }, names, props: READ_PROPS, pages: {} } );
	return Object.fromEntries( names.map( ( n ) => [ n, at( found[ n ] || [] ) ] ) );
}

test( 'the drawer locators place the add button, not the Browse link, and the picture with its drawn width', async () => {
	const reads = await read( MAMAS, [ 'emptyAddButton', 'emptyImage', 'emptyLink' ] );
	assert.deepEqual( reads.emptyAddButton[ 1440 ].map( ( i ) => i.text ), [ 'Add a Taster Trio · £5' ] );
	assert.equal( reads.emptyImage[ 1440 ].length, 1 );
	assert.equal( reads.emptyImage[ 1440 ][ 0 ].tag, 'img' );
	assert.match( reads.emptyImage[ 1440 ][ 0 ].src, /^data:image\/gif/ );
	assert.equal( reads.emptyImage[ 1440 ][ 0 ].box.w, 120 );
	const out = run( reads, { products: PRODUCTS, pictures: () => HIT } );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ).sort(), [ 'emptyButtonLabel', 'emptyImageSource', 'emptyImageWidth', 'emptyProductId' ] );
	assert.equal( valueOf( out, 'emptyImageWidth' ).desktop, '120px' );
	assert.equal( valueOf( out, 'emptyProductId' ), 77 );
} );

test( 'control: a draft whose empty state has a button that is not a product and no picture writes none of the four', async () => {
	const reads = await read( EYE, [ 'emptyAddButton', 'emptyImage' ] );
	assert.equal( reads.emptyImage[ 1440 ].length, 0 );
	const out = run( reads, { products: PRODUCTS, pictures: () => HIT } );
	assert.equal( out.writes.length, 0, JSON.stringify( out.writes ) );
} );
