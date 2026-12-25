// A marquee frame's clip and end fade belong to the running marquee (lib/fill-marquee-frame.mjs): never Custom CSS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { marqueeFrame } from '../lib/fill-marquee-frame.mjs';

const MASK = 'linear-gradient(90deg, rgba(0, 0, 0, 0), rgb(0, 0, 0) 5%, rgb(0, 0, 0) 95%, rgba(0, 0, 0, 0))';
const run = ( motion, rows ) => {
	const node = { name: 'sgs/brand-strip', attributes: motion ? { sgsMotion: motion } : {} };
	const out = marqueeFrame( { nodes: [ { index: 0, name: node.name } ], flat: [ node ], refOf: () => 'strip', unmapped: rows.map( ( [ property, value, slot = '' ] ) => ( { node: 'strip', block: node.name, slot, property, value, widths: [ 375, 1440 ] } ) ) } );
	return { node, out };
};
const running = () => ( { v: 1, elements: { root: { effects: [ { id: 'marquee-1', effect: 'marquee', values: { speed: 45 } } ] } } } );

test( 'a running strip: the root clip and fade leave Custom CSS, the fade written on the effect', () => {
	const { node, out } = run( running(), [ [ 'mask-image', MASK ], [ 'overflow-x', 'hidden' ], [ 'overflow-y', 'hidden' ], [ 'padding-top', '8px' ] ] );
	assert.deepEqual( out.unmapped.map( ( r ) => r.property ), [ 'padding-top' ] );
	assert.equal( out.answered.length, 3 );
	assert.deepEqual( node.attributes.sgsMotion.elements.root.effects[ 0 ].values, { speed: 45, edgeFade: true, edgeFadeWidth: 5 } );
	assert.equal( out.writes.length, 1 );
} );

test( 'a strip that does not move keeps its own clip and mask', () => {
	const { out } = run( null, [ [ 'mask-image', MASK ], [ 'overflow-x', 'hidden' ] ] );
	assert.equal( out.unmapped.length, 2 );
	assert.equal( out.writes.length, 0 );
} );

test( 'a mask that is no end fade, a scrolling overflow and a part\'s own clip are left alone', () => {
	const { out } = run( running(), [ [ 'mask-image', 'radial-gradient(circle, rgb(0, 0, 0) 60%, rgba(0, 0, 0, 0))' ], [ 'overflow-x', 'auto' ], [ 'overflow-x', 'hidden', '.sgs-brand-strip__item' ] ] );
	assert.equal( out.unmapped.length, 3 );
	assert.equal( out.writes.length, 0 );
} );
