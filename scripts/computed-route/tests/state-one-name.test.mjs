// A state has one name across the framework's sources: block_attributes files a ticked look under `current`, a setting record under the
// pseudo-class its rule waits on (`checked`), and the `states` table joins them (lib/db.mjs::sameState). A part whose every setting is
// filed under one state stands for it, so asking for the part at rest finds those settings (lib/db.mjs::partCandidates). Real framework DB.
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from '../lib/resolve.mjs';
import { candidates, openDb, partCandidates, sameState } from '../lib/db.mjs';

const db = openDb();
const names = ( rows ) => rows.map( ( r ) => r.attr_name );

test( 'MUST FAIL: the record\'s `checked` and the database\'s `current` are one state; rest and other states stay apart', () => {
	assert.ok( sameState( db, 'checked', 'current' ) );
	assert.ok( sameState( db, 'focus-visible', 'focus' ) );
	assert.ok( sameState( db, null, undefined ) );
	assert.ok( ! sameState( db, 'checked', null ) );
	assert.ok( ! sameState( db, 'checked', 'hover' ) );
	assert.ok( ! sameState( db, 'active', 'current' ), 'a press is no current item' );
	assert.ok( ! sameState( db, '.is-large', '.is-lit' ) );
} );

test( 'MUST FAIL: a part that stands for a state answers for its settings at rest; a part with resting settings answers with those', () => {
	assert.deepEqual( names( partCandidates( db, 'sgs/form-field-tiles', 'background-color', 'tile-selected' ) ), [ 'tileSelectedBackgroundColour' ] );
	assert.deepEqual( names( partCandidates( db, 'sgs/form-field-tiles', 'background-color', 'tile-selected', 'hover' ) ), [], 'another state is not answered' );
	// A menu row holds both: only its resting colour answers at rest.
	const row = candidates( db, 'sgs/nav-bar-menu', 'color', 'current' )[ 0 ];
	assert.ok( row, 'the menu holds a current colour' );
	assert.ok( ! names( partCandidates( db, 'sgs/nav-bar-menu', 'color', row.css_element ) ).includes( row.attr_name ) );
} );

test( 'MUST FAIL: a setting the record places in the ticked state is no candidate at rest, and answers for that state under either name', () => {
	const slot = '.sgs-form-tile__check';
	const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
	const ask = ( placed, extra = {} ) => resolve( { block: 'sgs/form-field-tiles', slot, prop: 'color', perWidth: at( 'rgb(0, 0, 0)' ), siblings: {}, ...extra }, { db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calibration: { settings: { tileCheckColour: { slot, slots: [ slot ], state: placed, forms: [], reachedAt: [ 375, 768, 1440 ], effects: [], tiers: [ [] ], property: 'color' } } } } ).gap ?? null;
	assert.notEqual( ask( null ), 'no-setting' );
	assert.equal( ask( 'checked' ), 'no-setting' );
	assert.notEqual( ask( 'checked', { paintState: 'current' } ), 'no-setting' );
} );
