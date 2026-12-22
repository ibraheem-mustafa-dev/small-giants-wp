// One painted edge, one writer (lib/line-writers.mjs): a node that saves both its Separators line and an item border on the same
// edge paints every line twice. The framework DB rows are stood in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doubleLines, secondWriter, treeDoubleLines } from '../lib/line-writers.mjs';
import { leftoversOf } from '../lib/leftovers.mjs';

const db = {
	prepare: ( sql ) => ( /block_supports/.test( sql )
		? { get: ( b ) => ( 'sgs/list' === b ? { support_value: JSON.stringify( { separators: { separators: { axes: [ 'row' ] } } } ) } : undefined ) }
		: { all: () => [ { attr_name: 'itemBorderWidth', css_element: 'item' }, { attr_name: 'borderWidth', css_element: 'wrapper' } ], get: () => undefined } ),
};
const LINES = { row: { style: 'solid', width: { desktop: '1px' }, colour: '#000' } };
const BOTTOM = { tablet: { top: '0px', right: '0px', left: '0px', bottom: '1px' } };
const found = ( attributes ) => doubleLines( { db, block: 'sgs/list', attributes } );

test( 'MUST FAIL: separators and an item border on the same edge are two writers', () => {
	assert.deepEqual( found( { separators: LINES, itemBorderWidth: BOTTOM } ), [ { separators: 'separators', border: 'itemBorderWidth', sides: [ 'bottom' ] } ] );
	const tree = [ { name: 'sgs/box', innerBlocks: [ { name: 'sgs/list', attributes: { separators: LINES, itemBorderWidth: BOTTOM } } ] } ];
	assert.equal( treeDoubleLines( { db, tree } ).length, 1 );
	const left = leftoversOf( { report: {}, db, tree } );
	assert.equal( left[ 0 ].cause, 'two-line-writers' );
} );

test( 'one writer passes: a border on the other sides, on the block itself, or of no width', () => {
	assert.deepEqual( found( { separators: LINES, itemBorderWidth: { desktop: { left: '2px', bottom: '0px' } } } ), [] );
	assert.deepEqual( found( { separators: LINES, borderWidth: BOTTOM } ), [] );
	assert.deepEqual( found( { itemBorderWidth: BOTTOM } ), [] );
	assert.deepEqual( found( { separators: { row: { style: 'solid' } }, itemBorderWidth: BOTTOM } ), [] );
} );

test( 'MUST FAIL: a write that adds the second writer is refused; one that leaves the edges as they were is not', () => {
	assert.match( secondWriter( { db, block: 'sgs/list', attributes: { itemBorderWidth: BOTTOM }, writes: [ { attr: 'separators', value: LINES } ] } ), /one painted edge/ );
	assert.equal( secondWriter( { db, block: 'sgs/list', attributes: { itemBorderWidth: BOTTOM }, writes: [ { attr: 'itemBorderWidth', unset: true, value: BOTTOM }, { attr: 'separators', value: LINES } ] } ), null );
	assert.equal( secondWriter( { db, block: 'sgs/list', attributes: { separators: LINES, itemBorderWidth: BOTTOM }, writes: [ { attr: 'gap', value: {} } ] } ), null );
} );
