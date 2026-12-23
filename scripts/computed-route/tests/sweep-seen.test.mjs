// The group check compares what is painted, not which property or element paints it (lib/sweep-visible.mjs, lib/sweep-pointer.mjs,
// lib/leftovers-visible.mjs::stateTimings, lib/ledger-cart.mjs): each case is one difference of markup a visitor cannot see (no row) beside the
// real difference of the same kind (a row).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { readPage, UnreadError } from '../lib/ledger-page.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { mockCartOn } from '../lib/ledger-cart.mjs';
import { visibleState, visibleCells, noticedMarkdown, drawnApart, rankLedgerRows, RULE_BARE_LINK, RULE_SAME_LOOK, RULE_PLACEHOLDER, RULE_CREDIT, RULE_SPLIT_TOGGLE, RULE_CLOSE_CROSS } from '../lib/sweep-visible.mjs';

const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sweep-seen-' ) );
let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );
let n = 0;
const file = ( body ) => {
	const f = path.join( dir, `${ n++ }.html` );
	fs.writeFileSync( f, `<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;font:14px Arial">${ body }` );
	return pathToFileURL( f ).href;
};
const read = ( body, opts = {} ) => readPage( browser, file( body ), 1440, [], { visible: {}, settleMs: 50, actSettleMs: 50, ...opts } );
const state = async ( draft, live, opts ) => {
	const [ d, l ] = await Promise.all( [ read( draft, opts ), read( live, opts ) ] );
	return visibleState( { 1440: { draft: d, live: l } }, [ 1440 ] )[ 1440 ];
};
const shown = ( v ) => v.rows.filter( ( r ) => ! r.technical );
const props = ( v ) => shown( v ).map( ( r ) => r.prop ?? `${ r.what } ${ r.type }` );
const none = ( v ) => assert.deepEqual( shown( v ), [], JSON.stringify( shown( v ) ) );

// A card drawn as one link, and the same card as a box with a transparent link stretched over it.
const LOOK = 'text-decoration:none;display:block;box-sizing:border-box;width:200px;height:100px;border:2px solid #222;background:#fdd;color:#222;position:relative;margin:20px';
const linkCard = `<style>a{${ LOOK };transition:transform .3s,box-shadow .3s}a:active{transform:translate(-3px,-3px);box-shadow:5px 5px 0 #222}</style><a href="#">For me</a>`;
const boxCard = ( press ) => `<style>div{${ LOOK };transition:--tx .3s,box-shadow .3s;translate:var(--tx,0px) var(--tx,0px)}div:active{${ press }}a{position:absolute;inset:0}</style><div>For me<a href="#" aria-label="For me"></a></div>`;

test( 'MUST FAIL: a stretched link\'s looks are those of the card it covers, and a movement a custom property drives keeps its timing', async () => {
	none( await state( linkCard, boxCard( '--tx:-3px;box-shadow:5px 5px 0 #222' ) ) );
} );
test( 'a card that does not answer the press is still a row, and one that answers more slowly is a timing row', async () => {
	assert.ok( props( await state( linkCard, boxCard( '' ) ) ).includes( 'active transform' ) );
	const slow = await state( linkCard, boxCard( '--tx:-3px;box-shadow:5px 5px 0 #222' ).replace( '--tx .3s', '--tx .8s' ) );
	assert.deepEqual( props( slow ).sort(), [ 'active ground movement timing', 'active transform timing' ] );
} );

const PILL = 'box-sizing:border-box;width:140px;height:44px;border:2px solid #222;border-radius:22px;padding:0;font:14px Arial;color:#222';
const pill = `<style>button{${ PILL };margin:20px;background:#ffd;box-shadow:3px 3px 0 #222;transition:transform .2s,box-shadow .2s}button:hover{transform:translate(-2px,-2px);box-shadow:5px 5px 0 #222}</style><button>Basket</button>`;
const wrapped = ( { ground = '#ffd', timing = 'box-shadow .2s' } = {} ) => `<style>div{width:140px;height:44px;margin:20px;transition:translate .2s}div:hover{translate:-2px -2px}
button{${ PILL };position:relative;background:none;box-shadow:3px 3px 0 #222;transition:${ timing };z-index:0}button::after{content:"";position:absolute;inset:0;border-radius:20px;background:${ ground };z-index:-1}button:hover{box-shadow:5px 5px 0 #222}</style><div><button>Basket</button></div>`;

test( 'MUST FAIL: a button moved by its wrapper, its ground painted by a layer inside its lines, looks as one button', async () => {
	none( await state( pill, wrapped() ) );
} );
// The wrapper also holds a closed panel with controls of its own.
const holding = () => wrapped().replace( '</button></div>', '</button><div style="display:none"><button>Close</button></div></div>' ).replace( 'div{width:140px', 'body>div{width:140px' ).replace( 'div:hover{', 'body>div:hover{' );
test( 'MUST FAIL: a moving wrapper is read although it holds a closed panel\'s controls', async () => {
	none( await state( pill, holding() ) );
} );
test( 'another ground colour, or a shadow that no longer eases, is still a row', async () => {
	assert.ok( props( await state( pill, wrapped( { ground: '#cfc' } ) ) ).includes( 'colour' ) );
	assert.deepEqual( props( await state( pill, wrapped( { timing: 'none' } ) ) ), [ 'hover box-shadow timing' ] );
} );

test( 'MUST FAIL: a line colour on a side with no line, and the colour of a box with no words, are not looks', async () => {
	const a = ( css ) => `<style>a{display:block;width:200px;padding:8px;color:#000;border-right:0 solid #000}${ css }</style><a href="#">Shop</a>`;
	none( await state( a( '' ), a( 'a:hover{border-right-color:#f00}' ) ) );
	const lined = await state( a( 'a{border-right-width:3px}' ), a( 'a{border-right-width:3px}a:hover{border-right-color:#f00}' ) );
	assert.deepEqual( props( lined ), [ 'hover border-right-color' ] );
} );

const nudge = ( css ) => `<style>a{display:block;width:200px;padding:8px 0;color:#000;transition:padding-left .25s,translate .25s}${ css }</style><a href="#">Gifts</a>`;
test( 'MUST FAIL: words slid by padding and words slid by translate are one movement', async () => {
	none( await state( nudge( 'a:hover{padding-left:8px}' ), nudge( 'a:hover{translate:8px 0}' ) ) );
} );
test( 'another distance or timing is a row, and so is a line under the words that only one side moves', async () => {
	assert.deepEqual( props( await state( nudge( 'a:hover{padding-left:8px}' ), nudge( 'a:hover{translate:4px 0}' ) ) ), [ 'hover transform' ] );
	assert.deepEqual( props( await state( nudge( 'a:hover{padding-left:8px}' ), nudge( 'a{transition-duration:.6s}a:hover{translate:8px 0}' ) ) ), [ 'hover transform timing' ] );
	const line = 'a{border-bottom:1px solid #000}';
	assert.deepEqual( props( await state( nudge( `${ line }a:hover{padding-left:8px}` ), nudge( `${ line }a:hover{translate:8px 0}` ) ) ), [ 'hover ground movement' ] );
} );

const open = { act: async ( page ) => ( await page.click( '#b' ), {} ) };
const words = Array.from( { length: 30 }, ( _, i ) => `<p style="margin:4px;color:#222">words behind the panel line ${ i }</p>` ).join( '' );
const panel = ( scrim, inside = '' ) => `<button id="b" onclick="document.getElementById('s').style.display='block'">Menu</button>${ words }<div id="s" style="display:none"><div style="position:fixed;inset:0;${ scrim }"></div>
<aside style="position:fixed;top:0;left:0;width:300px;height:400px;overflow:auto;background:#fff">${ inside }</aside></div>`;
test( 'MUST FAIL: a dimming made by opacity is the dimming, not an extra ground', async () => {
	none( await state( panel( 'background:rgba(40,20,10,.45)' ), panel( 'background:rgb(40,20,10);opacity:.45' ), open ) );
} );
test( 'a darker dimming is still a row', async () => {
	assert.deepEqual( shown( await state( panel( 'background:rgba(40,20,10,.45)' ), panel( 'background:rgb(40,20,10);opacity:.7' ), open ) ).map( ( r ) => r.type ), [ 'dimming' ] );
} );

const X = '<svg width="14" height="14" viewBox="0 0 14 14" style="display:block"><path d="M2 2L12 12M12 2L2 12" stroke="#000" stroke-width="2"/></svg>';
const O = '<svg width="14" height="14" viewBox="0 0 14 14" style="display:block"><circle cx="7" cy="7" r="5" fill="none" stroke="#000" stroke-width="2"/></svg>';
const low = ( icon, tail = 0 ) => `<div style="height:600px"></div><div style="margin-left:40px">${ icon }</div><div style="height:${ tail }px"></div>`;
test( 'MUST FAIL: a drawing low in a scrolling panel is photographed where it stands, not on a page laid out again', async () => {
	// The clone's panel is taller inside than it shows; the draft's is not.
	const v = await state( panel( 'background:rgba(0,0,0,.4)', low( X ) ), panel( 'background:rgba(0,0,0,.4)', low( X, 900 ) ), open );
	assert.deepEqual( props( v ).filter( ( p ) => 'drawing' === p ), [], JSON.stringify( v.rows ) );
} );
test( 'MUST FAIL: a picture with more ink than an argument list takes is still drawn', async () => {
	const big = '<svg width="900" height="600" viewBox="0 0 9 6" style="display:block"><rect x="1" y="1" width="7" height="4" fill="#000"/></svg>';
	const v = await state( big, big );
	assert.equal( v.error, undefined );
	none( v );
} );
test( 'another shape there is still a row, and the two shapes are far apart', async () => {
	const v = await state( panel( 'background:rgba(0,0,0,.4)', low( X ) ), panel( 'background:rgba(0,0,0,.4)', low( O ) ), open );
	assert.ok( props( v ).includes( 'drawing' ), JSON.stringify( v.rows ) );
	assert.equal( drawnApart( { w: 3, h: 1, px: [ 0, 1, 0 ] }, { w: 3, h: 1, px: [ 0, 1, 0 ] } ), 0 );
} );

const count = ( markup ) => `<button id="b" onclick="document.getElementById('n').textContent='1'">Add</button>${ markup }`;
const DOT = 'width:20px;height:20px;background:#e88;margin:20px';
test( 'MUST FAIL: a count that changes inside a painted element is new with its ground on both sides', async () => {
	none( await state( count( `<div style="${ DOT }"><span id="n">0</span></div>` ), count( `<div id="n" style="${ DOT }">0</div>` ), open ) );
} );
const field = ( v ) => `<div style="margin:20px;width:100px;height:40px;position:relative">${ v }</div>`;
const span = field( '<span style="position:absolute;left:0;right:0;top:12px;text-align:center;line-height:17px">1</span>' );
const input = ( v ) => field( `<input aria-label="Quantity" value="${ v }" style="width:100px;height:40px;padding:0;border:0;text-align:center;font:14px/17px Arial;background:none;color:#000">` );
test( 'MUST FAIL: a number in a field and the same number as words are the same words', async () => {
	const v = await state( span, input( 1 ) );
	assert.deepEqual( props( v ), [], JSON.stringify( v.rows ) );
	assert.deepEqual( v.rows.map( ( r ) => r.technical ), [ RULE_BARE_LINK ] );
} );
test( 'another number is still a row', async () => {
	assert.ok( props( await state( span, input( 7 ) ) ).some( ( p ) => [ 'words', 'missing words' ].includes( p ) ) );
} );

const logo = '<div style="width:80px;height:40px;background:#c00;color:#fff">Logo</div>';
const over = ( css ) => `<style>.l{position:relative;width:80px}a{position:absolute;inset:0}${ css }</style><div class="l">${ logo }<a href="#" aria-label="Home"></a></div>`;
test( 'MUST FAIL: a link with no look of its own round content both sides draw is kept apart as technical', async () => {
	const v = await state( logo, over( '' ) );
	none( v );
	assert.deepEqual( v.rows.map( ( r ) => r.technical ), [ RULE_BARE_LINK ] );
} );
test( 'such a link that answers the pointer is a row', async () => {
	assert.deepEqual( props( await state( logo, over( '.l:hover{box-shadow:0 0 0 3px #000}' ) ) ), [ 'extra control' ] );
} );

test( 'MUST FAIL: a mocked basket read as filled by an act is empty until then', async () => {
	let handler;
	const page = { route: async ( _, h ) => ( handler = h ) };
	const ask = async () => {
		let body;
		await handler( { request: () => ( { method: () => 'GET', url: () => 'http://x/wp-json/wc/store/v1/cart' } ), fulfill: ( r ) => ( body = JSON.parse( r.body ) ) } );
		return body.items_count;
	};
	const fill = await mockCartOn( page, [ { name: 'A', details: [], price: 500, qty: 1, image: '' } ], { later: true } );
	assert.equal( await ask(), 0 );
	fill();
	assert.equal( await ask(), 1 );
	await mockCartOn( page, 2 );
	assert.equal( await ask(), 2 );
} );

test( 'MUST FAIL: one difference seen in two places is one row naming both, and two differences stay two', () => {
	const row = ( surface, st, live ) => ( { surface, state: st, widths: [ 375 ], type: 'words', what: 'differs', prop: 'letter-spacing', label: 'Your basket', draft: 0, live } );
	const md = noticedMarkdown( { noticed: [ row( 'header', 'expand-1', -0.36 ), { ...row( 'drawer-menu', 'open', -0.36 ), widths: [ 768 ] }, row( 'header', 'rest', -1 ) ] } );
	const lines = md.split( '## Technical' )[ 0 ].split( '\n' ).filter( ( l ) => l.startsWith( '- ' ) );
	assert.equal( lines.length, 2, md );
	assert.match( lines[ 0 ], /\[375\/768\] \(also in drawer-menu, open\)$/ );
} );

// The ledger's own property rows of a state, beside what the pointer compare read of the control holding the element.
const ledger = ( rows ) => ( { reads: [ { state: 'rest' } ], visible: { rest: { 1440: { looked: [ { x: 0, y: 0, w: 100, h: 40 } ], rows } } }, rows: [ { ref: 'a', part: '::after', property: '::after background-color', state: 'hover', widths: [ 1440 ], draft: 'red', live: { value: 'none', box: { x: 2, y: 2, w: 96, h: 36 } } } ] } );
test( 'MUST FAIL: a property of part of a control whose painted look matches is not noticed', () => {
	assert.deepEqual( rankLedgerRows( ledger( [] ), [], 'header' ).technical.map( ( r ) => r.technical ), [ RULE_SAME_LOOK ] );
} );
test( 'it stays noticed where no control holding it was compared', () => {
	const elsewhere = ledger( [] );
	elsewhere.visible.rest[ 1440 ].looked = [ { x: 500, y: 0, w: 100, h: 40 } ];
	assert.equal( rankLedgerRows( elsewhere, [], 'header' ).hover.length, 1 );
} );
test( 'MUST FAIL: only a control paired and read on both sides counts as compared', async () => {
	const one = '<style>a:hover{color:#f00}</style><a href="#">Shop</a>';
	assert.equal( ( await state( one, one ) ).looked.length, 1 );
	assert.equal( ( await state( one, '<span>Shop</span>' ) ).looked.length, 0 );
} );

test( 'MUST FAIL: a state the clone has no action for is uncompared only where the draft shows something of the surface\'s own', () => {
	const run = ( things ) => visibleState( { 768: { draft: { __visible: { things, viewport: { w: 768, h: 900 } } }, live: { __visible: { things: [], viewport: { w: 768, h: 900 } }, __act: { log: [] } } } }, [ 768 ] )[ 768 ];
	const thing = { tag: 'span', cls: '', label: 'x', box: { x: 0, y: 0, w: 10, h: 10 }, fade: 1, ledger: [] };
	assert.equal( run( [ { ...thing, outside: true } ] ).error, undefined );
	assert.equal( run( [ thing ] ).uncompared, 1 );
} );

// A shape that drifts for ever, started part way through (`delay: -Ns`, a different N on each load).
const drift = ( delay, far = 40 ) => `<div id="r" style="width:40px;height:40px;margin:60px;border:2px solid #c00;border-radius:50%"></div><script>document.getElementById('r').animate([{translate:'0 0',scale:1},{translate:'${ far }px 0',scale:1.3}],{duration:4000,delay:${ delay },iterations:Infinity,direction:'alternate'})</script>`;
test( 'MUST FAIL: two shapes drifting on the same path, started at different moments, are one picture', async () => {
	none( await state( drift( -1000 ), drift( -3000 ) ) );
} );
test( 'a shape that starts somewhere else is still a row', async () => {
	assert.ok( shown( await state( drift( -1000 ), drift( -3000 ).replace( 'margin:60px', 'margin:90px' ) ) ).length );
} );

const lift = ( px, extra = '' ) => `<style>a{display:inline-block;margin:20px;transition:translate .2s;color:#000}a:hover{translate:0 ${ px }px}span{display:inline-block;transition:translate .2s}a:hover span{translate:0 -.4px}${ extra }</style><a href="#"><span>Shop now</span></a>`;
test( 'MUST FAIL: pieces that settle within a pixel and a half of each other make one pose', async () => {
	none( await state( lift( -3 ), lift( -4 ) ) );
} );
test( 'a pose only one side reaches is a row that names just that pose', async () => {
	const row = shown( await state( lift( -3 ), lift( -9 ) ) ).find( ( r ) => 'hover transform' === r.prop );
	assert.ok( row && /,-9/.test( row.live ) && ! /,-9/.test( row.draft ), JSON.stringify( row ) );
} );

const bar = ( extra ) => `<nav style="display:flex;gap:4px;margin:20px"><a href="#" style="color:#000">About</a>${ extra }</nav>`;
const toggle = ( label, attrs ) => bar( `<button aria-label="${ label }" ${ attrs } style="width:24px;height:20px;border:0;padding:0;background:none"></button>` );
test( 'MUST FAIL: the separate button that opens a link\'s submenu is not noticed', async () => {
	const v = await state( bar( '' ), toggle( 'Show submenu for About', 'aria-expanded="false"' ) );
	none( v );
	assert.ok( v.rows.some( ( r ) => r.technical === RULE_SPLIT_TOGGLE ) );
} );
test( 'another button beside the link, or one that opens nothing, is still a row', async () => {
	assert.ok( props( await state( bar( '' ), toggle( 'Search', 'aria-expanded="false"' ) ) ).includes( 'extra control' ) );
	assert.ok( props( await state( bar( '' ), toggle( 'Show submenu for About', '' ) ) ).includes( 'extra control' ) );
} );

// The design tool's picture slot as its export draws it: an empty one holds a dashed ring and a caption in its shadow root, a filled one a credit chip.
const slot = ( filled, brand = 'Sanam' ) => `<image-slot style="display:block;margin:20px;width:140px;height:60px;position:relative"${ filled ? ' data-filled=""' : '' }></image-slot><script>document.querySelector('image-slot').attachShadow({mode:'open'}).innerHTML=${ JSON.stringify( filled
	? '<div style="width:140px;height:60px;background:#357"></div><span class="credit" style="position:absolute;left:4px;bottom:4px;font:10px Arial;background:#000;color:#fff">Photo on <a href="#" style="color:#fff">Unsplash</a></span>'
	: `<div style="width:140px;height:60px;background:#eee;color:#357;font:13px Arial">${ brand }</div><div style="position:absolute;inset:0;border:2px dashed #357"></div>` ) }</script>`;
const noPhoto = ( below = '' ) => `<div style="margin:20px;width:140px;height:60px;background:#ddd;color:#111;font:11px Arial;text-transform:uppercase">Sanam</div>${ below }`;
test( 'MUST FAIL: an empty picture slot against the clone\'s no-photo box is the design tool\'s placeholder, not a difference', async () => {
	const v = await state( slot( false ), noPhoto() );
	none( v );
	assert.ok( v.rows.length > 1 && v.rows.every( ( r ) => r.technical === RULE_PLACEHOLDER ), JSON.stringify( v.rows ) );
} );
test( 'a difference beside the slot is still a row', async () => {
	assert.ok( props( await state( `${ slot( false ) }<p>Own brands</p>`, noPhoto( '<p style="color:#c00">Own brands</p>' ) ) ).includes( 'colour' ) );
} );
test( 'MUST FAIL: the design tool\'s photo credit is its own caption', async () => {
	const v = await state( slot( true ), '<div style="margin:20px;width:140px;height:60px;background:#357"></div>' );
	none( v );
	assert.ok( v.rows.some( ( r ) => r.technical === RULE_CREDIT ), JSON.stringify( v.rows ) );
} );
test( 'MUST FAIL: the hundreds of rows of one design-tool rule are one counted line', () => {
	const row = ( n ) => ( { surface: 's', state: 'open', widths: [ 375 ], type: 'words', what: 'missing', label: `L${ n }`, draft: `L${ n }`, live: 'nothing', technical: RULE_PLACEHOLDER } );
	const md = noticedMarkdown( { technical: [ 1, 2, 3 ].map( row ) } );
	assert.equal( md.split( '\n' ).filter( ( l ) => l.startsWith( '- ' ) ).length, 1, md );
	assert.match( md, /and 2 more like it/ );
} );

const bars = ( colour = '#111' ) => `<div style="position:relative;margin:20px;width:24px;height:24px">${ [ 45, -45 ].map( ( d ) => `<span style="position:absolute;left:3px;top:11px;width:18px;height:2px;background:${ colour };rotate:${ d }deg"></span>` ).join( '' ) }</div>`;
const cross = ( at = 20 ) => `<div style="margin:${ at }px;width:24px;height:24px"><svg width="24" height="24" viewBox="0 0 24 24" style="display:block"><path d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5" stroke="#111" stroke-width="2"/></svg></div>`;
test( 'MUST FAIL: a cross of two turned bars and a cross icon in its place are one picture', async () => {
	const v = await state( bars(), cross() );
	none( v );
	assert.ok( v.rows.some( ( r ) => r.technical === RULE_CLOSE_CROSS ), JSON.stringify( v.rows ) );
} );
test( 'an icon standing somewhere else is still rows', async () => {
	assert.ok( shown( await state( bars(), cross( 60 ) ) ).length );
} );

const photo = ( name ) => `<img src="${ name }.svg" style="width:80px;height:80px;margin:20px">`;
test( 'MUST FAIL: a stock photo uploaded under another word is the same picture, and another stock photo is not', async () => {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="60" height="60" fill="#357"/></svg>';
	[ 'photo-1563379091339-03b21ab4a4f8', 'stock-1563379091339-03b21ab4a4f8', 'stock-1500000000000-aaaaaaaaaaaa' ].forEach( ( n ) => fs.writeFileSync( path.join( dir, `${ n }.svg` ), svg ) );
	none( await state( photo( 'photo-1563379091339-03b21ab4a4f8' ), photo( 'stock-1563379091339-03b21ab4a4f8' ) ) );
	assert.deepEqual( props( await state( photo( 'photo-1563379091339-03b21ab4a4f8' ), photo( 'stock-1500000000000-aaaaaaaaaaaa' ) ) ), [ 'picture' ] );
} );
test( 'MUST FAIL: a control in a shadow tree has no looks to read, and is no error', async () => {
	const v = await state( slot( true ), slot( true ) );
	assert.equal( v.lookError, undefined );
	assert.equal( v.unhovered, 0 );
} );

// A photograph in its frame: cut by the frame on one side, sized to it on the other, the frame's own ground under it on both.
const jpg = ( h, ground ) => `<div style="margin:20px;width:120px;height:60px;overflow:hidden;background:${ ground }"><img src="shot.svg?x.jpg" data-jpg style="display:block;width:120px;height:${ h }px;object-fit:cover"></div>`;
const shotFile = () => fs.writeFileSync( path.join( dir, 'shot.jpg' ), Buffer.from( '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64' ) );
const framed = ( h, ground ) => jpg( h, ground ).replace( 'shot.svg?x.jpg', 'shot.jpg' );
test( 'MUST FAIL: a photograph cut by its frame is the size of what shows, and the ground under it is not seen', async () => {
	shotFile();
	none( await state( framed( 140, '#888' ), framed( 60, '#eee' ) ) );
} );
test( 'a frame of another height is still a row', async () => {
	shotFile();
	assert.ok( props( await state( framed( 140, '#888' ), framed( 140, '#888' ).replace( 'height:60px', 'height:100px' ) ) ).includes( 'size' ) );
} );

const field2 = ( css ) => `<style>a{display:block;width:120px;margin:30px;color:#000;outline:0}${ css }</style><a href="#">Home</a>`;
test( 'MUST FAIL: a focus ring drawn as a spread shadow is the focus ring, and a focus colour is still a row', async () => {
	none( await state( field2( '' ), field2( 'a:focus-visible{box-shadow:0 0 0 6px rgba(231,215,104,.2)}' ) ) );
	assert.deepEqual( props( await state( field2( '' ), field2( 'a:focus-visible{color:#fff}' ) ) ), [ 'focus color' ] );
} );

// A link whose words state a colour of their own, with words for a screen reader inside a turning icon.
const gold = ( hover, word = 'style="color:#b80"' ) => `<style>a{display:inline-block;margin:30px;color:#000;transition:rotate .2s}a:hover{rotate:-8deg}.sr{position:absolute;width:1px;height:1px;overflow:hidden;left:30px;top:20px}${ hover }</style><a href="#" aria-label="Home"><span ${ word }>Home</span></a>`;
test( 'MUST FAIL: a link\'s colour change its words do not take paints nothing', async () => {
	none( await state( gold( '' ), gold( 'a:hover{color:#f00}' ) ) );
} );
test( 'the colour change its words do take is still a row', async () => {
	assert.ok( props( await state( gold( '', '' ), gold( 'a:hover{color:#f00}', '' ) ) ).includes( 'hover color' ) );
} );
test( 'MUST FAIL: words for a screen reader that move with their parent are no pose of the control', async () => {
	const icon = ( extra ) => gold( '' ).replace( '>Home</span></a>', `>Home</span>${ extra }</a>` );
	none( await state( icon( '' ), icon( '<span class="sr">LinkedIn profile</span>' ) ) );
} );
const narrow = ( css ) => `<style>a{display:block;margin:30px;width:200px;color:#000}a div{transition:padding-left .2s,translate .2s;width:100%;box-sizing:border-box}${ css }</style><a href="#"><div>Our Story</div></a>`;
test( 'MUST FAIL: a box with no ground that narrows as its words slide is the slide alone', async () => {
	none( await state( narrow( 'a:hover div{translate:6px 0}' ), narrow( 'a div{width:auto;box-sizing:content-box}a:hover div{padding-left:6px}' ) ) );
} );

test( 'MUST FAIL: a read that never answers is ended and names its address, width and state', { timeout: 60000 }, async () => {
	const url = file( '<p>words</p>' );
	await assert.rejects( readPage( browser, url, 800, [], { settleMs: 50, limitMs: 6000, label: 'header, state open', evaluate: [ () => new Promise( () => {} ), null ] } ), ( e ) => e instanceof UnreadError && e.message.includes( url ) && /at 800px, header, state open/.test( e.message ) );
	// Negative control: a read that answers is returned, and the browser still reads after one was ended.
	assert.ok( ( await readPage( browser, url, 800, [], { settleMs: 50, limitMs: 30000, evaluate: [ () => 7, null ] } ) ).__eval === 7 );
} );
test( 'MUST FAIL: a page whose font stylesheet never arrives is not read in the stand-in font', { timeout: 60000 }, async () => {
	const body = '<style>@font-face{font-family:Nothing;src:url(https://fonts.gstatic.com/nothing.woff2)}p{font-family:Nothing,Arial}</style><p>words</p>';
	const ctxless = { ...browser, newContext: async ( o ) => {
		const ctx = await browser.newContext( o );
		await ctx.route( '**/fonts.gstatic.com/**', ( r ) => r.abort() );
		return ctx;
	} };
	await assert.rejects( readPage( ctxless, file( body ), 800, [], { settleMs: 50 } ), /web fonts did not load/ );
	assert.ok( await readPage( ctxless, file( '<p>words</p>' ), 800, [], { settleMs: 50 } ) );
} );

const curly = ( q ) => `<a href="#" style="display:inline-block;margin:20px;color:#000">Women${ q }s</a>`;
test( 'MUST FAIL: a curly apostrophe and a straight one are one word, and another word is still a row', async () => {
	none( await state( curly( "'" ), curly( '&#8217;' ) ) );
	assert.ok( props( await state( curly( "'" ), curly( ' ' ) ) ).length );
} );

const rule = ( size, hover ) => `<style>a{display:inline-block;margin:20px;color:#000;padding:8px;background:linear-gradient(#c00,#c00) 0 100%/${ size } no-repeat;transition:background-size .2s}a:hover{background-size:${ hover }}</style><a href="#">Pilot</a>`;
test( 'MUST FAIL: a gradient with no height paints nothing, at rest or under the pointer', async () => {
	const bare = '<a href="#" style="display:inline-block;margin:20px;color:#000;padding:8px">Pilot</a>';
	none( await state( bare, rule( '0% 0px', '100% 0px' ) ) );
	// A colour with a blue channel, so only the size of the gradient can say it paints nothing.
	none( await state( bare, rule( '0% 0px', '100% 0px' ).replace( '#c00,#c00', '#c33,#c33' ) ) );
} );
test( 'an underline that grows is still a row', async () => {
	assert.ok( props( await state( '<a href="#" style="display:inline-block;margin:20px;color:#000;padding:8px">Pilot</a>', rule( '0% 2px', '100% 2px' ) ) ).some( ( p ) => /^hover/.test( p ) ) );
} );

// One drawing (a disc) in two files: one with air round it in its frame, one without.
const glyph = ( box, ink ) => `<img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${ box }' height='${ box }'><circle cx='${ box / 2 }' cy='${ box / 2 }' r='${ ink / 2 }' fill='black'/></svg>" style="display:block;margin:${ 30 - box / 2 }px">`;
test( 'MUST FAIL: an icon with more air in its box but the same drawn shape is the same size', async () => {
	none( await state( glyph( 20, 16 ), glyph( 16, 16 ) ) );
} );
test( 'a smaller drawing is still a size row', async () => {
	assert.ok( props( await state( glyph( 20, 16 ), glyph( 20, 11 ) ) ).some( ( p ) => [ 'size', 'drawing' ].includes( p ) ) );
} );

const veil = ( stop ) => `<div style="margin:20px;width:100px;height:40px;background-image:linear-gradient(rgba(0,0,0,0),${ stop })">Panel</div>`;
test( 'MUST FAIL: a gradient of clear colours paints nothing, and one with a colour is still a row', async () => {
	const bare = '<div style="margin:20px;width:100px;height:40px">Panel</div>';
	none( await state( bare, veil( 'rgba(0,0,0,0)' ) ) );
	assert.ok( props( await state( bare, veil( 'rgba(0,0,0,.5)' ) ) ).includes( 'extra fill' ) );
	// Every colour solid, none with any blue in it.
	assert.ok( props( await state( bare, veil( '#000' ).replace( 'rgba(0,0,0,0)', '#c00' ) ) ).includes( 'extra fill' ) );
} );
test( 'MUST FAIL: a state with no clone opener that drew nothing is not applicable', () => {
	const ledgerOf = ( v ) => ( { reads: [ { state: 'expand-1', widths: [ 375 ], perWidth: { 375: {} } } ], visible: { 'expand-1': { 375: v } } } );
	assert.equal( visibleCells( 's', ledgerOf( { skipped: 'opens nothing' } ), [ 375 ] )[ 0 ].status, 'not-applicable' );
	assert.equal( visibleCells( 's', ledgerOf( { error: 'x', uncompared: 3 } ), [ 375 ] )[ 0 ].status, 'missing' );
} );
