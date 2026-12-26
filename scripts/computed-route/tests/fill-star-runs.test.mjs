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

test( 'MUST FAIL: the size comes from the width of the typed stars, not of a box as wide as its line', () => {
	const wide = { key: 'Root/2#0', parentKey: 'Root/1#0', words: '★★★★★', template: 'Root', tpl: 2, box: { 1440: { w: 348.3, textW: 77 }, 768: { w: 348.3, textW: 77 }, 375: { w: 236.4, textW: 77 } } };
	const { attributes } = run( BOTH, { tpl: 'Root/1#0' }, { elements: [ INVENTORY.elements[ 0 ], wide ] } );
	assert.deepEqual( attributes.aggregateStarSize, { desktop: '13.8px' } );
} );

test( 'MUST FAIL: a setting that holds one number takes the desktop size, decimals kept', () => {
	const { attributes, out } = run( { ratingSize: { type: 'number' } } );
	assert.equal( attributes.ratingSize, 16.8 );
	assert.equal( out.writes.length, 1 );
} );

test( 'MUST FAIL: a star row named otherwise gives its gap, found as the parent of the single stars', () => {
	const cal = { elements: { '.a__rating': { 1440: { 'column-gap': '2px' } }, '.a__rating > .a__star:nth-of-type(1)': { 1440: { 'column-gap': 'normal' } } } };
	const flat = [ { attributes: {} } ];
	const inventory = { elements: [ INVENTORY.elements[ 0 ], el( 'Root/2#0', 'Root/1#0', '★★★★★', 77, 2 ) ] };
	starRunWrites( { nodes: [ { index: 0, name: 'sgs/any', node: { draftRef: { tpl: 'Root/1#0' } } } ], flat, refOf: () => 'r', inventory, schemaOf: () => ( { ratingSize: { type: 'number' } } ), calFor: () => cal } );
	assert.equal( flat[ 0 ].attributes.ratingSize, 13.8 );
} );
