// R228 (EC-238). The drawer's note under Checkout (Eye Care: "Or 3 payments of £92.67 with Klarna") is the block's `.sgs-cart__panel-note`,
// painted by panelNoteFontSize / panelNoteColour (part `panel-note`). data/part-locators.json's drawer group maps `panel-note` and `panelNote` to
// the tax-note locator (`panelTaxNote`: the line BEFORE Checkout), so a draft that puts its note AFTER Checkout (the instalments line,
// locator `panelInstalments`) leaves the part unpaired and the clone prints the block's 12.8px near-black note against the draft's 12.5px grey.
// Planted drawer shaped like Eye Care's (no site). Run: node scripts/computed-route/tools/run-tests.mjs tests/fix-R228.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { emptyPins, unlocatedParts } from '../lib/part-look-run.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const G = LOCATORS.groups.drawer;

// Eye Care's shape: the close and checkout are buttons whose click handlers the template names; the checkout handler routes to the
// checkout page (spec.routeHandlers). `lines` false draws the empty state instead of the lines and footer.
const ONE_FILE = ( lines = true ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><div data-sc-name="Root">
<header><button data-dc-tpl="2">Bag <span>2</span></button></header>
<main><p>Page</p></main>
<div data-dc-tpl="40" style="position:fixed;inset:0;display:flex;justify-content:flex-end">
	<div data-dc-tpl="41" style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div>
	<div data-dc-tpl="42" role="dialog" style="position:relative;width:460px;height:100%;background:#FAF8F5;display:flex;flex-direction:column">
		<div data-dc-tpl="43" style="display:flex;justify-content:space-between;padding:18px 24px"><span data-dc-tpl="44" style="font-size:22px">Bag <span data-dc-tpl="45" style="font-size:13px">(2)</span></span><button data-dc-tpl="46" aria-label="Close bag" style="min-width:44px;min-height:44px">×</button></div>
		<div data-dc-tpl="47" style="flex:1;overflow:auto;padding:20px 24px;display:flex;flex-direction:column;gap:18px">
		${ lines ? [ 'Ray-Ban', 'Gucci' ].map( ( b, i ) => `<div data-dc-tpl="50" style="display:grid;grid-template-columns:96px 1fr;gap:16px">
			<div data-dc-tpl="51" style="width:96px;height:96px;background:#F3F0EB;font-size:12px"><span>${ b }</span></div>
			<div data-dc-tpl="52" style="font-size:14px"><div data-dc-tpl="53" style="display:flex;justify-content:space-between"><span data-dc-tpl="54" style="font-size:11px;text-transform:uppercase">${ b }</span><span data-dc-tpl="55">£${ 139 + i * 100 }</span></div>
				<div data-dc-tpl="56" style="font-size:15px">Frame ${ i }</div><div data-dc-tpl="57" style="font-size:13px">Lenses ${ i }</div>
				<div data-dc-tpl="58" style="display:flex;gap:16px"><button data-dc-tpl="59">Add my prescription</button><button data-dc-tpl="60">Remove</button></div></div></div>` ).join( '' ) : '<div data-dc-tpl="48" style="text-align:center;padding:60px 0"><div data-dc-tpl="49" style="font-size:26px">Nothing in here yet.</div><button data-dc-tpl="61">Shop sunglasses</button></div>' }
		</div>
		${ lines ? `<div data-dc-tpl="62" style="border-top:1px solid #E6E1DA;padding:18px 24px;background:#fff">
			<div data-dc-tpl="63" style="display:flex;justify-content:space-between"><span data-dc-tpl="64">Subtotal</span><span data-dc-tpl="65">£378.00</span></div>
			<div data-dc-tpl="66" style="font-size:12.5px"><span>Free UK delivery on this order</span></div>
			<div data-dc-tpl="67" style="height:2px;background:#E6E1DA;margin:10px 0 16px"><div data-dc-tpl="68" style="height:100%;width:100%;background:#9C8B78"></div></div>
			<button data-dc-tpl="69" style="width:100%;min-height:54px;text-transform:uppercase">Checkout</button>
			<div data-dc-tpl="70" style="text-align:center;font-size:12.5px">Or 3 payments of £126.00 with Klarna</div>
		</div>` : '' }
	</div>
</div>
<template id="tpl"></template>
</div></body>`;
// The draft template's click handlers, as the page bridge serves them (lib/fill-part-look-page.mjs::handlerOfEl).
const BRIDGE = `window.__dcAnnotatedTemplate = () => '<button data-dc-tpl="69" sc-camel-on-click="{{ goCheckout }}"></button><button data-dc-tpl="46" sc-camel-on-click="{{ closeBag }}"></button>';`;
const ONE_SPEC = { routeHandlers: { checkout: [ { dc: 'Root', handler: 'goCheckout' } ] }, rootName: 'Root', shopParts: { 'drawer-remove': [ { dc: 'Root', tpl: '60' } ], 'drawer-add-options': [ { dc: 'Root', tpl: '59' } ] } };

// Mama's shape: a fixed aside with a free-delivery band above the lines, a stepper, a gift tick after the lines and a footer note.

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

async function read( html, extra = {}, pages = {}, bridge = '' ) {
	await page.setContent( html );
	bridge && await page.evaluate( bridge );
	return page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts, ...extra }, names: Object.keys( G.parts ), props: READ_PROPS, pages } );
}
// The filled read, then the emptied read of the parts it did not locate, with the drawer pinned (as lib/part-look-run.mjs::readParts).
async function both( filledHtml, emptyHtml, extra, pages, bridge = '' ) {
	const filled = await read( filledHtml, extra, pages, bridge );
	const reads = Object.fromEntries( Object.entries( filled ).filter( ( [ , l ] ) => l.length ).map( ( [ p, l ] ) => [ p, { 1440: l } ] ) );
	const pins = emptyPins( { emptyPins: G.emptyPins }, reads, 1440 );
	const emptied = await read( emptyHtml, { ...extra, pins }, pages, bridge );
	for ( const [ p, l ] of Object.entries( emptied ) ) {
		if ( l.length && ! reads[ p ] ) {
			reads[ p ] = { 1440: l };
		}
	}
	return { filled, emptied, reads, pins };
}
const texts = ( l = [] ) => l.map( ( i ) => i.text );

test( 'the part the block paints its note under Checkout with (panel-note, panelNote) is the line the draft draws after Checkout', async () => {
	const r = await read( ONE_FILE(), ONE_SPEC, {}, BRIDGE );
	assert.deepEqual( texts( r.panelInstalments ), [ 'Or 3 payments of £126.00 with Klarna' ], 'control: the instalments locator finds the line' );
	assert.deepEqual( texts( r[ 'panel-note' ] ), [ 'Or 3 payments of £126.00 with Klarna' ] );
	assert.deepEqual( texts( r.panelNote ), [ 'Or 3 payments of £126.00 with Klarna' ] );
} );

test( 'control: the tax note part (panel-tax-note) is still the line before Checkout, and is empty when that line leads to the track', async () => {
	const r = await read( ONE_FILE(), ONE_SPEC, {}, BRIDGE );
	assert.deepEqual( r[ 'panel-tax-note' ], [] );
} );

test( 'a drawer whose only note sits before Checkout gives its words to panel-tax-note and leaves panel-note unpaired', async () => {
	const html = ONE_FILE().replace( '<div data-dc-tpl="70" style="text-align:center;font-size:12.5px">Or 3 payments of £126.00 with Klarna</div>', '' )
		.replace( '<button data-dc-tpl="69"', '<div data-dc-tpl="71" style="font-size:12px">Delivery calculated at checkout</div><button data-dc-tpl="69"' );
	const r = await read( html, ONE_SPEC, {}, BRIDGE );
	assert.deepEqual( texts( r[ 'panel-tax-note' ] ), [ 'Delivery calculated at checkout' ] );
	assert.deepEqual( r[ 'panel-note' ], [] );
	assert.deepEqual( r.panelNote, [] );
} );
