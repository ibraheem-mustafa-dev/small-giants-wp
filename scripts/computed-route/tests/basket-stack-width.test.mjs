// The width at which the order summary drops under the rest (`sgsStackBelow`): the checkout measures it against its steps, the
// basket, which has none, against its column of items (data/part-look-modes.json, lib/part-look-run.mjs::stackWidth).
// Run: SGS_NO_SITE=1 node --test tests/basket-stack-width.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { stackWidth } from '../lib/part-look-run.mjs';

const data = ( name ) => JSON.parse( fs.readFileSync( new URL( `../data/${ name }.json`, import.meta.url ), 'utf8' ) );
const GROUP = data( 'part-locators' ).groups.wc;
const MODES = data( 'part-look-modes' ).blocks;
const READ = JSON.parse( fs.readFileSync( new URL( './fixtures/basket-stack-widths.json', import.meta.url ), 'utf8' ) ).stacks;

const STACK_RULES = ( block ) => MODES[ block ].rules.filter( ( r ) => r.from?.stackBelow );
// `parts`: the parts the draft read located.
const run = ( block, stacks, parts = [] ) => evaluateModes( { block, rules: STACK_RULES( block ), rows: [ { attr_name: 'sgsStackBelow' } ], reads: Object.fromEntries( parts.map( ( p ) => [ p, { 1440: [ {} ] } ] ) ), stacks } );
const values = ( out ) => out.writes.map( ( w ) => [ w.attr, w.value ] );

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

// A basket nobody built: a list of lines beside a summary, one column under `under` px.
const basket = ( under ) => `<!doctype html><head><style>
.wrap { display: grid; grid-template-columns: 1fr 300px; gap: 24px }
.line { display: flex; gap: 12px }
${ under ? `@media (max-width: ${ under - 1 }px) { .wrap { grid-template-columns: 1fr } }` : '' }
</style></head><body><div data-sc-name="Root"><main><h1>Your order</h1><div class="wrap">
<div><h2>In the box</h2><ul style="list-style:none;padding:0">${ [ 'Oak bowl', 'Ash spoon' ].map( ( n ) => `<li class="line"><div><p>${ n }</p><p>Hand turned</p></div><span>£12.00</span></li>` ).join( '' ) }</ul></div>
<aside><h2>Summary</h2><div><span>Subtotal</span><span>£24.00</span></div><div><span>Total</span><span>£24.00</span></div><a href="Checkout.dc.html">Go to checkout</a></aside>
</div></main></div></body>`;

const widthOn = async ( html ) => {
	await page.setViewportSize( { width: 1440, height: 900 } );
	await page.setContent( html );
	const spec = { anchors: GROUP.anchors, parts: GROUP.parts, rootName: 'Root' };
	return stackWidth( { page, spec, pages: { checkout: 'Checkout.dc.html' }, part: 'summary', of: 'items-column', settle: 60 } );
};

test( 'the basket takes the width read against its column of items', () => {
	assert.deepEqual( values( run( 'woocommerce/cart', READ ) ), [ [ 'sgsStackBelow', '1024px' ] ] );
} );

test( 'a basket nobody built takes the width its own draft stacks at', async () => {
	const width = await widthOn( basket( 900 ) );
	assert.equal( width, 900 );
	assert.deepEqual( values( run( 'woocommerce/cart', { 'summary|items-column': width } ) ), [ [ 'sgsStackBelow', '900px' ] ] );
} );

test( 'a basket whose draft never stacks takes no width', async () => {
	const width = await widthOn( basket( null ) );
	assert.equal( width, null );
	const out = run( 'woocommerce/cart', { 'summary|items-column': width }, [ 'summary', 'items-column' ] );
	assert.deepEqual( [ values( out ), out.gaps, out.settings.sgsStackBelow ], [ [], [], { code: 'notStacked' } ] );
} );

test( 'the checkout still measures against its steps', () => {
	assert.deepEqual( values( run( 'woocommerce/checkout', { 'summary|step': 880, 'summary|items-column': 1024 } ) ), [ [ 'sgsStackBelow', '880px' ] ] );
	assert.deepEqual( values( run( 'woocommerce/checkout', READ ) ), [] );
} );

test( 'a draft with no column of items is reported', () => {
	const out = run( 'woocommerce/cart', { 'summary|items-column': null }, [ 'summary' ] );
	assert.deepEqual( values( out ), [] );
	assert.deepEqual( out.gaps.map( ( g ) => g.what ), [ "no stacking width: the draft's items-column was not found" ] );
} );
