// A growing item that pushes the next one to the foot of its card is read as the block's own switch (lib/fill-foot-pin.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { footPins } from '../lib/fill-foot-pin.mjs';

const SLOT = ( part ) => `.sgs-post-grid__card:nth-of-type(1) > .sgs-post-grid__content > .sgs-post-grid__${ part }`;
const run = ( grow, { attributes = {}, block = 'sgs/post-grid' } = {} ) => {
	const flat = [ { name: block, attributes: { ...attributes } } ];
	const nodes = [ { index: 0, name: block, targets: [ { id: '0:e', slot: SLOT( 'excerpt' ) }, { id: '0:l', slot: SLOT( 'readmore' ) } ] } ];
	const reads = { widths: Object.fromEntries( Object.entries( grow ).map( ( [ w, v ] ) => [ w, { '0:e': { styles: { 'flex-grow': v } }, '0:l': { styles: { 'flex-grow': '0' } } } ] ) ) };
	const row = ( property, part, extra = {} ) => ( { node: 'n0', block, slot: SLOT( part ), property, value: '1', reason: 'no-setting', ...extra } );
	const out = { writes: [], answered: [], notes: [], unmapped: [ row( 'flex-grow', 'excerpt' ), row( 'flex-basis', 'excerpt' ), row( 'flex-grow', 'title' ), row( 'flex-grow', 'excerpt', { state: 'hover' } ) ] };
	footPins( { nodes, flat, refOf: () => 'n0', reads, out } );
	return { saved: flat[ 0 ].attributes.readMorePin, left: out.unmapped.length, answered: out.answered.length, writes: out.writes.length };
};
const all = ( v ) => ( { 375: v, 768: v, 1440: v } );

test( 'MUST FAIL: the excerpt the draft grows writes the pinned link, and answers that box\'s growth rows only', () => {
	assert.deepEqual( run( all( '1' ) ), { saved: { desktop: 'pinned' }, left: 2, answered: 2, writes: 1 } );
} );

test( 'a tier where the draft stops growing the excerpt takes the link back into the text', () => {
	assert.deepEqual( run( { 375: '0', 768: '0', 1440: '1' } ).saved, { desktop: 'pinned', tablet: 'inline' } );
	assert.deepEqual( run( { 375: '1', 768: '1', 1440: '0' } ).saved, { desktop: 'inline', tablet: 'pinned' } );
} );

test( 'an excerpt that does not grow, a saved choice, a list and a block with no such switch stay as they are', () => {
	for ( const got of [ run( all( '0' ) ), run( all( '1' ), { attributes: { layout: 'list' } } ), run( all( '1' ), { block: 'sgs/card' } ) ] ) {
		assert.deepEqual( got, { saved: undefined, left: 4, answered: 0, writes: 0 } );
	}
	assert.deepEqual( run( all( '1' ), { attributes: { readMorePin: { desktop: 'inline' } } } ).saved, { desktop: 'inline' } );
} );
