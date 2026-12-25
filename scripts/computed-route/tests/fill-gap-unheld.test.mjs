// A block placed inside a wrapper nothing writes (a shop template's) takes the gap the draft puts below it as its bottom margin,
// in place of its own zero (lib/fill-gap-margin.mjs::gapUnheld, read by lib/fill-read.mjs::flexItemsInPage).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { dropGapTwins, gapUnheld } from '../lib/fill-gap-margin.mjs';
import { flexItemsInPage, applyFlexItems } from '../lib/fill-read.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

let shared;
const browser = () => ( shared ??= import( 'playwright' ).then( ( { chromium } ) => chromium.launch() ) );
after( async () => shared && ( await shared ).close() );

async function gapsFor( parentStyle, second = '<fieldset style="margin:0;height:40px">b</fieldset>' ) {
	const page = await ( await browser() ).newPage();
	try {
		await page.setContent( `<form style="${ parentStyle }"><fieldset class="one" style="margin:0;height:40px">a</fieldset>${ second }</form>` );
		const jobs = [ { id: '0:', finder: '.one', root: true, owner: '0' } ];
		const items = await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
		const widths = { '0:': { styles: { 'flex-shrink': '1' } } };
		applyFlexItems( widths, jobs, items );
		return widths[ '0:' ].gapBelow ?? 0;
	} finally {
		await page.close();
	}
}

test( 'MUST FAIL: the gap a flex column or a grid puts below a box is read; a row, a plain block and the last box have none', async () => {
	assert.equal( await gapsFor( 'display:flex;flex-direction:column;gap:22px' ), 22 );
	assert.equal( await gapsFor( 'display:grid;row-gap:14px' ), 14 );
	assert.equal( await gapsFor( 'display:flex;gap:22px' ), 0 );
	assert.equal( await gapsFor( 'display:block' ), 0 );
	assert.equal( await gapsFor( 'display:flex;flex-direction:column;gap:22px', '<fieldset style="display:none">b</fieldset>' ), 0 );
} );

const state = ( { parentName = 'woocommerce/checkout-fields-block', parentRead = false, holdsGap = false } = {} ) => ( {
	flat: [ { name: parentName }, { name: 'sgs/gift-order' } ],
	reads: { widths: { 375: { '1:': { gapBelow: 22 }, ...( parentRead ? { '0:': { styles: {} } } : {} ) }, 1440: { '1:': {} } } },
	db: { prepare: () => ( { get: () => ( holdsGap ? { 1: 1 } : undefined ) } ) },
} );
const rec = { index: 1, parent: 0 };
const target = { id: '1:', slot: '' };
const zero = { 375: '0px', 1440: '0px' };
const run = ( o, prop = 'margin-bottom', draft = zero ) => gapUnheld( state( o ), rec, target, prop, draft );

test( 'MUST FAIL: a zero margin under an unwritten wrapper is the draft gap; a paired or gap-holding parent keeps the zero', () => {
	assert.deepEqual( run(), { 375: '22px', 1440: '0px' } );
	assert.deepEqual( run( { parentRead: true } ), zero );
	assert.deepEqual( run( { holdsGap: true } ), zero );
	assert.deepEqual( run( {}, 'margin-top' ), zero );
	assert.deepEqual( run( {}, 'margin-bottom', { 375: '8px' } ), { 375: '8px' }, 'a margin the draft states stays' );
} );

test( 'a column gap written above the node takes the margin back: the two never stack', () => {
	const bar = { name: 'sgs/free-delivery-bar', attributes: {} };
	const note = { name: 'sgs/commerce-note', attributes: {} };
	const cart = { name: 'woocommerce/cart', attributes: {}, innerBlocks: [ { name: 'woocommerce/cart-items-block', innerBlocks: [ bar, note ] } ] };
	const flat = [ cart, cart.innerBlocks[ 0 ], bar, note ];
	const st = {
		flat,
		db: { prepare: () => ( { get: () => undefined } ) },
		reads: { widths: { 1440: { '2:': { gapBelow: 16 }, '3:': { gapBelow: 22 } } } },
	};
	const writes = [];
	for ( const [ index, node ] of [ [ 2, bar ], [ 3, note ] ] ) {
		const out = gapUnheld( st, { index, parent: 1, id: index }, { id: `${ index }:`, slot: '' }, 'margin-bottom', { 1440: '0px' } );
		node.attributes.margin = { desktop: { bottom: out[ 1440 ] } };
		writes.push( { index, prop: 'margin-bottom', attr: 'margin', after: structuredClone( node.attributes.margin ) } );
	}
	writes.push( { index: 0, prop: 'gap', slot: 'items-column', after: { desktop: '16px' } } );
	dropGapTwins( { writes, flat } );
	assert.equal( bar.attributes.margin.desktop.bottom, '0px' );
	assert.equal( writes[ 0 ].after.desktop.bottom, '0px' );
	// A margin that is not that column's gap is left.
	assert.equal( note.attributes.margin.desktop.bottom, '22px' );
} );
