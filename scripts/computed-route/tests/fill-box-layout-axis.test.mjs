// A layout that keeps one axis of a part at 0 leaves a box setting the other axis (lib/block-sheet.mjs::paintedAxis): the brand
// strip's row layout spends tilePadding on the tile's sides alone, so a draft link padded at the sides only is that one length.
// Real framework DB and block stylesheet, calibration shaped as the records are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { paintedAxis } from '../lib/block-sheet.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const SLOT = '.sgs-brand-strip__track > .sgs-brand-strip__set > .sgs-brand-strip__item:nth-of-type(1)';
const calibration = { settings: { tilePadding: { slot: SLOT, slots: [ SLOT ], property: 'padding', state: null, forms: [], reachedAt: [ 375, 768, 1440 ] } } };
const widths = ( v ) => ( { 375: v, 768: v, 1440: v } );
const ask = ( prop, sides, current ) => {
	const [ top, right, bottom, left ] = sides;
	const siblings = { 'padding-top': widths( top ), 'padding-right': widths( right ), 'padding-bottom': widths( bottom ), 'padding-left': widths( left ) };
	return resolve( { block: 'sgs/brand-strip', slot: SLOT, prop, perWidth: siblings[ prop ], siblings, current }, { db, snapshot, calibration, log: [] } );
};

test( 'MUST FAIL: in the row layout a tile padded at its sides only is written to tilePadding', () => {
	for ( const prop of [ 'padding-left', 'padding-right' ] ) {
		const r = ask( prop, [ '0px', '26px', '0px', '26px' ], { logoLayout: 'row' } );
		assert.equal( r.gap, undefined, r.detail );
		assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'tilePadding' ] );
		assert.match( JSON.stringify( r.writes[ 0 ].value ), /26px/ );
	}
} );

test( 'the tile layout pads all four sides, so unequal sides stay a gap', () => {
	assert.equal( ask( 'padding-left', [ '0px', '26px', '0px', '26px' ], { logoLayout: 'tiles' } ).gap, 'shape' );
} );

test( 'a row whose draft pads the held sides, or whose two painted sides differ, stays a gap', () => {
	assert.equal( ask( 'padding-left', [ '4px', '26px', '4px', '26px' ], { logoLayout: 'row' } ).gap, 'shape' );
	assert.equal( ask( 'padding-left', [ '0px', '26px', '0px', '10px' ], { logoLayout: 'row' } ).gap, 'shape' );
} );

test( 'the axis is the one the layout rule spends the setting on, either way round', () => {
	const rules = [ { selectors: [ '.sgs-x--flow-stack .sgs-x__row' ], body: 'padding-inline: 0; padding-block: var(--sgs-row-gap-size, 0px);' } ];
	const at = ( attributes ) => paintedAxis( { block: 'sgs/x', part: '.sgs-x__row', property: 'padding', attr: 'gapSize', attributes, rules } );
	assert.deepEqual( at( { listFlow: 'stack' } ).sides, [ 'padding-top', 'padding-bottom' ] );
	assert.equal( at( { listFlow: 'wrap' } ), null );
} );
