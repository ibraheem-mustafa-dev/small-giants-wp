// A draft column that starts at the top of its holder, and one kept in view while the longer column beside it scrolls
// (lib/apply-column-hold.mjs): read from the part reading Fill made of the draft, and written only where the live page proves each rule.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadChromium } from '../lib/fill-read.mjs';
import { columnReads, holdPage } from '../lib/apply-column-hold.mjs';
import { injectInPage, spaceOps } from '../lib/apply-space.mjs';

const fixture = path.join( import.meta.dirname, 'fixtures', 'column-hold-report.json' );
let browser;
let build;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	build = fs.mkdtempSync( path.join( os.tmpdir(), 'column-hold-' ) );
	const run = path.join( build, 'qa', 'fill', 'template-cart', '2027-01-01T00-00-00', 'part-look' );
	fs.mkdirSync( run, { recursive: true } );
	fs.copyFileSync( fixture, path.join( run, 'report.json' ) );
	// The basket draft's summary card as its inventory records it.
	fs.mkdirSync( path.join( build, 'skeleton' ), { recursive: true } );
	fs.writeFileSync( path.join( build, 'skeleton', 'template-cart.inventory.json' ), JSON.stringify( { elements: [ { key: 'Root/56#0', attrs: { style: 'flex: 1 1 260px; position: sticky; top: 108px;' } }, { key: 'Root/7#0', attrs: { style: 'position: sticky; top: -32px;' } } ] } ) );
} );
after( async () => {
	await browser?.close();
	fs.rmSync( build, { recursive: true, force: true } );
} );

test( 'the real basket reading names its two-column holder and where its pinned summary stands', () => {
	const { notes, pins } = columnReads( { build, surface: 'template-cart', pairs: [ { draft: { tpl: 'Root/56#0' }, live: '.cr-ref-9' }, { draft: { tpl: 'Root/22#0' }, live: '.cr-ref-1' } ], widths: [ 1440 ] } );
	assert.deepEqual( notes, [ { block: 'woocommerce/cart', part: 'layout', sel: '.wc-block-components-sidebar-layout', widths: [ 375, 768, 1440 ] } ] );
	assert.deepEqual( [ ...new Set( pins[ 1440 ].map( ( p ) => p.tpl ) ) ], [ 'Root/56#0' ] );
	assert.ok( pins[ 1440 ].some( ( p ) => 'summary-column' === p.part ) );
	assert.deepEqual( pins[ 1440 ].at( -1 ), { ref: 'cr-ref-9', part: 'root', sel: '.cr-ref-9', tpl: 'Root/56#0' } );
	assert.deepEqual( columnReads( { build, surface: 'no-such' } ), { notes: [], pins: {} } );
} );

// A page nobody drew: an order summary beside a longer list, under a class of its own.
const box = ( h, more = '' ) => `<div style="height:${ h }px;${ more }">x</div>`;
const draftPage = ( { top = 'top:24px', side = 200, extra = '' } = {} ) => `<div class="sc-host" data-sc-name="Root">${ box( 100 ) }<div data-dc-tpl="1" style="display:flex;gap:16px;align-items:flex-start">
<div data-dc-tpl="2" style="width:400px">${ box( 1400 ) }</div><div data-dc-tpl="3" style="width:240px;position:sticky;${ top }">${ box( side ) }</div></div>${ extra }${ box( 1500 ) }</div>`;
const livePage = ( { holder = 'display:flex;gap:16px', side = box( 200 ), column = '' } = {} ) => `${ box( 100 ) }<div class="cr-ref-9"><div class="sum-layout" style="${ holder }">
<div style="width:400px">${ box( 1400 ) }</div><div class="sum-side" style="width:240px;${ column }">${ side }</div></div></div>${ box( 1500 ) }`;

async function run( { draft = {}, live = {}, notes = true, pins = true } = {} ) {
	const pages = await Promise.all( [ draftPage( draft ), livePage( live ) ].map( async ( html ) => {
		const page = await browser.newPage( { viewport: { width: 900, height: 700 } } );
		await page.setContent( `<body style="margin:0">${ html }</body>` );
		return page;
	} ) );
	const said = [];
	const got = await holdPage( {
		draft: pages[ 0 ], live: pages[ 1 ], width: 900, inject: injectInPage, saved: { 'cr-ref-9': { block: 'woocommerce/cart' } }, log: ( l ) => said.push( l ),
		notes: notes ? [ { block: 'woocommerce/cart', part: 'layout', sel: '.sum-layout', widths: [ 900 ] } ] : [],
		pins: pins ? [ { block: 'woocommerce/cart', part: 'summary-column', sel: '.sum-side', tpl: 'Root/3#0' } ] : [],
	} );
	await Promise.all( pages.map( ( p ) => p.close() ) );
	return { ...got, said, rules: got.rules.map( ( r ) => `${ r.selector }{${ r.prop }:${ r.value }}` ) };
}

test( 'a stretched row starts at the top and the column is pinned where the draft pins it', async () => {
	const got = await run();
	assert.deepEqual( got.rules, [ '.sum-layout{align-items:flex-start}', '.sum-side{position:sticky}', '.sum-side{top:24}' ] );
	assert.equal( got.absent, 0 );
} );

test( 'a column with too little beside it to scroll past is still pinned, proved with the neighbour made longer', async () => {
	const got = await run( { live: { holder: 'display:flex;gap:16px;align-items:flex-start', side: box( 1600 ) } } );
	assert.deepEqual( got.rules, [ '.sum-side{position:sticky}', '.sum-side{top:24}' ] );
} );

test( 'a stack is refused, and so is a row where anything but a stretched height moves', async () => {
	const stack = await run( { live: { holder: 'display:flex;flex-direction:column' }, pins: false } );
	assert.deepEqual( stack.rules, [] );
	assert.match( stack.said[ 0 ], /stack/ );
	// The column holds its foot against the bottom of the stretched box: starting at the top would carry it up.
	const foot = await run( { live: { side: box( 200 ) + box( 20, 'margin-top:auto' ), column: 'display:flex;flex-direction:column' }, pins: false } );
	assert.deepEqual( foot.rules, [] );
	assert.match( foot.said[ 0 ], /moves more than a stretched height/ );
} );

test( 'a bar pinned to the screen edge, and a column with nothing longer beside it, are left alone', async () => {
	assert.deepEqual( ( await run( { draft: { top: 'top:0' }, notes: false } ) ).rules, [] );
	assert.deepEqual( ( await run( { draft: { side: 1400 }, live: { side: box( 1400 ) }, notes: false } ) ).rules, [] );
} );

test( 'a pin that does not stop on our page is not written; a part the page does not show is counted', async () => {
	// Our holder stays stretched: the column has no room to stick in.
	const got = await run( { notes: false } );
	assert.deepEqual( got.rules, [] );
	const gone = await run( { live: { holder: 'display:none' }, pins: false } );
	assert.equal( gone.absent, 1 );
} );

test( 'the rules reach the block as Custom CSS, inside the width that keeps them', () => {
	const rules = [ { key: 'cr-ref-9', part: 'layout', selector: '.sum-layout', prop: 'align-items', value: 'flex-start', width: 1440 } ];
	const [ op ] = spaceOps( { surface: { name: 'template-cart', postId: 1 }, rules, saved: { 'cr-ref-9': { block: 'woocommerce/cart', attrs: {} } }, db: null } );
	assert.match( op.writes[ 0 ].value, /@media[^{]*\{ *\.sum-layout\{align-items:flex-start\}/ );
} );
