// Which setting of a block may hold a look of one of its parts (lib/apply-space.mjs::settingFor).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { settingFor } from '../lib/apply-space.mjs';

const ROW = { part: '.sgs-demo__row', prop: 'color', value: 'rgb(1, 2, 3)', block: 'sgs/demo' };
const db = ( placements ) => {
	const it = new DatabaseSync( ':memory:' );
	it.exec( 'CREATE TABLE setting_placements ( block_slug, setting, part, props, state, unproved ); CREATE TABLE block_attributes ( block_slug, attr_name, attr_type )' );
	for ( const [ setting, unproved ] of placements ) {
		it.prepare( 'INSERT INTO setting_placements VALUES ( ?, ?, ?, ?, ?, ? )' ).run( ROW.block, setting, ROW.part, '["color"]', '', unproved );
		it.prepare( 'INSERT INTO block_attributes VALUES ( ?, ?, ? )' ).run( ROW.block, setting, 'string' );
	}
	return it;
};

test( 'MUST FAIL: a setting that paints the part only while it carries a mark the page does not show is not taken for an ordinary part', () => {
	assert.equal( settingFor( { ...ROW, db: db( [ [ 'markedColour', 'rule-needs-absent-markup' ] ] ) } ), null );
} );

test( 'the setting that paints the part as it stands is taken, whatever is listed before it', () => {
	assert.deepEqual( settingFor( { ...ROW, db: db( [ [ 'markedColour', 'rule-needs-absent-markup' ], [ 'rowColour', null ] ] ) } ), { attr: 'rowColour', value: ROW.value } );
} );
