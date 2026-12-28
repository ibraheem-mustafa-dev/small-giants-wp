// A part that fills its row is written as its share of it (lib/part-look-modes.mjs, from.width with `in`), never the px it happens to have
// at the widths read; a part drawn narrower than its share keeps its px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const box = ( x, y, w ) => ( { box: { x, y, w, h: 400 }, styles: {} } );
const row = ( x, w, styles = { 'border-left-width': '1px', 'border-right-width': '1px' } ) => [ { box: { x, y: 0, w, h: 900 }, styles } ];
const run = ( cell, pair ) => evaluateModes( {
	block: 'sgs/account',
	rules: [ { setting: 'authPairCellMaxWidth', from: { width: { part: 'cell', in: 'pair' } }, whenFound: 'cell' } ],
	rows: [ { attr_name: 'authPairCellMaxWidth', attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1 } ],
	reads: { cell, pair },
} ).writes.find( ( w ) => 'authPairCellMaxWidth' === w.attr )?.value;

test( 'MUST FAIL: two panels beside each other are half the row less the gap, one panel the whole row', () => {
	const value = run(
		{ 1440: [ box( 223, 0, 496.5 ), box( 720.5, 0, 496.5 ) ], 768: [ box( 53, 0, 662 ), box( 53, 500, 662 ) ], 375: [ box( 21, 0, 333 ), box( 21, 500, 333 ) ] },
		{ 1440: row( 222, 996 ), 768: row( 52, 664 ), 375: row( 20, 335 ) }
	);
	assert.deepEqual( value, { desktop: 'calc((100% - 1px) / 2)', tablet: '100%' } );
} );

test( 'a panel narrower than its share keeps the px the draft draws', () => {
	const value = run( { 1440: [ box( 100, 0, 400 ) ], 768: [ box( 100, 0, 400 ) ], 375: [ box( 0, 0, 373 ) ] }, { 1440: row( 0, 900 ), 768: row( 0, 700 ), 375: row( -1, 375 ) } );
	assert.deepEqual( value, { desktop: '400px', mobile: '100%' } );
} );
