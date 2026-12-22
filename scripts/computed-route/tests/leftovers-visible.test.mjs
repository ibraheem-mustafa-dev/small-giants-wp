// Which differing values a visitor can see (lib/leftovers-visible.mjs), on a page written in the test. Each rule that calls a difference
// invisible has a MUST FAIL case beside it where the same property paints a difference and is reported. Chromium; no network, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { visibility } from '../lib/leftovers-visible.mjs';
import { rowAsk } from '../lib/leftovers-paint.mjs';

const HTML = `<!doctype html><style>
body{margin:0;font:16px/1.5 serif} .box{display:flex;flex-direction:column} .row span{background:#c00;padding:4px}
svg{width:40px;height:40px} .plain{fill:#000} .lined{fill:none;stroke:#000}
.eased{transition:color .3s} .opened{transition:opacity .3s} .opened.is-open{opacity:.5} .still{transition:color .3s} .still:hover{width:10px}
@media (min-width:1000px){.narrow{color:#000}} .wide-only{display:none}
</style>
<div class="box stack"><div style="background:#ccc">one</div><div>two</div></div>
<div class="box flows"><div style="background:#ccc">one</div><div>two</div></div>
<div class="row"><span>a</span><span>b</span></div>
<svg class="plain" viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30"/></svg>
<svg class="lined" viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30"/></svg>
<p class="words">words</p><div class="bare" style="height:20px"></div>
<a class="eased" href="#">eased</a><a class="hovered eased" href="#">hovered</a><style>.hovered:hover{color:red}</style>
<div class="opened">opened</div><div class="still">still</div><div class="wide-only">gone</div>`;

let browser;
let page;
before( async () => {
	browser = await ( await loadChromium() ).chromium.launch();
	page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.setContent( HTML );
} );
after( () => browser.close() );

const see = ( q, property, value, pseudo = null ) => visibility( page, { q, pseudo, property, textAt: () => value } );

test( 'MUST FAIL: a display is invisible only where it lays the same boxes out', async () => {
	assert.equal( await see( '.flows', 'display', 'block' ), 'invisible' );
	assert.equal( await see( '.row', 'display', 'grid' ), 'visible' );
	assert.equal( await see( '.stack', 'flex-direction', 'row' ), 'visible' );
} );

test( 'MUST FAIL: a stroke width is seen only on a shape that has a stroke', async () => {
	assert.equal( await see( '.plain rect', 'stroke-width', '6px' ), 'invisible' );
	assert.equal( await see( '.lined rect', 'stroke-width', '6px' ), 'visible' );
} );

test( 'MUST FAIL: a text colour is seen only on a box with words', async () => {
	assert.equal( await see( '.bare', 'color', 'rgb(255, 0, 0)' ), 'invisible' );
	assert.equal( await see( '.words', 'color', 'rgb(255, 0, 0)' ), 'visible' );
} );

test( 'MUST FAIL: a transition is seen only where a state rule changes a property it eases', async () => {
	assert.equal( await see( '.eased', 'transition-duration', '1s' ), 'invisible' );
	assert.equal( await see( '.still', 'transition-duration', '1s' ), 'invisible', 'the state changes another property' );
	assert.equal( await see( '.hovered', 'transition-duration', '1s' ), 'visible' );
	assert.equal( await see( '.opened', 'transition-timing-function', 'linear' ), 'visible', 'a state class a script sets' );
} );

test( 'MUST FAIL: what cannot be compared is never called invisible', async () => {
	assert.equal( await see( '.wide-only', 'color', 'red' ), 'unjudged', 'drawn at no width' );
	assert.equal( await see( '.words', 'color', 'mm-cocoa' ), 'unjudged', 'a value the browser does not take' );
	assert.equal( await see( '.bare', 'cursor', 'pointer' ), 'visible' );
} );

test( 'MUST FAIL: a difference at a narrow width alone is reported, and the page is left as it was', async () => {
	const textAt = ( width ) => ( 375 === width ? '80px' : '16px' );
	const before375 = await page.content();
	assert.equal( await visibility( page, { q: '.words', property: 'font-size', textAt } ), 'visible' );
	assert.equal( await page.content(), before375 );
	assert.deepEqual( page.viewportSize(), { width: 1440, height: 900 } );
} );

test( 'MUST FAIL: a page its own script keeps repainting is still compared', async () => {
	const moving = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await moving.setContent( '<p class="words">words</p><div class="bare" style="height:20px"></div><b></b><script>setInterval( () => { document.querySelector( "b" ).textContent = Math.random(); }, 5 )</script>' );
	const ask = ( q ) => visibility( moving, { q, property: 'color', textAt: () => 'rgb(255, 0, 0)' } );
	assert.equal( await ask( '.bare' ), 'invisible' );
	assert.equal( await ask( '.words' ), 'visible' );
	await moving.close();
} );

test( 'MUST FAIL: a change that only moves a far box is seen', async () => {
	const far = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await far.setContent( '<div class="pad" style="height:10px"></div><div style="height:600px"></div><p>far words</p>' );
	assert.equal( await visibility( far, { q: '.pad', property: 'height', textAt: () => '90px' } ), 'visible' );
	await far.close();
} );

test( 'a hidden presence row is asked as display none, per-width values at their width', async () => {
	assert.equal( rowAsk( { property: 'presence', value: 'hidden' }, '.words' ).textAt( 1440 ), 'none' );
	const sized = rowAsk( { property: 'font-size', value: '{"375":"20px"}' }, '.words' );
	assert.equal( sized.textAt( 375 ), '20px' );
	assert.equal( sized.textAt( 1440 ), null );
} );
