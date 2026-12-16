// R244 (EC-290, MM-235). The signed-in account views are read view by view, and each view's located parts are hovered through the main
// state reader as the signed-out views are: before, the signed-in pass never put the pointer anywhere, so every hover setting of the menu
// (menuTextColourHover, menuItemBorderColourHover) was "a state setting the pointer was not put on". A planted page holding the account
// menu in one browser: no site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-signed-in-hover.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';
import { partsOfView, readView } from '../lib/part-look-signed-in.mjs';

const GROUP = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.accountIn;
const VOCAB = statesVocabulary( openDb() ).rows;
const tab = ( label, n, current ) => `<button${ current ? ' aria-current="page"' : '' } style="display:flex;height:52px;background:none;border:0"><span>${ label }</span><span><span>${ n }</span></span></button>`;
const PAGE = `<!doctype html><html><head><style>nav button{color:#6b655e}nav button:not([aria-current]):hover{color:#141414}</style></head><body style="margin:0;font:16px sans-serif"><header><a href="#">Basket</a></header><main><section><div style="display:grid;grid-template-columns:260px 1fr"><nav style="width:260px">${ tab( 'One', 2, true ) }${ tab( 'Two', 1 ) }${ tab( 'Three', 3 ) }<button style="height:48px">Leave</button></nav><div><h2>Orders</h2></div></div></section></main></body></html>`;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
	await page.setContent( PAGE );
} );
after( async () => {
	await browser?.close();
} );

test( 'MUST FAIL: a signed-in view\'s located menu links are read hovered, and the read is kept with the view\'s reads', async () => {
	const reads = {};
	await readView( { page, width: 1440, view: 'tab 1', names: partsOfView( GROUP.parts, 'tab' ), spec: { anchors: GROUP.anchors, parts: GROUP.parts }, parts: GROUP.parts, pages: {}, hover: [ 'menuLink' ], states: VOCAB, reads, filled: {}, views: {} } );
	const link = reads.menuLink?.[ 1440 ]?.[ 0 ];
	assert.equal( link?.text, 'Two1' );
	assert.equal( link.hover?.color, 'rgb(20, 20, 20)', 'the link darkens on hover in the draft' );
} );

test( 'control: with no hover parts named the view reads nothing hovered', async () => {
	const reads = {};
	await readView( { page, width: 1440, view: 'tab 1', names: partsOfView( GROUP.parts, 'tab' ), spec: { anchors: GROUP.anchors, parts: GROUP.parts }, parts: GROUP.parts, pages: {}, hover: [], states: VOCAB, reads, filled: {}, views: {} } );
	assert.equal( reads.menuLink?.[ 1440 ]?.[ 0 ]?.hover, undefined );
} );
