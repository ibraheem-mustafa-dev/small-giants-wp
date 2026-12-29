// lib/apply-space.mjs, lib/apply-looks.mjs: a block is compared with its own part of the draft, never with what another measured
// block draws, and a part it cannot compare (a photo the draft paints as a background, a bar slid out of the window) keeps its size.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p{margin:0;font-size:16px}button{font:16px/20px Arial;margin:0;border:0;padding:0;display:block;background:#ddd}${ css }</style>${ body }` );
	return p;
};
const run = async ( { draft = '', clone = '', body, cloneBody, roots = [ { key: 'buy', draft: '.buy', live: '.buy' } ] } ) => {
	const [ d, l ] = [ await page( draft, body ), await page( clone, cloneBody ) ];
	const rules = [];
	await closeSpaces( { draft: d, live: l, roots, rules } );
	await d.close();
	await l.close();
	return rules.map( ( r ) => `${ r.key } ${ ruleText( r ) }` );
};

const words = '<p>Choose a pack</p>';
const card = '<div class="card" data-dc-tpl="9"><button class="card__add">Add to basket</button></div>';
const tall = '<div style="height:900px"></div>';
const cards = { key: 'card', draft: '.card', live: '.card' };
const css = '.buy__add{padding:16px 24px;min-height:64px}.card__add{padding:4px 8px;font-size:14px}';

test( 'MUST FAIL: a buy button is never matched to the same words on a card beside its block', async () => {
	const draftPage = `<div><div class="buy">${ words }<button class="buy__add">Add to my basket</button></div>${ card }${ card }</div>`;
	const clonePage = `<div><div class="buy">${ words }<button class="buy__add">Add to basket</button>${ tall }</div><div>${ card }${ card }</div></div>`;
	assert.deepEqual( await run( { draft: css, clone: css, body: draftPage, cloneBody: clonePage, roots: [ { key: 'buy', draft: '.buy', live: '.buy' }, cards ] } ), [] );
} );

test( 'MUST FAIL: words another block draws never widen the part of the draft a block is compared with', async () => {
	const body = ( add ) => `<div><div class="buy">${ words }<button class="buy__add">${ add }</button></div>${ card }</div>`;
	const top = ( n ) => `.buy{padding-top:${ n }px}`;
	assert.deepEqual( await run( { draft: css + top( 12 ), clone: css + top( 4 ), body: body( 'Add to my basket' ), cloneBody: body( 'Add to basket' ), roots: [ { key: 'buy', draft: '.buy', live: '.buy' }, cards ] } ), [ 'buy > p{margin-top:8px}' ] );
} );

test( 'MUST FAIL: a block widened to its own heading row still leaves the card beside it alone', async () => {
	const heading = '<h2>Our picks</h2>';
	const inside = ( add ) => `${ words }<button class="buy__add">${ add }</button>`;
	assert.deepEqual( await run( { draft: css, clone: css, body: `<div>${ heading }<div class="buy">${ inside( 'Add to my basket' ) }</div>${ card }</div>`, cloneBody: `<div><div class="buy">${ heading }${ inside( 'Add to basket' ) }</div>${ card }</div>`, roots: [ { key: 'buy', draft: '.buy', live: '.buy' }, cards ] } ), [] );
} );

test( 'a card the block itself holds is still read as part of it', async () => {
	const body = `<div class="buy">${ words }${ card }<p class="buy__note">Free delivery</p></div>`;
	assert.deepEqual( await run( { draft: '.buy__note{letter-spacing:1px}.card{margin-bottom:12px}', clone: '.card{margin-bottom:4px}', body, cloneBody: body, roots: [ { key: 'buy', draft: '.buy', live: '.buy' }, cards ] } ), [ 'buy .buy__note{letter-spacing:1px}', 'buy > p{margin-bottom:8px}' ] );
} );

test( 'MUST FAIL: the padding of a button whose photo the draft paints as its background never shrinks the photo', async () => {
	const thumb = ( inner ) => `<div class="buy">${ words }<button class="buy__thumb" aria-label="Photo 1">${ inner }</button></div>`;
	const size = '.buy__thumb{width:88px;height:88px;border:2px solid #333}';
	const rules = await run( { draft: `${ size }.buy__thumb{padding:1px 6px;border-radius:16px}`, clone: `${ size }.buy__thumb img{width:100%;height:100%;display:block}`, body: thumb( '' ), cloneBody: thumb( '<img alt="Lemon" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">' ) } );
	assert.deepEqual( rules, [ 'buy .buy__thumb{border-radius:16px}' ] );
} );

test( 'MUST FAIL: a bar slid out of the window is neither matched nor resized', async () => {
	const own = ( bar ) => `<div class="buy">${ words }<button class="add">Add to basket</button>${ bar }</div>`;
	const look = '.buy .add{font-size:20px}';
	const bar = '.bar{position:fixed;left:0;right:0;bottom:0;transform:translateY(110%)}';
	const rules = await run( { draft: `.add{font-size:20px;padding:10px}`, clone: `${ look }.add{padding:10px}${ bar }`, body: `<div>${ own( '' ) }<div><button class="other">Add to basket</button></div></div>`, cloneBody: own( '<div class="bar"><button class="other">Add to basket</button></div>' ) } );
	assert.deepEqual( rules, [] );
	const shared = await run( { draft: '.add{padding:20px}', clone: '.add{padding:10px}', body: own( '' ), cloneBody: own( `<div class="bar" style="position:fixed;left:0;bottom:0;transform:translateY(110%)"><button class="add">Buy now</button></div>` ) } );
	assert.deepEqual( shared, [] );
} );

test( 'MUST FAIL: the first pill of a row is not moved down away from the pills beside it', async () => {
	const row = '<div class="buy"><div class="pills"><button class="all">All</button><button class="pill">Zookies</button><button class="pill">Boxes</button></div></div>';
	const css2 = ( top ) => `.pills{display:flex;gap:8px;align-items:flex-start;padding-top:${ top }px}.pills > button{height:40px;width:90px}`;
	const rules = await run( { draft: css2( 4 ), clone: css2( 0 ), body: row, cloneBody: row } );
	assert.deepEqual( rules, [ 'buy &{padding-top:4px}' ] );
} );

test( 'MUST FAIL: a look one button wants is not given to a priced button that already matches', async () => {
	const body = '<div class="buy"><button class="add free">Choose amount</button><button class="add">Add for £9.50</button></div>';
	const yellow = '.add{background:rgb(249,207,110)}';
	assert.deepEqual( await run( { draft: `${ yellow }.free{background:rgb(255,250,240)}`, clone: yellow, body, cloneBody: body.replace( 'add free', 'add' ) } ), [] );
} );
