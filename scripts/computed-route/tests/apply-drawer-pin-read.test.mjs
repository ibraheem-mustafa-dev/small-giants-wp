// The flow a draft element reads in a real browser (lib/apply-read.mjs::factsOf `flow`) and what the drawer pin makes of it
// (lib/apply-drawer-pin.mjs): a replica of the Indus draft's drawer (a fixed flex column with two absolutely drawn rings, a header row
// that does not shrink, a middle region with flex 1 and overflow-y auto, and a footer band declared position relative). The footer
// declares no sticky position and no bottom offset: only its place in the column pins it.
// Run: node --test tests/apply-drawer-pin-read.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { factsOf } from '../lib/apply-read.mjs';
import { drawerpin } from '../lib/apply-family-drawer-pin.mjs';

const browser = await ( await loadChromium() ).chromium.launch();
test.after( () => browser.close() );

const DRAWER = ( middle, panel = 'position:fixed;top:0;right:0;bottom:0;width:100%' ) => `
<div id="panel" style="${ panel };display:flex;flex-direction:column;overflow:hidden">
	<span style="position:absolute;right:-150px;bottom:90px;width:380px;height:380px"></span>
	<span style="position:absolute;left:-110px;top:190px;width:240px;height:240px"></span>
	<div id="head" style="position:relative;height:76px;flex-shrink:0">header</div>
	<div id="mid" style="${ middle }"><div style="height:1400px">list</div></div>
	<div id="foot" style="position:relative;flex-shrink:0;padding:14px 20px">Become a trade customer</div>
</div>`;

async function read( html, width = 375 ) {
	const page = await browser.newPage( { viewport: { width, height: 800 } } );
	await page.setContent( html );
	const out = await page.evaluate( factsOf, { items: [ '#panel', '#foot', '#mid' ].map( ( finder ) => ( { key: finder, finder } ) ), props: [ 'position', 'bottom' ], resolveSrc: '( f ) => document.querySelector( f )' } );
	await page.close();
	return out.facts;
}

const SCROLLING = 'position:relative;flex:1;min-height:0;overflow-y:auto';
const at = ( f ) => ( { 375: f, 768: f } );

test( 'MUST FAIL: the panel takes chromeSticky and the footer container takes pinEdge bottom, read from a real draft drawer', async () => {
	const facts = await read( DRAWER( SCROLLING ) );
	const panel = drawerpin.decide( { target: { tpl: 'p' }, draft: at( facts[ '#panel' ] ), live: at( facts[ '#panel' ] ), saved: {}, block: 'sgs/nav-drawer' } );
	assert.deepEqual( panel.map( ( i ) => i.writes ), [ [ { attr: 'chromeSticky', value: true } ] ] );
	const foot = drawerpin.decide( { target: { tpl: 'f' }, draft: at( facts[ '#foot' ] ), live: at( facts[ '#foot' ] ), saved: {}, block: 'sgs/container' } );
	assert.deepEqual( foot.map( ( i ) => i.writes ), [ [ { attr: 'pinEdge', value: { mobile: 'bottom', tablet: 'bottom' } } ] ] );
	// The footer is no sticky element in the draft itself: nothing but its column pins it.
	assert.equal( facts[ '#foot' ].styles.position, 'relative' );
} );

test( 'a drawer whose middle does not scroll, or whose panel is not fixed, writes neither', async () => {
	const still = await read( DRAWER( 'position:relative;flex:1;min-height:0' ) );
	assert.deepEqual( drawerpin.decide( { target: { tpl: 'p' }, draft: at( still[ '#panel' ] ), live: at( still[ '#panel' ] ), saved: {}, block: 'sgs/nav-drawer' } ), [] );
	assert.deepEqual( drawerpin.decide( { target: { tpl: 'f' }, draft: at( still[ '#foot' ] ), live: at( still[ '#foot' ] ), saved: {}, block: 'sgs/container' } ), [] );
	const flowing = await read( DRAWER( SCROLLING, 'position:relative;height:800px' ) );
	assert.deepEqual( drawerpin.decide( { target: { tpl: 'f' }, draft: at( flowing[ '#foot' ] ), live: at( flowing[ '#foot' ] ), saved: {}, block: 'sgs/container' } ), [] );
} );
