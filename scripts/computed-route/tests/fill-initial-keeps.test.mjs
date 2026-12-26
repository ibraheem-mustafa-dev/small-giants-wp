// lib/fill-initial-keeps.mjs: a CSS initial value never removes a declared size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialKeeps } from '../lib/fill-initial-keeps.mjs';

const TILE = '.grid > .item';
const PICTURE = '.grid > .item > .media';

// One node, its writes and settled rows, the draft box of its root at 375.
const run = ( { writes, settled = [], cal, height = 48 } ) => {
	const flat = [ { attributes: { className: 'cr-ref-t-0', ...Object.fromEntries( writes.map( ( w ) => [ w.attr, w.after ] ) ) } } ];
	const rec = { index: 0, name: 'sgs/any', targets: [ { slot: '', id: 'root' } ] };
	const st = { flat, nodes: [ rec ], calFor: () => cal, out: { writes: writes.map( ( w ) => ( { node: 'cr-ref-t-0', before: null, ...w } ) ), settled: settled.map( ( r ) => ( { node: 'cr-ref-t-0', ...r } ) ) }, reads: { widths: { 375: { root: { rect: { w: 48, h: height }, styles: {} } } } } };
	return { undone: initialKeeps( st ), attributes: flat[ 0 ].attributes, st };
};

const ratio = { slot: PICTURE, prop: 'aspect-ratio', attr: 'itemRatio', after: { desktop: 'auto' }, widths: [ 1440 ] };
const square = { slot: TILE, property: 'aspect-ratio', value: '1 / 1', reason: 'equal' };
const ratioCal = { settings: { itemRatio: { slots: [ TILE, PICTURE ] } } };
const floor = { slot: '', prop: 'min-height', attr: 'minHeight', after: { mobile: 'auto' }, widths: [ 375 ] };
const floorCal = { elements: { '': { 375: { 'min-height': '48px' } } } };

test( 'MUST FAIL: auto read off the picture never removes the square its tile holds', () => {
	const { undone, attributes, st } = run( { writes: [ ratio ], settled: [ square ], cal: ratioCal } );
	assert.equal( undone, 1 );
	assert.equal( 'itemRatio' in attributes, false );
	assert.equal( st.out.writes.length, 0 );
	assert.equal( st.out.settled.at( -1 ).reason, 'initial-kept' );
} );

test( 'MUST FAIL: min-height auto never removes the floor a 48px draft box stands on', () => {
	const { undone, attributes } = run( { writes: [ floor ], cal: floorCal } );
	assert.equal( undone, 1 );
	assert.equal( 'minHeight' in attributes, false );
} );

test( 'a draft box shorter than the floor still removes it', () => {
	assert.equal( run( { writes: [ floor ], cal: floorCal, height: 12 } ).undone, 0 );
} );

test( 'auto stands where no other slot holds a declared value, or the setting does not paint that slot', () => {
	assert.equal( run( { writes: [ ratio ], cal: ratioCal } ).undone, 0 );
	assert.equal( run( { writes: [ ratio ], settled: [ { ...square, value: 'auto' } ], cal: ratioCal } ).undone, 0 );
	assert.equal( run( { writes: [ ratio ], settled: [ square ], cal: { settings: { itemRatio: { slots: [ PICTURE ] } } } } ).undone, 0 );
} );

test( 'a declared value written over another is never taken back', () => {
	assert.equal( run( { writes: [ { ...ratio, after: { desktop: '4 / 3' } } ], settled: [ square ], cal: ratioCal } ).undone, 0 );
} );

test( 'MUST FAIL: a 0px gap read off the root never closes up the list its setting also paints', () => {
	const gap = { slot: '', prop: 'column-gap', attr: 'gap', after: { desktop: '0px' }, widths: [ 1440 ] };
	const list = { slot: '.wrap > .list', property: 'column-gap', value: '16px', reason: 'equal' };
	const cal = { settings: { gap: { slots: [ '', '.wrap > .list' ] } } };
	const { undone, attributes } = run( { writes: [ gap ], settled: [ list ], cal } );
	assert.equal( undone, 1 );
	assert.equal( 'gap' in attributes, false );
	// A list that shows no gap of its own holds nothing to remove.
	assert.equal( run( { writes: [ gap ], settled: [ { ...list, value: '0px' } ], cal } ).undone, 0 );
} );
