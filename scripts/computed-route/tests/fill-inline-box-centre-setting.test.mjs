// A centred inline-block heading is centred through the block's own alignment setting. lib/fill-inline-box.mjs::centreSides
// asks the resolver for margin-left/right auto, which sgs/heading cannot hold (its margin setting is a box of lengths), so the pass raises
// and writes nothing; the heading stays full width and its underline runs the line (IN-060, IN-078). sgs/heading has `boxAlign`
// (left, centre, right), which lib/fill-capped-place.mjs::placeSetting finds; the inline-box pass never asks for it. Same harness as
// tests/fill-inline-box.test.mjs, with the real framework DB so placeSetting answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
// sgs/heading's margin settings are boxes of lengths: no setting holds `auto`; its width setting prints fit-content.
const resolver = ( { prop, draft } ) => ( prop.startsWith( 'margin' )
	? { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting holds auto` }
	: { status: 'written', writes: [ { attr: 'customWidth', value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft } );
function world( block, { boxW = 240, centredAt = [ 375, 768, 1440 ] } = {} ) {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'p' }, { name: block, attributes: {}, ref: 'h' } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: index ? 0 : null, node: n, children: index ? [] : [ 1 ], targets: [ { id: `${ index }:`, index, slot: '', finder: 'x' } ] } ) );
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 0, w, h: 200 }, tag: 'section', styles: {} },
		'1:': { rect: { x: centredAt.includes( w ) ? Math.round( ( w - boxW ) / 2 ) : 0, y: 20, w: boxW, h: 60 }, tag: 'h2', styles: {} },
	} ] ) );
	return { flat, nodes, reads: { widths, declared: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': {}, '1:': {} } ] ) ) }, refOf: ( n ) => n.ref };
}
const paint = { elements: { '': Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { display: 'block' } ] ) ) } };
const rowOf = ( block ) => ( { node: 'h', block, slot: '', property: 'display', value: 'inline-block', reason: `no-setting: no layout setting holds display:inline-block on ${ block } ""` } );
const run = ( w, block, resolveWith = resolver ) => dimensionWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ rowOf( block ) ], calFor: () => paint, scope: 'home', resolver: resolveWith, date: '2026-12-12' } );

test( 'MUST FAIL: a centred inline-block sgs/heading is centred through boxAlign, so the row settles with width fit-content', () => {
	const w = world( 'sgs/heading' );
	const r = run( w, 'sgs/heading' );
	const a = w.flat[ 1 ].attributes;
	assert.deepEqual( r.unmapped, [], `the row stays unmapped: ${ r.unmapped[ 0 ]?.reason }` );
	assert.ok( [ 'centre', { desktop: 'centre' } ].some( ( v ) => JSON.stringify( v ) === JSON.stringify( a.boxAlign ) ), `boxAlign written: ${ JSON.stringify( a.boxAlign ) }` );
	assert.deepEqual( a.customWidth, { desktop: 'fit-content' } );
} );

test( 'negative control: a block with no position setting and no margin auto still raises and writes nothing', () => {
	const w = world( 'sgs/not-a-block' );
	const r = run( w, 'sgs/not-a-block' );
	assert.deepEqual( w.flat[ 1 ].attributes, {} );
	assert.match( r.unmapped[ 0 ].reason, /inline-box: .*holds no margin-left auto/ );
} );

// Indus Home's two rows: headings 240 and 298 px wide, centred at every width (cr-ref-home-13, cr-ref-home-78 in the Indus fill record).
for ( const boxW of [ 240, 298 ] ) {
	test( `a ${ boxW }px centred heading is centred at every width and stays fit-content`, () => {
		const w = world( 'sgs/heading', { boxW } );
		const r = run( w, 'sgs/heading' );
		assert.deepEqual( r.unmapped, [] );
		assert.deepEqual( w.flat[ 1 ].attributes.boxAlign, { desktop: 'centre' } );
		assert.deepEqual( w.flat[ 1 ].attributes.customWidth, { desktop: 'fit-content' } );
		assert.ok( ! ( 'marginLeft' in w.flat[ 1 ].attributes ) && ! ( 'margin' in w.flat[ 1 ].attributes ), 'no margin written' );
	} );
}

test( 'a heading centred on tablet only is centred there and put back to left on mobile, never centred on desktop', () => {
	const w = world( 'sgs/heading', { centredAt: [ 768 ] } );
	run( w, 'sgs/heading' );
	const v = w.flat[ 1 ].attributes.boxAlign;
	assert.equal( v?.tablet, 'centre' );
	assert.notEqual( v?.desktop, 'centre' );
	assert.notEqual( v?.mobile, 'centre' );
} );

test( 'a heading the draft leaves at the left edge gets no boxAlign', () => {
	const w = world( 'sgs/heading', { centredAt: [] } );
	run( w, 'sgs/heading' );
	assert.equal( w.flat[ 1 ].attributes.boxAlign, undefined );
} );

test( 'a block with no position setting but a margin setting that holds auto is still centred through margins (control: unchanged)', () => {
	const w = world( 'sgs/not-a-block' );
	const auto = ( { prop, draft } ) => ( { status: 'written', writes: [ { attr: prop, value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft } );
	const r = run( w, 'sgs/not-a-block', auto );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( w.flat[ 1 ].attributes[ 'margin-left' ], { desktop: 'auto' } );
	assert.deepEqual( w.flat[ 1 ].attributes[ 'margin-right' ], { desktop: 'auto' } );
} );
