// Pointer looks, the draft's basket in the clone's mock, one row per cause, a flat page's dimming and panels a hover opens (lib/sweep-pointer.mjs,
// lib/sweep-visible.mjs, lib/ledger-cart.mjs, lib/ledger-states.mjs).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { readPage } from '../lib/ledger-page.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { visibleState, visibleCells, echoes, flatRows, noticedLine, RULE_ECHO } from '../lib/sweep-visible.mjs';
import { movement, lookOfTimings } from '../lib/sweep-pointer.mjs';
import { basketLinesInPage, cartMock } from '../lib/ledger-cart.mjs';
import { hoverOpeners, hoverStates, declaredStates, stateAct, liveExpander, expanderStates, nestedStates } from '../lib/ledger-states.mjs';

const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sweep-pointer-' ) );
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
// The colours are stated at 0s, so a side changing them at once differs from no other.
const link = ( css ) => `<style>a{display:inline-block;padding:8px;color:#000;transition:transform .2s ease,color 0s,background-color 0s}${ css }</style><a href="#">Shop</a>`;
const rows = async ( a, b ) => {
	const [ d, l ] = await Promise.all( [ a, b ].map( ( body ) => readPage( browser, file( body ), 1440, [], { visible: {}, settleMs: 50 } ) ) );
	return visibleState( { 1440: { draft: d, live: l } }, [ 1440 ] )[ 1440 ];
};

test( 'MUST FAIL: an unpaired control\'s hover, focus and pressed looks are compared; a lift written as translate or as transform is one movement', async () => {
	const same = await rows( link( 'a:hover{transform:translate(0,-2px)}a:active{color:#f00}' ), link( 'a{transition-property:translate}a:hover{translate:0 -2px}a:active{color:#f00}' ) );
	assert.deepEqual( same.rows, [], JSON.stringify( same.rows ) );
	assert.equal( same.unhovered, 0 );
	const off = await rows( link( 'a:hover{transform:translate(0,-2px);background:#ff0}a:focus-visible{color:#0a0}a:active{color:#f00}' ), link( 'a:hover{transform:translate(0,-4px)}' ) );
	const props = off.rows.map( ( r ) => r.prop ).sort();
	for ( const p of [ 'hover transform', 'hover background-color', 'focus color', 'active color' ] ) {
		assert.ok( props.includes( p ), `${ p }: ${ props.join( ', ' ) }` );
	}
	// A scale moves no words, so only the property says it.
	const grown = await rows( link( 'a:hover{transform:scale(1.1)}' ), link( '' ) );
	assert.ok( grown.rows.some( ( r ) => 'hover transform' === r.prop ), JSON.stringify( grown.rows ) );
	const press = await rows( link( 'a:active{color:#f00}' ), link( '' ) );
	assert.deepEqual( press.rows.map( ( r ) => r.prop ).filter( ( p ) => p.endsWith( ' color' ) ), [ 'active color' ] );
	const slow = await rows( link( 'a:hover{transform:translate(0,-2px)}' ), link( 'a{transition-duration:.6s}a:hover{transform:translate(0,-2px)}' ) );
	assert.deepEqual( slow.rows.map( ( r ) => r.prop ), [ 'hover transform timing' ] );
} );

test( 'movement: translate and a matrix that stand in one place are equal', () => {
	assert.deepEqual( movement( { translate: '0px -2px' } ), movement( { transform: 'matrix(1, 0, 0, 1, 0, -2)' } ) );
} );

test( 'a control whose looks were not read is a missing cell', () => {
	const reads = [ { state: 'rest', widths: [ 768 ], perWidth: { 768: {} } } ];
	const c = visibleCells( 's', { reads, visible: { rest: { 768: { rows: [], things: { draft: 1, live: 1 }, loose: {}, compared: 1, unhovered: 2 } } } }, [ 768 ] );
	assert.match( c.find( ( x ) => 'missing' === x.status ).reason, /of 2 shown controls were not read/ );
} );

const BASKET = '<aside style="position:fixed;top:0;right:0;width:300px"><h2>Your basket (1)</h2><div><img src="a.png" width="40" height="40" alt=""><div><p>Trio pack</p><p>3 cookies</p><div><button>−</button><span>2</span><button>+</button></div><button>Remove</button></div><span>£5.00</span></div><div><span>Subtotal</span><span>£5.00</span></div></aside>';

test( 'MUST FAIL: the mocked basket holds the draft\'s lines: name, detail, price, quantity and picture', async () => {
	const p = await browser.newPage();
	await p.goto( file( BASKET ) );
	const lines = await p.evaluate( basketLinesInPage );
	await p.close();
	assert.equal( lines.length, 1 );
	const [ l ] = lines;
	assert.deepEqual( [ l.name, l.details, l.price, l.qty ], [ 'Trio pack', [ '3 cookies' ], 500, 2 ] );
	assert.match( l.image, /a\.png$/ );
	const cart = cartMock( lines );
	assert.deepEqual( [ cart.items.length, cart.items[ 0 ].name, cart.items[ 0 ].item_data[ 0 ].value, cart.items[ 0 ].images[ 0 ].thumbnail === l.image, cart.items_count, cart.totals.total_price ], [ 1, 'Trio pack', '3 cookies', true, 2, '500' ] );
	assert.equal( cartMock( 2 ).items[ 1 ].name, 'Item 2' );
	const blind = visibleState( { 768: { draft: { __visible: { things: [ {} ], viewport: {} } }, live: { __visible: { things: [], viewport: {} } }, lines: 0 } }, [ 768 ], { mock: true, lines: true } );
	assert.match( blind[ 768 ].error, /basket lines could not be read/ );
} );

test( 'MUST FAIL: rows that follow from one change of height are one cause that says how many moved', () => {
	const move = ( y ) => ( { type: 'words', what: 'differs', label: `w${ y }`, prop: 'position', draft: `0,${ y }`, live: `0,${ y + 16 }`, box: { x: 0, y, w: 50, h: 10 } } );
	const cause = { type: 'fill', what: 'differs', label: 'bar', prop: 'size', draft: '300x40', live: '300x56', box: { x: 0, y: 50, w: 300, h: 40 } };
	const out = echoes( { rows: [ cause, move( 100 ), move( 140 ), move( 180 ) ] } ).rows;
	assert.deepEqual( cause.moved, { n: 3, px: 16 } );
	assert.equal( out.filter( ( r ) => RULE_ECHO === r.technical ).length, 3 );
	assert.match( noticedLine( { ...cause, widths: [ 768 ] } ), /and 3 below it move by the same 16px/ );
	const alone = echoes( { rows: [ move( 100 ), move( 140 ) ] } ).rows;
	assert.deepEqual( alone.map( ( r ) => [ r.moved?.n, r.technical ] ), [ [ 1, undefined ], [ undefined, RULE_ECHO ] ] );
} );

test( 'MUST FAIL: a dimming over a flat page is compared by what the tone shows as', () => {
	const flat = ( before, after ) => ( { flat: { before, after } } );
	const white = [ 255, 255, 255 ];
	assert.equal( flatRows( flat( white, [ 150, 150, 150 ] ), flat( white, [ 204, 204, 204 ] ) ).rows.length, 1 );
	assert.deepEqual( flatRows( flat( white, [ 150, 150, 150 ] ), flat( white, [ 152, 152, 152 ] ) ).rows, [] );
	assert.deepEqual( flatRows( flat( white, [ 153, 153, 153 ] ), { over: { white: [ 153, 153, 153 ], black: [ 0, 0, 0 ] } } ).rows, [] );
	assert.ok( flatRows( flat( white, [ 150, 150, 150 ] ), flat( [ 0, 0, 0 ], [ 0, 0, 0 ] ) ).undimmed );
} );

test( 'MUST FAIL: a panel the pointer alone opens is found and read as a state', async () => {
	const url = file( '<style>#m{display:none}li:hover #m{display:block}</style><ul><li><a href="#">Brands</a><div id="m"><p>one</p><p>two</p><p>three</p><p>four</p><p>five</p></div></li><li><a href="#">Plain</a></li></ul>' );
	const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await p.goto( url );
	const names = await hoverOpeners( p, null );
	assert.deepEqual( names, [ 'Brands' ] );
	const [ st ] = declaredStates( hoverStates( names, [ 1440 ] ) );
	await p.mouse.move( 1, 899 );
	await stateAct( { cfg: null, st, side: 'draft' } )( p );
	assert.equal( await p.evaluate( () => getComputedStyle( document.getElementById( 'm' ) ).display ), 'block' );
	assert.equal( st.name, 'hover-brands' );
	await p.close();
} );

test( 'MUST FAIL: expanders are paired by name, so a link the draft counts among its openers does not shift every panel', () => {
	const names = { 375: { draft: [ '01 Home', '02 About', '03 Trade' ], live: [ 'About', 'Trade' ] } };
	assert.deepEqual( [ 0, 1, 2 ].map( ( k ) => liveExpander( k, names ) ), [ null, 1, 2 ] );
	const states = expanderStates( { 375: { draft: 3, live: 2 } }, {}, names );
	assert.deepEqual( states.map( ( s ) => s.liveSteps?.[ 0 ]?.expandPath ?? s.liveSteps?.[ 0 ] ?? null ), [ { wait: 1 }, [ 1 ], [ 2 ] ] );
	assert.deepEqual( nestedStates( states[ 1 ], { 375: { draft: 1, live: 1 } } )[ 0 ].liveSteps[ 0 ].expandPath, [ 1, 1 ] );
} );

test( 'MUST FAIL: a counter\'s number is a word on the screen, and a surface the page does not draw owns nothing', async () => {
	const numbered = await rows( '<p><span>01</span> About</p>', '<style>body{counter-reset:n}p::before{counter-increment:n;content:counter(n, decimal-leading-zero) / ""}</style><p>About</p>' );
	assert.deepEqual( numbered.rows.filter( ( r ) => 'words' === r.type && 'differs' !== r.what ), [], JSON.stringify( numbered.rows ) );
	const r = await readPage( browser, file( '<p>x</p>' ), 768, [], { visible: { root: '.nowhere' }, settleMs: 50 } );
	assert.ok( r.__visible.things.length && r.__visible.things.every( ( t ) => t.outside ) );
} );

test( 'a border colour that only follows the words is said once', () => {
	const t = ( name, property ) => ( { mode: 'hover', name, property, to: 'rgb(1, 2, 3)', from: 'x', duration: 0 } );
	assert.deepEqual( Object.keys( lookOfTimings( [ t( 'color', 'color' ), t( 'border-top-color', 'border-top-color' ) ] ).hover ), [ 'color' ] );
} );
