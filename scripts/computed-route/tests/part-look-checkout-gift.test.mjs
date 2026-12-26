// Part-look reads the checkout gift step's look (data/part-locators.json group `giftstep`, surface `checkout-gift`): the step the draft's
// code names (lib/part-look-controls.mjs::giftStepControls), its picked and unpicked choice tiles, each tile's heading line and words, the
// row of tiles, and the name and note fields the draft shows only once the gift choice is picked, read by pressing the unpicked tile and
// reading the page again (lib/part-look-tick.mjs::readTick). Tests marked MUST FAIL fail without the code they name. A planted page; no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-checkout-gift.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { readTick } from '../lib/part-look-tick.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { partLookSurfacesFor } from '../lib/fill-part-look-modes.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { GIFT_STEP_PART, giftStepControls } from '../lib/part-look-controls.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const LOC = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-locators.json' ), 'utf8' ) );
const GROUP = LOC.groups.giftstep;
const SPEC = { anchors: GROUP.anchors, parts: GROUP.parts, probe: GROUP.probe, probePart: GROUP.probePart, rootName: 'Checkout', shopParts: { [ GIFT_STEP_PART ]: [ { dc: 'Checkout', tpl: '62' } ] } };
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

const tile = ( id, on, head, words ) => `<button type="button" id="${ id }" aria-pressed="${ on }" style="min-height:76px;border-radius:20px;border:2px solid #3A2A22;background:${ on ? '#F9CF6E' : '#FFFFFF' };font-weight:700;font-size:16px"><span style="font-size:24px;font-weight:600">${ head }</span>${ words }</button>`;
// A checkout with a delivery step of two pressable choices before the gift step, whose fields the page's script adds once the second tile is pressed.
const checkout = ( line = '' ) => `<div data-sc-name="Root"><main>
	<fieldset data-dc-tpl="40"><legend>How fast?</legend>${ tile( 'd1', true, 'Standard', 'Two days' ) }${ tile( 'd2', false, 'Express', 'Tomorrow' ) }<input type="text" id="other"></fieldset>
	<fieldset data-dc-tpl="62" id="step"><legend>Who is it for?</legend><div id="row" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${ tile( 't1', true, 'for me', 'My address' ) }${ tile( 't2', false, 'a gift', 'Someone else' ) }</div></fieldset>
</main></div>
<script>
document.getElementById( 't2' ).addEventListener( 'click', ( e ) => {
	document.getElementById( 't1' ).setAttribute( 'aria-pressed', 'false' );
	e.currentTarget.setAttribute( 'aria-pressed', 'true' );
	document.getElementById( 'step' ).insertAdjacentHTML( 'beforeend', '<label style="font-size:15px">Her name<input autocomplete="off" style="height:54px;border:2px solid #3A2A22"></label><label style="font-size:15px">Your note<textarea style="font-size:24px"></textarea></label>${ line }' );
} );
</script>`;
const find = async ( spec = SPEC ) => {
	await page.setContent( `<!doctype html><body>${ checkout() }</body>` );
	return page.evaluate( findPartsInPage, { spec, names: PARTS, props: READ_PROPS, pages: {} } );
};
const texts = ( found, part ) => ( found[ part ] || [] ).map( ( x ) => x.text );
const style = ( found, part, prop ) => found[ part ]?.[ 0 ]?.styles?.[ prop ];

test( 'MUST FAIL: the gift step\'s picked and unpicked tiles, their lines and their row are read, never another step\'s choices', async () => {
	const found = await find();
	assert.deepEqual( texts( found, 'tile' ), [ 'a giftSomeone else' ] );
	assert.equal( style( found, 'tile', 'background-color' ), 'rgb(255, 255, 255)' );
	assert.deepEqual( texts( found, 'tileSelected' ), [ 'for meMy address' ] );
	assert.equal( style( found, 'tileSelected', 'background-color' ), 'rgb(249, 207, 110)' );
	assert.deepEqual( texts( found, 'tileLabel' ), [ 'for me', 'a gift' ] );
	assert.equal( style( found, 'tileLabel', 'font-size' ), '24px' );
	assert.equal( style( found, 'tileText', 'font-size' ), '16px', 'the words under the heading line are the tile\'s own text' );
	assert.equal( found.tiles.length, 1 );
	assert.deepEqual( found.fields.map( ( x ) => x.tag ), [ 'fieldset' ], 'the space between the fields is the step\'s own' );
	assert.equal( found.field.length + found.note.length + found.label.length, 0, 'the fields are not drawn until the gift is picked' );
	// No step named by the code: nothing is read, so a checkout without a gift step never takes the delivery choices.
	const none = await find( { ...SPEC, shopParts: {} } );
	assert.ok( PARTS.every( ( p ) => ! none[ p ]?.length ) );
} );

test( 'MUST FAIL: pressing the unpicked tile reads the fields it shows, and the tiles keep the look the page opens with', async () => {
	const found = await find();
	const added = await readTick( { page, found, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } );
	assert.deepEqual( added.sort(), [ 'field', 'label', 'note' ] );
	assert.equal( found.field[ 0 ].tag, 'input', 'the name field, not the note' );
	assert.equal( style( found, 'field', 'border-top-width' ), '2px' );
	assert.equal( found.note[ 0 ].tag, 'textarea' );
	assert.equal( style( found, 'note', 'font-size' ), '24px' );
	assert.equal( found.label.length, 2 );
	assert.deepEqual( texts( found, 'tile' ), [ 'a giftSomeone else' ], 'still the tile that opened unpicked' );
} );

test( 'MUST FAIL: the line under the gift fields and the tick before it are read, and never a field\'s label where no line is drawn', async () => {
	const line = '<div style="font-size:14px;display:flex;gap:8px"><span style="width:22px;height:22px;background:#F9CF6E">✓</span>We leave the prices off</div>';
	await page.setContent( `<!doctype html><body>${ checkout( line ) }</body>` );
	const found = await page.evaluate( findPartsInPage, { spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } );
	const added = await readTick( { page, found, spec: SPEC, names: PARTS, props: READ_PROPS, pages: {} } );
	assert.deepEqual( added.sort(), [ 'field', 'giftOnly', 'giftOnlyTick', 'label', 'note' ] );
	assert.equal( style( found, 'giftOnly', 'font-size' ), '14px' );
	assert.equal( style( found, 'giftOnlyTick', 'background-color' ), 'rgb(249, 207, 110)' );
} );

test( 'MUST FAIL: the step is the one the site build places the gift block for, stamped as the served page stamps it', () => {
	const real = path.join( HERE, '..', '..', '..', 'sites', 'mamas-munches-redesign', 'build', 'skeleton', 'template-checkout.inventory.json' );
	const inventory = JSON.parse( fs.readFileSync( real, 'utf8' ) );
	const source = fs.readFileSync( path.join( HERE, '..', '..', '..', 'sites', 'mamas-munches-redesign', 'handoff', 'Checkout.dc.html' ), 'utf8' );
	const got = giftStepControls( { rootName: 'Checkout', artefacts: { inventory, source } } );
	const [ at ] = got.parts[ GIFT_STEP_PART ];
	assert.equal( at.dc, 'Checkout' );
	assert.equal( inventory.elements.find( ( e ) => 'Root' === e.template && String( e.tpl ) === at.tpl ).tag, 'fieldset' );
	// The gift note box taken out of the draft: no gift step, and the reason is said.
	const none = giftStepControls( { rootName: 'Checkout', artefacts: { inventory, source: source.replace( /<textarea[^>]*><\/textarea>/, '' ) } } );
	assert.deepEqual( none, { parts: {}, why: 'the checkout draft draws no gift step' } );
	assert.match( giftStepControls( { rootName: 'Checkout', artefacts: null } ).why, /no skeleton inventory/ );
} );

test( 'MUST FAIL: Fill reads the surface with the checkout whose tree holds the gift block, and the run locates the step from the code', () => {
	const nodes = [ { index: 0, name: 'woocommerce/checkout', node: {} }, { index: 1, name: 'sgs/gift-order', node: {} } ];
	const of = ( template, n = nodes ) => partLookSurfacesFor( { locators: LOC, template, nodes: n, surfaceKey: `template-${ template }` } ).map( ( w ) => w.surface ).sort();
	assert.deepEqual( of( 'checkout' ), [ 'checkout', 'checkout-gift' ] );
	assert.deepEqual( of( 'checkout', nodes.slice( 0, 1 ) ), [ 'checkout' ] );
	assert.deepEqual( of( 'cart' ), [ 'cart-gift' ], 'the basket keeps its own gift surface' );
	assert.ok( LOC.surfaces[ 'checkout-gift' ].placedWhereDrawn );
	const cli = fs.readFileSync( path.join( HERE, '..', 'part-look.mjs' ), 'utf8' );
	assert.match( cli, /const SURFACES = \[[^\]]*'checkout-gift'/ );
	assert.match( cli, /includes\( GIFT_STEP_PART \) \) && ! entry\.noDraft \) \{\n\t\t\tconst gift = giftStepControls\(/ );
} );

test( 'MUST FAIL: the row of tiles the draft lays out in two columns gives the block that column count', () => {
	const modes = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-look-modes.json' ), 'utf8' ) );
	const drawn = { box: { w: 335, h: 76 }, styles: { display: 'grid', 'grid-template-columns': '162.5px 162.5px' } };
	const reads = { tiles: { 1440: [ drawn ], 768: [ drawn ], 375: [ drawn ] } };
	const out = evaluateModes( { block: 'sgs/gift-order', rules: modes.blocks[ 'sgs/gift-order' ]?.rules, rows: [ { attr_name: 'giftTileColumns' } ], reads } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'giftTileColumns', { desktop: 2 } ] ] );
} );
