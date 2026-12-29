// A block placed inside a wrapper nothing writes (a shop template's) takes the gap the draft puts below it as its bottom margin,
// in place of its own zero (lib/fill-gap-margin.mjs::gapUnheld, read by lib/fill-read.mjs::flexItemsInPage).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dropGapTwins, gapMarginOf, gapUnheld, stepBlocks } from '../lib/fill-gap-margin.mjs';
import { liveReads } from '../lib/fill-config.mjs';
import { configText } from '../lib/pairs.mjs';
import { flexItemsInPage, applyFlexItems, jobsFor } from '../lib/fill-read.mjs';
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

// A checkout whose gift step and note each took the draft's 22px gap as a margin, as Fill writes them before the host's step margin.
function checkout( { top = false } = {} ) {
	const gift = { name: 'sgs/gift-order', attributes: { className: 'cr-ref-x-2' } };
	const note = { name: 'sgs/commerce-note', attributes: { className: 'cr-ref-x-3' } };
	const fields = { name: 'woocommerce/checkout-fields-block', attributes: { className: 'cr-ref-x-1' }, innerBlocks: [ gift, note ] };
	const host = { name: 'woocommerce/checkout', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [ fields ] };
	const flat = [ host, fields, gift, note ];
	const below = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '2:': { gapBelow: 22 }, '3:': { gapBelow: 22 } } ] ) );
	const st = { flat, db: { prepare: () => ( { get: () => undefined } ) }, reads: { widths: below } };
	const writes = [];
	for ( const [ index, node ] of [ [ 2, gift ], [ 3, note ] ] ) {
		const out = gapUnheld( st, { index, parent: 1 }, { id: `${ index }:`, slot: '' }, 'margin-bottom', { 375: '0px', 768: '0px', 1440: '0px' } );
		node.attributes.margin = { desktop: { ...( top ? { top: '5px' } : {} ), bottom: out[ 1440 ] } };
		top && writes.push( { index, prop: 'margin-top', attr: 'margin', slot: '', after: structuredClone( node.attributes.margin ) } );
		writes.push( { index, prop: 'margin-bottom', attr: 'margin', slot: '', after: structuredClone( node.attributes.margin ) } );
	}
	return { flat, gift, note, host, writes };
}
const stepMargin = { index: 0, prop: 'margin', slot: 'step', attr: 'sgsStepMargin', after: { mobile: { bottom: '30px' }, desktop: { bottom: '36.5px' } } };

test( 'MUST FAIL: a block drawn as a step of its host takes the host step margin, so its own is not written; another block keeps its own', () => {
	const c = checkout();
	c.writes.push( stepMargin );
	dropGapTwins( { writes: c.writes, flat: c.flat } );
	assert.equal( c.gift.attributes.margin, undefined );
	assert.deepEqual( c.writes.map( ( w ) => [ w.index, w.prop ] ), [ [ 3, 'margin-bottom' ], [ 0, 'margin' ] ] );
	assert.deepEqual( gapMarginOf( c.gift ), { 375: 30, 768: 36.5, 1440: 36.5 } );
	assert.equal( c.note.attributes.margin.desktop.bottom, '22px' );
	assert.deepEqual( gapMarginOf( c.note ), { 375: 22, 768: 22, 1440: 22 } );
} );

test( 'only the bottom side goes, and only under a host that writes a resting step margin', () => {
	const c = checkout( { top: true } );
	c.writes.push( stepMargin );
	dropGapTwins( { writes: c.writes, flat: c.flat } );
	assert.deepEqual( c.gift.attributes.margin, { desktop: { top: '5px' } } );
	assert.deepEqual( c.writes.find( ( w ) => 2 === w.index ).after, { desktop: { top: '5px' } } );
	for ( const other of [ [], [ { ...stepMargin, state: 'hover' } ], [ { ...stepMargin, slot: 'step-heading' } ], [ { ...stepMargin, prop: 'padding' } ] ] ) {
		const d = checkout();
		d.writes.push( ...other );
		dropGapTwins( { writes: d.writes, flat: d.flat } );
		assert.equal( d.gift.attributes.margin.desktop.bottom, '22px' );
		assert.deepEqual( gapMarginOf( d.gift ), { 375: 22, 768: 22, 1440: 22 } );
	}
} );

test( 'every block the rule names prints the checkout step class its margin needs', () => {
	const src = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/commerce-blocks/gift/component.js', import.meta.url ), 'utf8' );
	assert.deepEqual( stepBlocks(), { elements: [ 'step' ], blocks: [ 'sgs/gift-order' ] } );
	assert.match( src, /wc-block-components-checkout-step/ );
} );

test( 'MUST FAIL: a margin standing in for a gap is held from Solve and its space printed on the walker pair; a node without one has neither', () => {
	const c = checkout();
	const nodes = c.flat.map( ( n, index ) => ( { index, name: n.name, targets: [], node: {} } ) );
	const pairs = [ 'cr-ref-x-1', 'cr-ref-x-3' ].map( ( ref ) => ( { ref, draft: { tpl: 'Root/1#0' } } ) );
	const [ fields, note ] = liveReads( pairs, { nodes, tree: [ c.host ], writes: [], calFor: () => null } );
	assert.equal( fields.held, undefined );
	assert.equal( fields.gapSpace, undefined );
	assert.match( note.held[ 'margin-bottom' ], /gap/ );
	assert.deepEqual( note.gapSpace, { 375: 22, 768: 22, 1440: 22 } );
	const text = configText( 'x.fill-base.mjs', 'x', [ note ] );
	assert.match( text, /gapSpace: \{"375":22,"768":22,"1440":22\}/ );
} );

// The reads of a field's root, its job built from the tree node (its content words with it).
async function fieldSpace( html, attributes = {} ) {
	const page = await ( await browser() ).newPage();
	try {
		await page.setContent( `<!doctype html>${ html }` );
		const jobs = jobsFor( [ { index: 0, children: [], targets: [ { id: '0:', finder: '.one', slot: '' } ], node: { attributes } } ] );
		const items = await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
		const widths = { '0:': { styles: { 'flex-shrink': '1' } } };
		applyFlexItems( widths, jobs, items );
		return { gap: widths[ '0:' ].gapBelow ?? 0, room: widths[ '0:' ].roomBelow ?? 0 };
	} finally {
		await page.close();
	}
}

const column = ( inside ) => `<div style="display:flex;flex-direction:column;gap:8px">${ inside }</div>`;

test( 'MUST FAIL: the space below a field is read only when the next element is another block, never its own hint', async () => {
	const hinted = column( '<input class="one" data-fill-owner="0"><span>Only if you have one</span>' );
	assert.equal( ( await fieldSpace( hinted, { helpText: 'Only if you have one' } ) ).gap, 0 );
	assert.equal( ( await fieldSpace( column( '<input class="one"><span data-fill-owner="0">9 digits</span>' ) ) ).gap, 0, 'a part read as the node\'s own' );
	assert.equal( ( await fieldSpace( column( '<input class="one"><span>Only if you have one</span><textarea data-fill-owner="3"></textarea>' ), { helpText: 'Only if you have one' } ) ).gap, 8, 'the next block follows the hint' );
	assert.equal( ( await fieldSpace( column( '<input class="one"><textarea data-fill-owner="1"></textarea>' ), { label: 'To' } ) ).gap, 8 );
	assert.equal( ( await fieldSpace( column( '<input class="one"><span>Delivered in three days</span>' ), { label: 'To' } ) ).gap, 8, 'words the node does not hold' );
} );

test( 'MUST FAIL: the room a line leaves under a text box is read; a box straight inside a flex label has none', async () => {
	const font = 'font-family:Arial;font-size:16px;line-height:1.6';
	const plain = await fieldSpace( `<div style="${ font }"><textarea class="one" style="height:120px;margin:0"></textarea></div>` );
	assert.ok( plain.room >= 4 && plain.room <= 12, `room ${ plain.room }` );
	const scaled = await fieldSpace( `<div style="${ font };transform:scale(0.96)"><textarea class="one" style="height:120px;margin:0"></textarea></div>` );
	assert.ok( Math.abs( scaled.room - plain.room ) < 0.6, `scaled ${ scaled.room } for ${ plain.room }` );
	assert.equal( ( await fieldSpace( `<label style="${ font };display:flex;flex-direction:column"><textarea class="one" style="margin:0"></textarea></label>` ) ).room, 0 );
	assert.equal( ( await fieldSpace( `<div style="${ font }"><textarea class="one" style="display:block;margin:0"></textarea></div>` ) ).room, 0 );
} );

test( 'MUST FAIL: the room below is added to the margin, under a paired parent too, and never on top of a parent gap that takes it', () => {
	const st = ( margins ) => ( {
		flat: [ { name: 'sgs/container' }, { name: 'sgs/form-field-textarea' } ],
		reads: { widths: { 1440: { '0:': { styles: {} }, '1:': { roomBelow: 8.5, gapBelow: 22 } } } },
		db: { prepare: () => ( { get: () => ( { 1: 1 } ) } ) },
		margins,
	} );
	const run2 = ( s, v = '0px' ) => gapUnheld( s, rec, target, 'margin-bottom', { 1440: v } )[ 1440 ];
	const held = st( new Map() );
	assert.equal( run2( held ), '8.5px' );
	assert.deepEqual( gapMarginOf( held.flat[ 1 ] ), { 1440: 8.5 } );
	assert.equal( run2( st( new Map() ), '6px' ), '14.5px' );
	assert.equal( run2( st( new Map( [ [ 1, { 1440: [ 'margin-bottom' ] } ] ] ) ) ), '0px' );
} );

test( 'MUST FAIL: a sub-heading in a form\'s step takes no space of its own where the form holds the draft grid\'s gap', () => {
	const inForm = ( formGrid ) => {
		const st = {
			flat: [ { name: 'sgs/form' }, { name: 'sgs/form-step' }, { name: 'sgs/heading' } ],
			nodes: [ { index: 0, parent: null, name: 'sgs/form', formGrid }, { index: 1, parent: 0, name: 'sgs/form-step' }, { index: 2, parent: 1, name: 'sgs/heading' } ],
			reads: { widths: { 1440: { '2:': { gapBelow: 20 } } } },
			db: { prepare: () => ( { get: () => undefined } ) },
		};
		return gapUnheld( st, st.nodes[ 2 ], { id: '2:', slot: '' }, 'margin-bottom', { 1440: '0px' } )[ 1440 ];
	};
	assert.equal( inForm( { desktop: { row: 20, column: 18 } } ), '0px' );
	assert.equal( inForm( undefined ), '20px', 'the opposite: a form whose grid was not read leaves the gap to the heading' );
} );
