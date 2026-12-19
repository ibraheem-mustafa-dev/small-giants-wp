// Boxes whose contents do not sit right in them (lib/box-faults.mjs), on small pages with one thing wrong.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../../computed-route/lib/fill-read.mjs';
import { LIMITS, boxFaultsInPage, grouped, notInDraft, boxFaultRows } from '../lib/box-faults.mjs';

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
} );
after( () => browser?.close() );
const read = async ( html ) => {
	await page.setContent( `<style>body{font:16px/1.5 sans-serif;background:#fff;margin:20px}.b{border:1px solid #333;width:300px;height:48px;padding:0 14px;box-sizing:border-box}.mid{display:flex;align-items:center}</style>${ html }` );
	return page.evaluate( boxFaultsInPage, { limits: LIMITS } );
};
const kinds = ( list ) => list.map( ( f ) => f.fault ).sort();

test( 'MUST FAIL: words and an arrow off the middle of a box are told apart, and centred ones are fine', async () => {
	assert.deepEqual( await read( '<div class="b mid">United Kingdom</div>' ), [] );
	const low = await read( '<div class="b" style="padding-top:20px">United Kingdom</div>' );
	assert.deepEqual( kinds( low ), [ 'middle' ] );
	assert.ok( low[ 0 ].by > 4 );
	const arrow = await read( '<div class="b mid" style="position:relative">United Kingdom<b style="position:absolute;right:14px;top:4px;width:8px;height:5px;background:#333"></b></div>' );
	assert.deepEqual( kinds( arrow ), [ 'drawing' ] );
} );

test( 'MUST FAIL: words that touch the side of their box or run out of it', async () => {
	assert.deepEqual( kinds( await read( '<div class="b mid" style="padding:0;">Touching the side</div>' ) ), [ 'side' ] );
	assert.deepEqual( kinds( await read( '<div class="b mid" style="width:80px;white-space:nowrap">Far too long for it</div>' ) ), [ 'out' ] );
	assert.deepEqual( kinds( await read( '<input class="b" style="padding:0" name="town">' ) ), [ 'side' ] );
	assert.deepEqual( await read( '<input class="b" name="town">' ), [] );
} );

test( 'MUST FAIL: a count off the middle of its circle, across or down', async () => {
	const pill = 'display:inline-block;width:24px;height:24px;border-radius:99px;background:#333;color:#fff;font-size:12px;line-height:';
	assert.deepEqual( kinds( await read( `<span style="${ pill }24px;text-align:center">2</span>` ) ), [] );
	assert.deepEqual( kinds( await read( `<span style="${ pill }14px;text-align:center">2</span>` ) ), [ 'middle' ] );
	assert.deepEqual( kinds( await read( `<span style="${ pill }24px">2</span>` ) ), [ 'across' ] );
	assert.deepEqual( await read( '<button class="b" style="position:relative;width:48px;padding:0"><svg width="20" height="20"></svg><span style="position:absolute;top:-6px;right:-6px;font-size:11px">3</span></button>' ), [], 'a badge on the corner' );
} );

test( 'a card, a paragraph, a band and a hidden box are not looked at', async () => {
	assert.deepEqual( await read( '<div class="b" style="height:80px;padding-top:4px">Two lines of words that do not fit on one line of this box at all</div>' ), [] );
	assert.deepEqual( await read( '<div class="b" style="height:200px">A title at the top</div>' ), [] );
	assert.deepEqual( await read( '<div style="background:#eee;height:60px;margin:0 -20px;width:1000px">A band</div>' ), [] );
	assert.deepEqual( await read( '<div class="b" style="padding-top:20px;visibility:hidden">Hidden</div>' ), [] );
} );

test( 'a field hidden off the page is not looked at', async () => {
	assert.deepEqual( await read( '<input class="b" name="trap" style="position:absolute;left:-9999px;width:100px;padding:0">' ), [] );
} );

test( 'copies of one box are one fault, and what the draft draws the same way is left out', () => {
	const f = ( text, by ) => ( { fault: 'middle', what: 'a.pill', text, by } );
	assert.deepEqual( grouped( [ f( 'One', 5 ), f( 'Two', 5 ) ] ).map( ( g ) => g.copies ), [ 2 ] );
	assert.deepEqual( notInDraft( [ f( 'One', 5 ), f( 'Two', 9 ) ], [ f( 'one', 4 ), f( 'Two', 4 ) ] ).map( ( g ) => g.text ), [ 'Two' ] );
	const icon = { fault: 'drawing', what: 'button', text: '', by: 6, box: [ 0, 0, 44, 44 ] };
	assert.deepEqual( notInDraft( [ icon ], [ { ...icon, box: [ 90, 10, 46, 44 ] } ] ), [], 'an icon button the draft draws the same way' );
	assert.equal( notInDraft( [ icon ], [ { ...icon, box: [ 0, 0, 80, 44 ] } ] ).length, 1, 'a box of another size is another box' );
} );

test( 'MUST FAIL: the walker rows name each live fault once, and none the draft draws itself', () => {
	const f = ( text, by ) => ( { fault: 'middle', what: 'a.pill', text, by, box: [ 1, 2, 60, 30 ] } );
	const rows = boxFaultRows( [ f( 'Mine', 6 ) ], [ f( 'Mine', 6 ), f( 'One', 5 ), f( 'Two', 5 ) ] );
	assert.deepEqual( rows.map( ( r ) => [ r.kind, r.key, r.live, r.words, r.copies, r.box.w ] ), [ [ 'align', 'words off the middle: a.pill', '5px', 'One', 2, 60 ] ] );
	assert.deepEqual( boxFaultRows( null, null ), [] );
} );
