// A colour one copy of a repeated part shows, settled "equal" against the block's default, while another copy wrote the setting
// every copy shares with another value, is a conflict row, not an equal one (lib/fill-equal-copies.mjs). The resolver is stood in so
// the test needs no reseed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { equalCopyConflicts } from '../lib/fill-equal-copies.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const SLOT = ( k ) => `.m__item:nth-of-type(${ k }) > .m__badge`;
const world = ( { tone = false } = {} ) => {
	const node = { name: 'sgs/menu', attributes: { chipColour: 'yellow', ...( tone ? { chipColourA: 'pink' } : {} ) } };
	const rec = { index: 0, name: 'sgs/menu', targets: [ { id: 't2', slot: SLOT( 2 ) }, { id: 't4', slot: SLOT( 4 ) } ] };
	recordOwner( { flat: [ node ] }, rec, rec.targets[ 1 ], 'background-color', 'chipColour', true );
	const own = { styles: { 'background-color': 'rgb(249, 213, 211)', 'font-size': '14px' } };
	const reads = { widths: { 375: { t2: own, t4: own }, 1440: { t2: own, t4: own } } };
	const row = { node: 'n0', slot: SLOT( 2 ), property: 'background-color', value: 'rgb(249, 213, 211)', widths: [ 375, 1440 ], reason: 'equal', baseline: 'calibrated-default' };
	const resolver = () => ( { writes: [ { attr: 'chipColour', value: 'pink' } ] } );
	return { settled: [ row ], nodes: [ rec ], flat: [ node ], refOf: () => 'n0', reads, db: null, calFor: () => ( {} ), resolver, rule: { block: 'sgs/menu', tones: { a: { background: 'chipColourA' } } } };
};

test( 'MUST FAIL: a copy settled equal to the default while another copy wrote the shared setting with another colour is a conflict', () => {
	const w = world();
	const r = equalCopyConflicts( w );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /^conflict: chipColour \(one setting, two elements\)/ );
	assert.deepEqual( r.dropped, w.settled );
} );

test( 'a copy the block\'s tone setting holds is no conflict', () => {
	assert.deepEqual( equalCopyConflicts( world( { tone: true } ) ).unmapped, [] );
} );

test( 'negative control: a row settled against anything but the calibrated default, a non-colour row, and a copy whose answer is the written value are no conflict', () => {
	const w = world();
	assert.deepEqual( equalCopyConflicts( { ...w, settled: [ { ...w.settled[ 0 ], baseline: 'parent' } ] } ).unmapped, [] );
	assert.deepEqual( equalCopyConflicts( { ...w, settled: [ { ...w.settled[ 0 ], property: 'font-size' } ] } ).unmapped, [] );
	assert.deepEqual( equalCopyConflicts( { ...w, resolver: () => ( { writes: [ { attr: 'chipColour', value: 'yellow' } ] } ) } ).unmapped, [] );
	assert.deepEqual( equalCopyConflicts( { ...w, settled: [ { ...w.settled[ 0 ], slot: SLOT( 4 ) } ], resolver: () => ( { writes: [ { attr: 'chipColour', value: 'pink' } ] } ) } ).unmapped, [], 'the copy that wrote the setting is its owner' );
} );
