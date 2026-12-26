// A rating typed as text stars sizes the block's own stars to the same row width (lib/fill-star-runs.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { starRunWrites } from '../lib/fill-star-runs.mjs';

const el = ( key, parentKey, words, w, tpl ) => ( { key, parentKey, words, template: 'Root', tpl, box: { 1440: { w }, 768: { w }, 375: { w: w - 5 } } } );
const INVENTORY = { elements: [
	el( 'Root/1#0', null, '', 900, 1 ),
	el( 'Root/2#0', 'Root/1#0', '★★★★★', 92, 2 ),
	el( 'Root/3#0', 'Root/2#0', '★★★★★', 92, 3 ),
	el( 'Root/4#0', 'Root/1#0', '★★★★★', 71.5, 4 ),
	el( 'Root/4#1', 'Root/1#0', '★★★★★', 71.5, 4 ),
	el( 'Root/9#0', null, '★★★★★', 50, 9 ),
] };
const CAL = { elements: { '.a__review > .a__stars': { 1440: { 'column-gap': '2px' } } } };

const run = ( schema, ref = { tpl: 'Root/1#0' }, inventory = INVENTORY ) => {
	const flat = [ { attributes: {} } ];
	const out = starRunWrites( { nodes: [ { index: 0, name: 'sgs/any', node: { draftRef: ref } } ], flat, refOf: () => 'r', inventory, schemaOf: () => schema, calFor: () => CAL } );
	return { out, attributes: flat[ 0 ].attributes };
};
const BOTH = { starSize: { type: 'object' }, aggregateStarSize: { type: 'object' } };

test( 'a repeated run sizes the card stars and a lone run the header stars, as wide as the draft draws them', () => {
	const { attributes } = run( BOTH );
	assert.deepEqual( attributes.starSize, { desktop: '12.7px', mobile: '11.7px' } );
	assert.deepEqual( attributes.aggregateStarSize, { desktop: '16.8px', mobile: '15.8px' } );
} );

test( 'a block with no star size, a draft with no typed stars and a node with no draft element write nothing', () => {
	assert.equal( run( { label: { type: 'string' } } ).out.writes.length, 0 );
	assert.equal( run( BOTH, { tpl: 'Root/1#0' }, { elements: [ el( 'Root/1#0', null, 'Five stars', 90, 1 ) ] } ).out.writes.length, 0 );
	assert.equal( run( BOTH, null ).out.writes.length, 0 );
} );
