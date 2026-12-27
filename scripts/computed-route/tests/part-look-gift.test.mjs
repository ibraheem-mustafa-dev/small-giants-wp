// Part-look reads the basket gift switch's look (MM-129, MM-132; data/part-locators.json group `gift`, surface `cart-gift`): the box
// around the first tick box (giftPanel*), the row holding it (giftSwitch*), its help line (giftHelp*), and the note box the draft shows
// only once the switch is ticked (field*, giftNote*), read by ticking the located tick box and reading the page again
// (lib/part-look-tick.mjs::readTick). The column's gap above the box (16px under the basket's lines) is read as the panel's top margin
// (`stackGapBefore`, lib/fill-part-look-page.mjs::gapBefore), the setting the block paints the space above it with. The surface writes only a basket page holding the block (`placedWhereDrawn`), since the site build
// places it only where the draft draws the switch (lib/site-build-cart-content.mjs). Tests marked MUST FAIL fail without the code they
// name. Planted pages; no site, no draft.
// Run: SGS_NO_SITE=1 node --test tests/part-look-gift.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, findPartsInPage, primitive } from '../lib/fill-part-look.mjs';
import { readTick } from '../lib/part-look-tick.mjs';
import { readLiveSurface } from '../lib/part-look-verify.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { partLookSurfacesFor } from '../lib/fill-part-look-modes.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const DATA = path.join( HERE, '..', 'data' );
const LOC = JSON.parse( fs.readFileSync( path.join( DATA, 'part-locators.json' ), 'utf8' ) );
const GROUP = LOC.groups.gift;
const SPEC = { anchors: GROUP.anchors, parts: GROUP.parts, probe: GROUP.probe, probePart: GROUP.probePart };
const PARTS = Object.keys( GROUP.parts );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const LINE = '<div style="display:grid;grid-template-columns:72px 1fr auto"><span>Zookies</span><button>−</button><button>+</button><span>£12.00</span></div>';
// A basket column: an order line with its controls, then the gift box, whose note box the page's own script adds once the tick box is
// ticked (`reveals`: false adds nothing).
const basket = ( { reveals = true, tick = true, boxFirst = false, boxMargin = 0 } = {} ) => `<div id="col" style="display:flex;flex-direction:column;gap:16px">
	${ boxFirst ? '' : LINE }
	<div id="box" style="background:#FFFAF0;border:2px dashed #3A2A22;border-radius:24px;padding:14px 20px;margin-top:${ boxMargin }px">
		<label style="display:flex;align-items:center;gap:12px;min-height:52px">${ tick ? '<input id="t" type="checkbox" style="width:24px;height:24px">' : '' }<span style="display:flex;flex-direction:column"><span style="font-weight:700;font-size:16px">This is a gift</span><span style="font-size:14px;color:#5E4A3D">Add a note.</span></span></label>
	</div>
	${ boxFirst ? LINE : '' }
</div>
<script>
document.getElementById( 't' )?.addEventListener( 'change', ( e ) => {
	if ( ${ reveals } && e.target.checked ) {
		document.getElementById( 'box' ).insertAdjacentHTML( 'beforeend', '<textarea rows="3" style="border:2px solid #3A2A22;border-radius:14px;padding:12px 14px;background:#fff;font-size:24px;line-height:1.2"></textarea>' );
	}
} );
</script>`;
const find = async ( html, over = {} ) => {
	await page.setContent( `<!doctype html><body><main>${ html }</main></body>` );
	return page.evaluate( findPartsInPage, { spec: { ...SPEC, parts: { ...SPEC.parts, panel: { ...SPEC.parts.panel, ...over } } }, names: PARTS, props: READ_PROPS, pages: {} } );
};
const style = ( found, part, prop ) => found[ part ]?.[ 0 ]?.styles?.[ prop ];

test( 'MUST FAIL: the gift box, its switch row and its help line are located around the first tick box', async () => {
	const found = await find( basket() );
	assert.equal( found.panel?.length, 1 );
	assert.equal( style( found, 'panel', 'border-top-style' ), 'dashed' );
	assert.equal( style( found, 'panel', 'padding-left' ), '20px' );
	assert.equal( found.switch?.[ 0 ]?.tag, 'label' );
	assert.equal( style( found, 'switch', 'min-height' ), '52px' );
	assert.equal( style( found, 'switch', 'align-items' ), 'center' );
	assert.equal( found.help?.[ 0 ]?.text, 'Add a note.' );
	assert.equal( style( found, 'help', 'font-size' ), '14px' );
	assert.equal( found.field?.length ?? 0, 0, 'the note box is not drawn until the switch is ticked' );
} );

test( "MUST FAIL: the column's gap above the gift box is read as the box's top margin; a box first in its column, or in a row, reads none", async () => {
	const found = await find( basket() );
	assert.equal( style( found, 'panel', 'stack:gap-before' ), '16px' );
	assert.deepEqual( primitive( 'margin', found.panel[ 0 ].styles ), { top: 16, right: 0, bottom: 0, left: 0 } );
	// The box first in its column: nothing above it to be apart from.
	const first = await find( basket( { boxFirst: true } ) );
	assert.equal( first.panel[ 0 ].styles[ 'border-top-style' ], 'dashed', 'the box is still the panel' );
	assert.equal( style( first, 'panel', 'stack:gap-before' ), '' );
	assert.deepEqual( primitive( 'margin', first.panel[ 0 ].styles ), { top: 0, right: 0, bottom: 0, left: 0 } );
	// A row lays its children side by side: its gap is no space above.
	const row = await find( basket().replace( 'flex-direction:column', 'flex-direction:row' ) );
	assert.equal( style( row, 'panel', 'stack:gap-before' ), '' );
	// 'own': only where the part has a top margin of its own (the summary's Total row, whose live row above already keeps the gap).
	const own = { stackGapBefore: 'own' };
	assert.equal( style( await find( basket(), own ), 'panel', 'stack:gap-before' ), '', 'the gap alone needs no setting' );
	assert.equal( style( await find( basket( { boxMargin: 4 } ), own ), 'panel', 'stack:gap-before' ), '16px' );
	// A part that does not ask for it reads nothing.
	assert.equal( style( found, 'help', 'stack:gap-before' ), '' );
} );

test( 'MUST FAIL: ticking the switch reads the note box it shows, and keeps the first read of every part already located', async () => {
	const found = await find( basket() );
	const panel = found.panel[ 0 ];
	const added = await readTick( { page, found, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } );
	assert.deepEqual( added.sort(), [ 'field', 'fields', 'note' ] );
	assert.equal( found.field[ 0 ].tag, 'textarea' );
	assert.equal( style( found, 'field', 'border-top-left-radius' ), '14px' );
	assert.equal( style( found, 'note', 'font-size' ), '24px' );
	assert.equal( found.panel[ 0 ], panel, 'the box is read as the shop first shows it' );
} );

test( 'negative controls: a tick that shows nothing, no tick box, and a tick that cannot be reached read no note box', async () => {
	const inert = await find( basket( { reveals: false } ) );
	assert.deepEqual( await readTick( { page, found: inert, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } ), [] );
	assert.equal( inert.field?.length ?? 0, 0 );
	const none = await find( basket( { tick: false } ) );
	assert.equal( none.panel?.length ?? 0, 0, 'no tick box: no gift box' );
	assert.deepEqual( await readTick( { page, found: none, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } ), [] );
	// A spec naming no probe part reads nothing more.
	const plain = await find( basket() );
	assert.deepEqual( await readTick( { page, found: plain, spec: { ...SPEC, probePart: undefined }, names: PARTS, props: READ_PROPS, pages: {} } ), [] );
	// A tick box gone from the page is logged, not thrown.
	const gone = await find( basket() );
	await page.setContent( '<body></body>' );
	const logged = [];
	assert.deepEqual( await readTick( { page, found: gone, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {}, settleMs: 0, log: ( m ) => logged.push( m ) } ), [] );
	assert.equal( logged.length, 1 );
} );

// A live page served the way readLiveSurface opens it: the home page, then the basket page.
const serve = ( html ) => new Promise( ( resolve ) => {
	const server = http.createServer( ( req, res ) => {
		res.writeHead( 200, { 'content-type': 'text/html; charset=utf-8' } );
		res.end( `<!doctype html><body><main>${ '/cart/' === req.url ? html : '' }</main></body>` );
	} );
	server.listen( 0, '127.0.0.1', () => resolve( server ) );
} );

test( 'MUST FAIL: the verify ticks the live tick box before its read, so the note box the tick shows is compared; no tick selector reads the page as it loads', async () => {
	const server = await serve( basket() );
	try {
		const base = `http://127.0.0.1:${ server.address().port }`;
		const args = { base, pagePath: '/cart/', selectors: { panel: '#box', note: 'textarea' }, props: READ_PROPS, chromium: { launch: () => browser.browserType().launch( { headless: true } ) } };
		const ticked = await readLiveSurface( { ...args, tick: '#t' } );
		assert.deepEqual( Object.keys( ticked.reads.note ?? {} ).map( Number ).sort( ( a, b ) => a - b ), [ 375, 768, 1440 ] );
		assert.equal( ticked.shown.note, 1 );
		const plain = await readLiveSurface( args );
		assert.equal( plain.reads.note, undefined, 'untouched, the page shows no note box' );
		assert.equal( plain.shown.panel, 1 );
		// A tick selector that finds nothing reads the page as it is.
		const missing = await readLiveSurface( { ...args, tick: '#nothing', tickWaitMs: 1000 } );
		assert.equal( missing.reads.note, undefined );
	} finally {
		server.close();
	}
	// The run names the live tick box from the block's live selectors.
	const LIVE = JSON.parse( fs.readFileSync( path.join( DATA, 'part-live-selectors.json' ), 'utf8' ) );
	assert.equal( LIVE.blocks[ 'sgs/gift-order' ]?.[ GROUP.probePart ], '.sgs-gift-order__checkbox' );
	const cli = fs.readFileSync( path.join( HERE, '..', 'part-look.mjs' ), 'utf8' );
	assert.match( cli, /tick: 'tick' === group\.probe \? liveMap\?\.blocks\?\.\[ loc\.block \]\?\.\[ group\.probePart \] \?\? null : null/ );
} );

test( 'MUST FAIL: the basket gift surface belongs to the cart surface, is written only where placed, and the run hands its probe to the read', () => {
	const loc = LOC.surfaces[ 'cart-gift' ];
	assert.equal( loc.block, 'sgs/gift-order' );
	assert.equal( loc.entryOf, 'cart' );
	assert.equal( loc.pageRole, 'cart' );
	assert.ok( loc.placedWhereDrawn );
	assert.equal( GROUP.probe, 'tick' );
	assert.ok( GROUP.parts[ GROUP.probePart ], 'the probe part is one of the group\'s parts' );
	const cli = fs.readFileSync( path.join( HERE, '..', 'part-look.mjs' ), 'utf8' );
	assert.match( cli, /const SURFACES = \[[^\]]*'cart-gift'/ );
	assert.match( cli, /\.\.\.\( group\.probePart \? \{ probePart: group\.probePart \} : \{\} \)/ );
	assert.match( cli, /if \( loc\.placedWhereDrawn && site && \( compare \|\| verify \) && ! readSavedBlock\( \{ site, postId: result\.postId, block: loc\.block \} \)\.count \) \{/ );
	const run = fs.readFileSync( path.join( HERE, '..', 'lib', 'part-look-run.mjs' ), 'utf8' );
	assert.match( run, /'tick' === spec\.probe && await readTick\(/ );
	// Fill takes it with the basket (the cart template's tree holds the block).
	assert.equal( loc.fillTemplate, 'cart' );
	const nodes = [ { index: 0, name: 'woocommerce/cart', node: {} }, { index: 1, name: 'sgs/gift-order', node: {} } ];
	assert.deepEqual( partLookSurfacesFor( { locators: LOC, template: 'cart', nodes, surfaceKey: 'template-cart' } ).map( ( w ) => w.surface ).sort(), [ 'cart', 'cart-gift' ] );
	assert.deepEqual( partLookSurfacesFor( { locators: LOC, template: 'cart', nodes: nodes.slice( 0, 1 ), surfaceKey: 'template-cart' } ).map( ( w ) => w.surface ), [ 'cart' ], 'a basket template without the block reads no gift look' );
} );

test( "a box with its own top margin under an earlier sibling keeps both: the margin and the column's gap", () => {
	const styles = { 'margin-top': '4px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'stack:gap-before': '10px' };
	assert.equal( primitive( 'margin', styles ).top, 14 );
} );
