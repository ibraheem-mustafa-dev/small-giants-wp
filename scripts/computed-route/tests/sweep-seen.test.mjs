// The group check compares what is painted, not which property or element paints it (lib/sweep-visible.mjs, lib/sweep-pointer.mjs,
// lib/leftovers-visible.mjs::stateTimings, lib/ledger-cart.mjs): each case is one difference of markup a visitor cannot see (no row) beside the
// real difference of the same kind (a row).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { readPage } from '../lib/ledger-page.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { mockCartOn } from '../lib/ledger-cart.mjs';
import { visibleState, noticedMarkdown, drawnApart, rankLedgerRows, RULE_BARE_LINK, RULE_SAME_LOOK } from '../lib/sweep-visible.mjs';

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
