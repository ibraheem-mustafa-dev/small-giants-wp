// lib/fill-shared-element.mjs::capInsideHeld: one draft box split into a padded part above and a capped block inside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { capInsideHeld } from '../lib/fill-shared-element.mjs';

const ANSWER = { tpl: 'Root/9#0' };
const state = ( { writes = [], settled = [] } = {} ) => {
	const flat = [ { name: 'sgs/accordion', attributes: { className: 'cr-ref-a' } }, { name: 'sgs/accordion-item', attributes: {} }, { name: 'sgs/text', attributes: {} } ];
	const nodes = [
		{ name: 'sgs/accordion', index: 0, parent: null, targets: [ { slot: '.sgs-accordion-item__content', finder: ANSWER } ] },
		{ name: 'sgs/accordion-item', index: 1, parent: 0, targets: [] },
		{ name: 'sgs/text', index: 2, parent: 1, targets: [ { slot: '', finder: ANSWER } ] },
	];
	return { st: { flat, nodes, out: { writes, settled } }, rec: nodes[ 2 ], target: nodes[ 2 ].targets[ 0 ] };
};
const snap = ( width, boxWidth = width ) => ( { styles: { width: `${ width }px`, 'padding-left': '20px', 'padding-right': '20px' }, layoutRect: { w: boxWidth } } );
const held = ( prop ) => ( { node: 'cr-ref-a', slot: '.sgs-accordion-item__content', prop } );
const run = ( setup, snaps, draft ) => {
	const { st, rec, target } = state( setup );
	return capInsideHeld( st, rec, target, snaps, draft );
};

test( 'a cap on a border box loses the side padding a part above holds', () => {
	const out = run( { writes: [ held( 'padding-left' ), held( 'padding-right' ) ] }, { 1440: snap( 640 ) }, { 1440: '640px' } );
	assert.deepEqual( out, { draft: { 1440: '600px' }, cut: { 1440: 40 } } );
} );

test( 'a side the part shows by default counts as held', () => {
	const settled = [ 'padding-left', 'padding-right' ].map( ( property ) => ( { node: 'cr-ref-a', slot: '.sgs-accordion-item__content', property, reason: 'equal' } ) );
	assert.equal( run( { settled }, { 1440: snap( 640 ) }, { 1440: '640px' } ).draft[ 1440 ], '600px' );
} );

test( 'a content box keeps its cap: its padding is outside it', () => {
	assert.equal( run( { writes: [ held( 'padding-left' ), held( 'padding-right' ) ] }, { 1440: snap( 640, 680 ) }, { 1440: '640px' } ), null );
} );

test( 'no padding held above, or no pixel cap: nothing is cut', () => {
	assert.equal( run( {}, { 1440: snap( 640 ) }, { 1440: '640px' } ), null );
	assert.equal( run( { writes: [ held( 'padding-bottom' ) ] }, { 1440: snap( 640 ) }, { 1440: '640px' } ), null );
	assert.equal( run( { writes: [ held( 'padding' ) ] }, { 1440: snap( 640 ) }, { 1440: '60ch' } ), null );
} );
