// The layout a draft states that no setting holds (Spec 48 FR-48-135, lib/part-look-layout-gaps.mjs): listed for a person, never written.
// Read in a real browser from a planted basket row whose quantity line stands between two located parts.
// Mutation list: tests/part-look-layout-gaps.mutations.json. Run: node --test tests/part-look-layout-gaps.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { LAYOUT_PROPS, layoutGaps, layoutGapsLine, layoutInPage, unownedGaps } from '../lib/part-look-layout-gaps.mjs';
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { FAMILY, READ_PROPS, primitive } from '../lib/fill-part-look.mjs';
import { RAW_PROPS } from '../lib/part-look-resolve.mjs';
import { REPO } from '../lib/capabilities.mjs';

const ROW = `<!doctype html><style>*{margin:0} .row{display:grid;grid-template-columns:80px 1fr;align-items:center;gap:16px} .qty{display:flex;align-items:center;gap:12px;flex-wrap:wrap} .step{display:flex} .one{display:flex;gap:9px;justify-content:center}</style>
<div class="sc-host" data-sc-name="Basket"><div class="row" data-dc-tpl="5"><i>x</i><div class="text" data-dc-tpl="6"><b>Zookies</b><div class="qty" data-dc-tpl="7"><span class="step" data-dc-tpl="8"><u>1</u></span><a class="remove" data-dc-tpl="9">Remove</a></div><p class="one"><em class="only">x</em></p></div></div>`;
const ITEMS = [ { part: 'item', selector: '.row' }, { part: 'stepper', selector: '.step' }, { part: 'remove', selector: '.remove' }, { part: 'only', selector: '.only' }, { part: 'gone', selector: '.nowhere' } ];

async function holders() {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( ROW );
		return await page.evaluate( layoutInPage, { items: ITEMS, keyOf: tplKeyOf.toString() } );
	} finally {
		await browser.close();
	}
}
const setting = ( css_element, css_property, css_state = '' ) => ( { css_element, css_property, css_state } );
const short = ( gaps ) => gaps.map( ( g ) => `${ g.part ?? `(${ g.inside } > ${ g.around })` } ${ g.property } ${ g.draft[ 1440 ] }` ).sort();

test( 'MUST FAIL: the quantity line no locator names is listed with its gap, wrap and alignment, beside a located part whose layout has no setting', async () => {
	const read = await holders();
	const gaps = layoutGaps( { holders: { 1440: read }, rows: [ setting( 'item', 'column-gap' ), setting( 'item', 'align-items', 'hover' ) ] } );
	assert.deepEqual( short( gaps ), [ '(item > stepper,remove) align-items center', '(item > stepper,remove) flex-wrap wrap', '(item > stepper,remove) gap 12px', 'item align-items center' ] );
	assert.ok( gaps.find( ( g ) => 'gap' === g.property ).element, 'the unnamed element carries its draft key' );
	// A gap round one child lays out nothing, so the line under it is no row.
	assert.ok( ! gaps.some( ( g ) => '9px' === g.draft[ 1440 ] ) );
} );

test( 'negative controls: a setting that holds the property, and a node of the tree that owns the element, leave no row', async () => {
	const read = await holders();
	const held = layoutGaps( { holders: { 1440: read }, rows: [ setting( 'item', 'gap,align-items' ) ] } );
	assert.ok( ! held.some( ( g ) => g.part ) );
	const line = held.find( ( g ) => 'gap' === g.property );
	assert.equal( unownedGaps( held, [ { draftRef: { tpl: line.element } } ] ).length, 0 );
	assert.equal( unownedGaps( held, [ { draftSlots: { row: { tpl: line.element } } } ] ).length, 0 );
	assert.equal( unownedGaps( held, [ { draftRef: { tpl: 'Other/1#0' } } ] ).length, held.length );
} );

test( 'MUST FAIL: the copies of a repeated element are one row with a value per width', () => {
	const one = ( n, gap ) => ( { named: `Root/7#${ n }`, tag: 'div', words: '1', parts: [], inside: [ 'item' ], around: [ 'remove' ], layout: { gap } } );
	const gaps = layoutGaps( { holders: { 1440: [ one( 0, '12px' ), one( 1, '12px' ) ], 375: [ one( 0, '8px' ) ] }, rows: [] } );
	assert.deepEqual( gaps.map( ( g ) => g.draft ), [ { 375: '8px', 1440: '12px' } ] );
} );

test( 'the run\'s line counts each surface\'s rows and says nothing where there are none', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'layout-gaps-' ) );
	const run = ( key, layoutGaps_ ) => {
		const out = path.join( dir, key );
		fs.mkdirSync( out );
		layoutGaps_ && fs.writeFileSync( path.join( out, 'fill-report.json' ), JSON.stringify( { layoutGaps: layoutGaps_ } ) );
		return { key, out };
	};
	try {
		const [ cart, home, none ] = [ run( 'cart', [ {}, {} ] ), run( 'home', [] ), run( 'none', null ) ];
		assert.match( layoutGapsLine( [ cart, home, none ] ), /^layout no setting holds: 2 \(cart 2\)/ );
		assert.equal( layoutGapsLine( [ home, none ] ), null );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

// A setting for a property the reader cannot read is never filled, and the list above calls that property held, so nothing would say it.
test( 'MUST FAIL: every property a layout row or a commerce look column names is one the part reader reads and converts', () => {
	// `typography` stands for the text properties; `display` (show or hide a part) is chosen by data/part-look-modes.json, never read as a look.
	const elsewhere = new Set( [ 'typography', 'display' ] );
	const { columns } = JSON.parse( fs.readFileSync( path.join( REPO, 'plugins/sgs-blocks/includes/woocommerce/commerce-look/selectors.json' ), 'utf8' ) );
	const named = [ ...new Set( [ ...LAYOUT_PROPS, ...Object.values( columns ).map( ( c ) => c.css ) ] ) ].filter( ( p ) => ! elsewhere.has( p ) );
	assert.ok( named.length > 15 );
	assert.deepEqual( named.filter( ( p ) => ! ( p in FAMILY ) && ! RAW_PROPS.has( p ) ), [] );
	assert.ok( READ_PROPS.includes( 'flex-wrap' ) );
} );

test( 'MUST FAIL: a wrapping row reads as wrap, a row that does not as nowrap, and a box that is no flex row as nothing', () => {
	assert.equal( primitive( 'flex-wrap', { display: 'flex', 'flex-wrap': 'wrap' } ), 'wrap' );
	assert.equal( primitive( 'flex-wrap', { display: 'flex', 'flex-wrap': 'nowrap' } ), 'nowrap' );
	assert.equal( primitive( 'flex-wrap', { display: 'grid', 'flex-wrap': 'nowrap' } ), null );
} );
