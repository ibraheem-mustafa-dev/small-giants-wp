// lib/apply-space.mjs, lib/apply-looks.mjs: a part's ground is the layer that covers it and its lines are those of what fills it, so
// a look drawn that way is no difference, and one that differs is written on the element that draws it.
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
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p{margin:0}${ css }</style><div class="card">${ body }</div>` );
	return p;
};
const run = async ( { draft, clone, body, cloneBody = body } ) => {
	const [ d, l ] = [ await page( draft, body ), await page( clone, cloneBody ) ];
	const rules = [];
	await closeSpaces( { draft: d, live: l, roots: [ { key: 'card', draft: '.card', live: '.card' } ], rules } );
	await d.close();
	await l.close();
	return rules.map( ruleText );
};

const button = '<p>Gift card</p><a class="card__add">Choose amount</a>';
const shape = '.card__add{display:block;width:200px;padding:10px;border:2px solid #333;position:relative;isolation:isolate}';
const layer = ( ground, inset = '0' ) => `.card__add::after{content:"";position:absolute;inset:${ inset };z-index:-1;background-color:${ ground }}`;

test( 'MUST FAIL: a button filled by a layer of its own is read with that fill', async () => {
	assert.deepEqual( await run( { draft: `${ shape }.card__add{background:rgb(255,250,240)}`, clone: `${ shape }.card__add{background:rgb(249,207,110)}${ layer( 'rgb(255,250,240)' ) }`, body: button } ), [] );
	assert.deepEqual( await run( { draft: `${ shape }.card__add{background:rgb(255,250,240)}`, clone: shape + layer( 'rgb(255,250,240)' ), body: button } ), [] );
	const bare = '.card__add{display:block;width:200px;padding:10px;position:relative;isolation:isolate}';
	assert.deepEqual( await run( { draft: `${ bare }.card__add{background:rgb(255,250,240)}`, clone: bare + layer( 'rgb(249,207,110)' ), body: button } ), [ '.card__add::after{background-color:rgb(255, 250, 240)}' ] );
} );

test( 'MUST FAIL: the layer of a button on a tilted card is still its fill', async () => {
	const tilt = '.card{transform:rotate(-1deg)}';
	assert.deepEqual( await run( { draft: `${ tilt }${ shape }.card__add{background:rgb(255,250,240)}`, clone: `${ tilt }${ shape }.card__add{background:rgb(249,207,110)}${ layer( 'rgb(255,250,240)' ) }`, body: button } ), [] );
} );

test( 'MUST FAIL: a fill that differs is written on the layer that shows', async () => {
	assert.deepEqual( await run( { draft: `${ shape }.card__add{background:rgb(255,250,240)}`, clone: `${ shape }.card__add{background:rgb(249,207,110)}${ layer( 'rgb(249,207,110)' ) }`, body: button } ), [ '.card__add::after{background-color:rgb(255, 250, 240)}' ] );
} );

test( 'negative control: a layer over a part of the button is not its ground', async () => {
	assert.deepEqual( await run( { draft: `${ shape }.card__add{background:rgb(255,250,240)}${ layer( 'rgb(1,2,3)', '0 0 auto 0;height:4px' ) }`, clone: `${ shape }.card__add{background:rgb(249,207,110)}${ layer( 'rgb(1,2,3)', '0 0 auto 0;height:4px' ) }`, body: button } ), [ '.card__add{background-color:rgb(255, 250, 240)}' ] );
} );

const icon = ( attrs ) => `<p>Save it</p><button class="card__heart"><svg class="card__icon" width="17" height="17" viewBox="0 0 24 24" fill="none" ${ attrs }><path d="M4 4h16v16H4z"/></svg></button>`;

test( 'MUST FAIL: an icon is compared by the ink it is drawn with, not by a colour that paints nothing', async () => {
	const inked = 'button{border:0;padding:0;background:none}.card__icon{display:block}';
	assert.deepEqual( await run( { draft: `${ inked }button{color:rgb(0,0,0)}`, clone: `${ inked }button{color:rgb(20,20,20)}`, body: icon( 'stroke="#141414"' ), cloneBody: icon( 'stroke="currentColor"' ) } ), [] );
	assert.deepEqual( await run( { draft: `${ inked }button{color:rgb(0,0,0)}`, clone: `${ inked }button{color:rgb(200,0,0)}`, body: icon( 'stroke="#141414"' ), cloneBody: icon( 'stroke="currentColor"' ) } ), [ '.card__heart .card__icon{color:rgb(20, 20, 20)}' ] );
} );

const frame = '<div class="card__photo"><p>New here</p></div><p>Gift card</p>';
const photo = '<div class="card__photo"><p>New here</p><a><img class="card__img" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a></div><p>Gift card</p>';
const size = '.card__photo{position:relative;width:200px;height:150px;background-color:rgb(243,230,204)}.card__photo p{position:absolute}.card__photo a,.card__img{display:block;width:200px;height:150px}';

test( 'MUST FAIL: the line under a photo is not drawn a second time on its frame', async () => {
	assert.deepEqual( await run( { draft: `${ size }.card__photo{border:solid rgb(58,42,34);border-width:0 0 2px}`, clone: `${ size }.card__img{border:solid rgb(58,42,34);border-width:0 0 2px}`, body: frame, cloneBody: photo } ), [] );
} );

test( 'MUST FAIL: a style stated for a side with no line is no difference, and one a line has is', async () => {
	const sides = ( style, width = '0 0 2px' ) => `${ size }.card__photo{border-width:${ width };border-style:${ style };border-color:rgb(58,42,34)}`;
	assert.deepEqual( await run( { draft: sides( 'none none solid' ), clone: sides( 'solid' ), body: frame } ), [] );
	assert.deepEqual( await run( { draft: sides( 'none none dashed' ), clone: sides( 'solid' ), body: frame } ), [ '.card__photo{border-style:none none dashed}' ] );
} );

test( 'MUST FAIL: a line that differs is written on the photo that draws it', async () => {
	assert.deepEqual( await run( { draft: `${ size }.card__photo{border:solid rgb(58,42,34);border-width:0 0 2px}`, clone: `${ size }.card__img{border:solid rgb(200,0,0);border-width:0 0 2px}`, body: frame, cloneBody: photo } ), [ '.card__photo > a .card__img{border-color:rgb(58, 42, 34)}' ] );
} );

test( 'negative control: a frame that nothing fills takes its own line', async () => {
	assert.deepEqual( await run( { draft: `${ size }.card__photo{border:2px solid rgb(58,42,34)}`, clone: `${ size }.card__photo{border:2px solid rgb(200,0,0)}`, body: frame } ), [ '.card__photo{border-color:rgb(58, 42, 34)}' ] );
} );

test( 'MUST FAIL: a card and the photo box in it are two parts, however much space the markup puts before their first words', async () => {
	const css = '.card__in{display:block;background:rgb(255,255,255);border:1px solid rgb(230,225,218)}.card__photo{display:block;height:80px;background:rgb(243,240,235)}';
	const gap = '\n'.repeat( 70 );
	const draft = `<div class="card__in">${ gap }<a class="card__photo">${ gap }<span>Photo to come</span>${ gap }</a>${ gap }<p>Aviator Classic</p></div>`;
	const clone = '<div class="card__in"><a class="card__photo"><span>Photo to come</span></a><p>Aviator Classic</p></div>';
	assert.deepEqual( await run( { draft: css, clone: css, body: draft, cloneBody: clone } ), [] );
	// The photo box alone differs: the rule is the photo box's own ground, never the card's.
	assert.deepEqual( await run( { draft: css, clone: css.replace( 'rgb(243,240,235)', 'rgb(1,2,3)' ), body: draft, cloneBody: clone } ), [ '.card__in .card__photo{background-color:rgb(243, 240, 235)}' ] );
} );

// A row of tabs: the draft gives every tab a line under it, clear on all but the open one.
const tabs = '<button class="tab tab--active">Details</button><button class="tab">Sizing</button>';
const tab = '.tab{display:inline-block;width:100px;height:40px;padding:0;background:none;color:rgb(139,132,120);border:0 solid;font:16px/20px Arial}.tab--active{color:rgb(20,20,20)}';
const open = '.tab--active{border-bottom:2px solid rgb(20,20,20)}';

test( 'MUST FAIL: a clear line of the draft is never drawn in the text colour on a part that has no line', async () => {
	assert.deepEqual( await run( { draft: `${ tab }.tab{border-bottom:2px solid rgba(0,0,0,0)}${ open }`, clone: `${ tab }.tab{border:none;padding-bottom:2px}.tab.tab--active{border-bottom:2px solid rgb(20,20,20);padding:0}`, body: tabs } ), [] );
} );

test( 'MUST FAIL: a clear side beside a drawn one is not drawn in the text colour', async () => {
	const top = 'border:0 solid rgb(58,42,34);border-top-width:2px';
	assert.deepEqual( await run( { draft: `${ size }.card__photo{${ top };border-bottom:2px solid rgba(0,0,0,0)}`, clone: `${ size }.card__photo{${ top }}`, body: frame } ), [] );
} );

test( 'MUST FAIL: a line the clone lacks is written whole: its width, style and colour together', async () => {
	assert.deepEqual( await run( { draft: `${ size }.card__photo{border:solid rgb(58,42,34);border-width:0 0 2px}`, clone: `${ size }.card__photo{border:none}`, body: frame } ), [ '.card__photo{border-width:0px 0px 2px}', '.card__photo{border-style:solid}', '.card__photo{border-color:rgb(58, 42, 34)}' ] );
} );
