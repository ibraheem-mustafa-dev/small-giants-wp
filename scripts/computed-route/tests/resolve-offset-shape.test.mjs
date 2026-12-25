// R195 (writer half): a setting that holds a shift as an `{x,y}` pair of lengths (form-field-tiles' tileSelectedOffset: how far the chosen
// tile moves) is written the pair, never the draft's computed transform string. The browser reports a draft's `translate(2px, 2px)` as
// `matrix(1, 0, 0, 1, 2, 2)`; written whole into the object setting it prints nothing. lib/resolve-declared.mjs::offsetShape reads a
// pure translation (a matrix with unit scale and no skew, or translate()/translate3d()) and gives { x, y } in px; any other transform
// (a scale, a rotation) is a row left for the walker, as is any setting whose description does not name an {x,y} pair.
// Real block schema and framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';
import { offsetShape } from '../lib/resolve-declared.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const OFFSET = { type: 'object', default: {}, description: 'How far the chosen tile moves, as {x,y} lengths that may be negative (-2px up and to the left). Empty = it stays put.' };
const run = ( value ) => resolve( { block: 'sgs/form-field-tiles', slot: '.sgs-form-field-tiles .sgs-form-tile--selected', prop: 'transform', state: 'current', perWidth: { 375: value, 768: value, 1440: value } },
	{ db, snapshot, calibration: { settings: { tileSelectedOffset: { slot: '.sgs-form-field-tiles .sgs-form-tile--selected', property: 'translate', state: 'checked' } } } } );

test( 'MUST FAIL: a pure translation as the browser reports it is the {x,y} pair in px', () => {
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'matrix(1, 0, 0, 1, 2, 2)', def: OFFSET } ), { value: { x: '2px', y: '2px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'matrix(1, 0, 0, 1, -2, -3.5)', def: OFFSET } ), { value: { x: '-2px', y: '-3.5px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'translate(4px, -2px)', def: OFFSET } ), { value: { x: '4px', y: '-2px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'translate(4px)', def: OFFSET } ), { value: { x: '4px', y: '0px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'translateX(4px)', def: OFFSET } ), { value: { x: '4px', y: '0px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'translateY(-3px)', def: OFFSET } ), { value: { x: '0px', y: '-3px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'translate3d(1px, 2px, 0px)', def: OFFSET } ), { value: { x: '1px', y: '2px' } } );
	assert.deepEqual( offsetShape( { prop: 'transform', raw: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)', def: OFFSET } ), { value: { x: '5px', y: '6px' } } );
} );

// The framework DB holds the setting's placement only once /sgs-update has seeded the R195 record row (form-field-tiles.json); until then the
// resolver cannot name the setting from the draft's transform at all, so this proof waits for it.
const SEEDED = !! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = 'sgs/form-field-tiles' AND attr_name = 'tileSelectedOffset' AND css_property IS NOT NULL" ).get();
test( 'MUST FAIL: the setting is written the pair, through the resolver', { skip: SEEDED ? false : 'the framework DB has no placement row for tileSelectedOffset yet (run /sgs-update after the R195 record merge)' }, () => {
	const r = run( 'matrix(1, 0, 0, 1, 2, 2)' );
	assert.deepEqual( r.writes, [ { attr: 'tileSelectedOffset', value: { mobile: { x: '2px', y: '2px' }, tablet: { x: '2px', y: '2px' }, desktop: { x: '2px', y: '2px' } }, merge: 'deep' } ], JSON.stringify( r ) );
	// A chosen tile that also grows is no shift, so the setting that prints `translate` does not hold it.
	assert.equal( run( 'matrix(1.05, 0, 0, 1.05, 2, 2)' ).writes, undefined );
} );

test( 'negative controls: no transform is no shift, a scale or rotation is no offset, and a setting that names no {x,y} pair is left alone', () => {
	assert.equal( offsetShape( { prop: 'transform', raw: 'none', def: OFFSET } )?.value && Object.keys( offsetShape( { prop: 'transform', raw: 'none', def: OFFSET } ).value ).length, 0, 'none is the empty pair: it stays put' );
	for ( const raw of [ 'matrix(1.05, 0, 0, 1.05, 0, 0)', 'matrix(0.7, 0.7, -0.7, 0.7, 2, 2)', 'matrix(1, 0, 0, 1.05, 2, 2)', 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 9, 1)', 'translate3d(1px, 2px, 9px)', 'rotate(3deg)', 'translate(2px, 2px) scale(1.1)', 'translate(10%, 0px)' ] ) {
		assert.match( offsetShape( { prop: 'transform', raw, def: OFFSET } )?.error ?? '', /cannot be held/, raw );
	}
	assert.equal( offsetShape( { prop: 'transform', raw: 'matrix(1, 0, 0, 1, 2, 2)', def: { type: 'object', description: 'A tier object' } } ), null );
	assert.equal( offsetShape( { prop: 'transform', raw: 'matrix(1, 0, 0, 1, 2, 2)', def: { type: 'string', description: 'as {x,y}' } } ), null, 'a string setting takes the string' );
	assert.equal( offsetShape( { prop: 'opacity', raw: '1', def: OFFSET } ), null );
} );
