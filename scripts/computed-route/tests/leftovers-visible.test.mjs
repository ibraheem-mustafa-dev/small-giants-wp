// Which differing values a visitor can see (lib/leftovers-visible.mjs), on a page written in the test. Each rule that calls a difference
// invisible has a MUST FAIL case beside it where the same property paints a difference and is reported. Chromium; no network, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { nodeBlocks, stateTimings, timedAs, visibility } from '../lib/leftovers-visible.mjs';
import { rowAsk, unpainted } from '../lib/leftovers-paint.mjs';
import { leftoverDetail } from '../lib/leftovers.mjs';

const HTML = `<!doctype html><style>
body{margin:0;font:16px/1.5 serif} .box{display:flex;flex-direction:column} .row span{background:#c00;padding:4px}
svg{width:40px;height:40px} .plain{fill:#000} .lined{fill:none;stroke:#000}
.eased{transition:color .3s} .opened{transition:opacity .3s} .opened.is-open{opacity:.5} .still{transition:color .3s} .still:hover{width:10px} .shut{transition:color .3s} .shut.is-open{width:10px}
@media (min-width:1000px){.narrow{color:#000}} .wide-only{display:none}
</style>
<div class="box stack"><div style="background:#ccc">one</div><div>two</div></div>
<div class="box flows"><div style="background:#ccc">one</div><div>two</div></div>
<div class="row"><span>a</span><span>b</span></div>
<svg class="plain" viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30"/></svg>
<svg class="lined" viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30"/></svg>
<p class="words">words</p><div class="bare" style="height:20px"></div>
<a class="eased" href="#">eased</a><a class="hovered eased" href="#">hovered</a><style>.hovered:hover{color:red}</style>
<div class="opened">opened</div><div class="shut">shut</div><div class="still">still</div><div class="wide-only">gone</div>`;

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
	assert.equal( await see( '.shut', 'transition-duration', '1s' ), 'invisible', 'the state class changes another property' );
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

const TIMED = `<!doctype html><style>
.same{color:#000;transition:color .2s} .same:hover{color:rgb(0,0,0)}
.lift{transition:translate .3s ease} .lift:hover{translate:0 -4px}
.tint{transition:color .18s ease} .tint:hover{color:red}
</style><a class="same" href="#">a</a><a class="lift" href="#">b</a><a class="tint" href="#">c</a>
<div class="cr-ref-p-2">u</div><div class="cr-ref-p-0 wp-block-sgs-text">t</div><div class="cr-ref-p-1 wp-block-sgs-multi-button">m</div>`;
const node = ( i, name ) => ( { name, attributes: { className: `cr-ref-p-${ i }` } } );

test( 'MUST FAIL: a state rule that leaves every look as it is eases nothing a visitor sees', async () => {
	const p = await browser.newPage();
	await p.setContent( TIMED );
	const ask = ( q, property, raw ) => visibility( p, { q, property, raw, textAt: () => raw } );
	assert.equal( await ask( '.same', 'transition-duration', '0s' ), 'invisible' );
	assert.equal( await ask( '.same', 'transition-behavior', 'allow-discrete' ), 'invisible', 'a value no timing compares, where nothing changes' );
	assert.equal( await ask( '.tint', 'transition-duration', '0s' ), 'visible', 'negative control: a colour that changes over .18s is not instant' );
	await p.close();
} );

test( 'MUST FAIL: movement timed as the draft times it is the same whatever property carries it', async () => {
	const p = await browser.newPage();
	await p.setContent( TIMED );
	const ask = ( property, raw ) => visibility( p, { q: '.lift', property, raw, textAt: () => raw } );
	assert.equal( await ask( 'transition-property', 'transform' ), 'invisible' );
	assert.equal( await ask( 'transition-duration', '0.3s' ), 'invisible' );
	assert.equal( await ask( 'transition-timing-function', 'cubic-bezier(0.25, 0.1, 0.25, 1)' ), 'invisible' );
	assert.equal( await ask( 'transition-duration', '{"375":"0.5s","1440":"0.5s"}' ), 'visible' );
	assert.equal( await ask( 'transition-timing-function', 'linear' ), 'visible' );
	assert.equal( await ask( 'transition-property', 'color' ), 'visible' );
	assert.deepEqual( await stateTimings( p, '.lift' ), [ { property: 'transform', listed: true, duration: 0.3, delay: 0, easing: 'cubic-bezier(.25,.1,.25,1)' } ] );
	assert.equal( timedAs( 'transition-duration', '[{"properties":["box-shadow"],"value":"9s"}]', await stateTimings( p, '.lift' ) ), true, 'a timing for a look that never changes' );
	await p.close();
} );

test( 'MUST FAIL: a page built from another structure than the Fill run is not judged', async () => {
	const p = await browser.newPage();
	await p.setContent( TIMED );
	const rows = [ { node: 'cr-ref-p-0', part: '', property: 'color', value: '"rgb(0, 0, 0)"', block: 'sgs/text', cause: 'resolver: no-setting', settings: [], stage: 's' } ];
	const other = [ node( 0, 'sgs/text' ), node( 2, 'sgs/text' ), { name: 'sgs/multi-button', attributes: {}, innerBlocks: [ node( 1, 'sgs/button' ) ] } ];
	assert.deepEqual( nodeBlocks( other ), { 'cr-ref-p-0': 'wp-block-sgs-text', 'cr-ref-p-1': 'wp-block-sgs-button', 'cr-ref-p-2': 'wp-block-sgs-text' } );
	const refused = await unpainted( p, rows, {}, other );
	assert.equal( refused.length, 1 );
	assert.match( refused[ 0 ].notComparable, /cr-ref-p-1 is wp-block-sgs-multi-button/ );
	assert.match( leftoverDetail( refused ), /^1 not comparable: page built from another structure/ );
	assert.equal( await visibility( p, { q: '.cr-ref-p-0', property: 'color', textAt: () => 'rgb(0, 0, 0)', tree: other } ), 'not comparable' );
	assert.match( ( await unpainted( p, rows, {}, [ node( 0, 'sgs/text' ), node( 1, 'sgs/multi-button' ) ] ) )[ 0 ].notComparable, /prints cr-ref-p-2/, 'a node class the tree does not write' );
	const [ filled, added ] = [ [ node( 0, 'sgs/text' ), node( 1, 'sgs/multi-button' ) ], [ node( 0, 'sgs/text' ), node( 1, 'sgs/multi-button' ), node( 2, 'sgs/text' ) ] ];
	assert.equal( ( await unpainted( p, rows, {}, filled, added ) ).length, 0, 'a block the template build added is known from the tree it built' );
	assert.match( ( await unpainted( p, rows, {}, [ node( 0, 'sgs/text' ), node( 1, 'sgs/button' ) ], added ) )[ 0 ].notComparable, /cr-ref-p-1 is wp-block-sgs-multi-button/, 'the built tree excuses no node the Filled tree writes as another block' );
	const whole = [ node( 0, 'sgs/text' ), node( 1, 'sgs/multi-button' ), node( 2, 'sgs/text' ) ];
	await p.evaluate( () => document.body.insertAdjacentHTML( 'beforeend', '<div class="cr-ref-shell-0 wp-block-sgs-container"><div class="cr-ref-shell-2 wp-block-post-content"></div></div>' ) );
	const inShell = [ { name: 'sgs/container', attributes: { className: 'cr-ref-shell-0' }, innerBlocks: whole } ];
	assert.equal( ( await unpainted( p, rows, {}, whole, inShell ) ).length, 0, 'a post drawn inside its template is judged by its own nodes, whatever else the template prints' );
	assert.equal( ( await unpainted( p, rows, {}, [ node( 0, 'sgs/text' ), node( 1, 'sgs/multi-button' ), node( 2, 'sgs/text' ) ] ) ).length, 0, 'negative control: the same structure is judged, and the painted row drops' );
	await p.close();
} );

test( 'MUST FAIL: a part the draft hides and the built node does not print is no leftover; a printed one, and a node not on the page, stay', async () => {
	const p = await browser.newPage();
	await p.setContent( '<a class="cr-ref-p-0 wp-block-sgs-button" href="#"><span>go</span></a><a class="cr-ref-p-1 wp-block-sgs-button" href="#"><span class="sgs-button__icon">i</span></a>' );
	const row = ( node ) => ( { node, part: '.sgs-button__icon', property: 'presence', value: 'hidden', block: 'sgs/button', cause: 'resolver: presence-no-setting' } );
	const open = [ row( 'cr-ref-p-0' ), row( 'cr-ref-p-1' ), row( 'cr-ref-p-2' ) ];
	assert.deepEqual( ( await unpainted( p, open ) ).map( ( { seen, ...left } ) => left ), open.slice( 1 ) );
	await p.close();
} );
