// A child wider than the column a block's stylesheet holds lifts that hold (lib/fill-full-bleed.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fullBleedWrites } from '../lib/fill-full-bleed.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const look = ( max, path = '.sgs-hero__content' ) => ( { settings: {}, unplaced: { contentWidth: 'its rule picks no element of the default look' }, elements: { [ path ]: { 1440: { 'max-width': max } } } } );

// A block holding one child. `wide` is the child's width at 1440.
function world( { block = 'sgs/hero', wide = 1440, cal = look( '1400px' ), attributes = {} } = {} ) {
	const flat = [ { name: block, attributes, ref: 'n0' }, { name: 'sgs/trust-bar', attributes: {}, ref: 'n1' } ];
	const nodes = flat.map( ( node, index ) => ( { index, name: node.name, children: index ? [] : [ 1 ], targets: [ { id: `${ index }:`, index, slot: '' } ] } ) );
	const reads = { widths: { 1440: { '0:': { rect: { x: 0, y: 0, w: 1440, h: 600 } }, '1:': { rect: { x: 0, y: 500, w: wide, h: 100 } } } } };
	return { nodes, flat, refOf: ( n ) => n.ref, reads, db, calFor: () => cal };
}
const written = ( w ) => fullBleedWrites( w ).writes.map( ( r ) => [ r.node, r.attr, r.after ] );

test( 'MUST FAIL: a strip the draft draws from edge to edge lifts the column hold', () => {
	const w = world();
	assert.deepEqual( written( w ), [ [ 'n0', 'contentWidth', { desktop: 'full' } ] ] );
	assert.deepEqual( w.flat[ 0 ].attributes.contentWidth, { desktop: 'full' } );
} );

test( 'a child inside the column, a column nothing holds, a measured band, a held value and a default with a width get nothing', () => {
	assert.deepEqual( written( world( { wide: 1240 } ) ), [] );
	assert.deepEqual( written( world( { cal: look( 'none' ) } ) ), [] );
	assert.deepEqual( written( world( { cal: { ...look( '1400px' ), settings: { contentWidth: { slot: '.sgs-container__inner' } }, conditionalSettings: { contentWidth: {} } } } ) ), [] );
	assert.deepEqual( written( world( { attributes: { contentWidth: { desktop: '980px' } } } ) ), [] );
	assert.deepEqual( written( world( { block: 'sgs/container' } ) ), [] );
} );

test( 'a column held at another width is lifted past that width', () => {
	assert.deepEqual( written( world( { wide: 960, cal: look( '900px' ) } ) ), [ [ 'n0', 'contentWidth', { desktop: 'full' } ] ] );
} );
