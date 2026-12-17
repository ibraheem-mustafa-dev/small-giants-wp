// A setting the seeder keys `input:<name>` paints nothing (lib/db.mjs::paintsCss, NO_PAINT_SQL, PAINT_SQL). The queries that ask the database
// for the settings that paint a CSS property, or for the modes that paint none, must take it for what it is: lib/db.mjs::attrsFor,
// ::controlsOf and ::enumSettings, lib/setting-record-host.mjs::hostRecord, and the gates' DB read (lib/gate-chain.mjs::g3Db: the property
// vocabulary and the routed/unrouted split). Each case plants an `input:` row beside a painted row and a NULL row in an in-memory database that
// ATTACHes the framework database read-only (the pattern of tests/input-key-fill-queries.test.mjs).
// Tests marked MUST FAIL fail with the old `css_property IS NOT NULL` / `IS NULL` tests. Mutation list: tests/db-input-key-queries.mutations.json.
// Run: node tools/run-tests.mjs tests/db-input-key-queries.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { frameworkDbPath } from '../lib/framework-db.mjs';
import { attrsFor, controlsOf, enumSettings } from '../lib/db.mjs';
import { hostRecord } from '../lib/setting-record-host.mjs';
import { g3Db } from '../lib/gate-chain.mjs';

const MODE = '["a","b"]';
const ROW = ( block, attr, css, extra = {} ) => ( { block, attr, css, enumValues: MODE, control: 'SelectControl', source: 'sgs', element: null, role: 'spacing-token', ...extra } );
const PLANTED = [
	ROW( 'x/blk', 'paintedSel', 'color' ),
	ROW( 'x/blk', 'modeSel', 'input:mode' ),
	ROW( 'x/blk', 'plainSel', null ),
	ROW( 'woocommerce/hosted', 'sgsPaints', 'height,width', { source: 'sgs-ext', element: '' } ),
	ROW( 'woocommerce/hosted', 'sgsMode', 'input:look', { source: 'sgs-ext', element: '' } ),
	ROW( 'x/gate', 'showShadow', 'input:show-shadow', { enumValues: null, control: null, role: 'spacing-token' } ),
	ROW( 'x/gate', 'boxShadowLook', null, { enumValues: null, control: null, role: 'spacing-token' } ),
];

function world() {
	const mem = new DatabaseSync( ':memory:' );
	mem.exec( `ATTACH DATABASE 'file:${ frameworkDbPath().replace( /\\/g, '/' ) }?mode=ro' AS real` );
	mem.exec( 'CREATE TABLE block_attributes AS SELECT * FROM real.block_attributes WHERE 0' );
	mem.exec( 'CREATE TABLE roles AS SELECT * FROM real.roles' );
	const add = mem.prepare( 'INSERT INTO block_attributes ( block_slug, attr_name, attr_type, role, css_property, css_element, enum_values, inspector_control_type, source ) VALUES ( ?, ?, \'string\', ?, ?, ?, ?, ?, ? )' );
	PLANTED.forEach( ( r ) => add.run( r.block, r.attr, r.role, r.css, r.element, r.enumValues, r.control, r.source ) );
	return mem;
}
const mem = world();

test( 'MUST FAIL: the settings of a block that paint a CSS property leave out one keyed input:', () => {
	assert.deepEqual( attrsFor( mem, 'x/blk' ).map( ( r ) => r.attr_name ), [ 'paintedSel' ] );
} );

test( 'MUST FAIL: a painted setting\'s editor control is read, a mode keyed input: has none read', () => {
	assert.deepEqual( controlsOf( mem, 'x/blk' ), { paintedSel: 'SelectControl' } );
} );

test( 'MUST FAIL: a block\'s enum modes are the ones with no CSS property of their own: the NULL row and the input: row, never the painted one', () => {
	assert.deepEqual( enumSettings( mem, 'x/blk' ).map( ( r ) => r.attr_name ).sort(), [ 'modeSel', 'plainSel' ] );
} );

test( 'MUST FAIL: a host block\'s derived record holds the settings that paint, not a mode keyed input: as a property of its own', () => {
	const rec = hostRecord( mem, 'woocommerce/hosted' );
	assert.deepEqual( Object.keys( rec.settings ), [ 'sgsPaints' ] );
} );

test( 'MUST FAIL: the gates\' DB read takes a mode keyed input: for neither a routed setting nor an unrouted one, and a NULL row that fits by name is still unrouted', () => {
	const mode = g3Db( { db: mem, block: 'x/gate', ancestors: [], property: 'box-shadow', state: null } );
	assert.equal( mode.pass, false );
	assert.equal( mode.class, 'I-unrouted' );
	assert.match( mode.evidence.line, /boxShadowLook/, 'the NULL row that fits by name is the one named' );
	assert.doesNotMatch( mode.evidence.line, /showShadow/, 'the input: row is not named' );
	mem.exec( "DELETE FROM block_attributes WHERE attr_name = 'boxShadowLook'" );
	const only = g3Db( { db: mem, block: 'x/gate', ancestors: [], property: 'box-shadow', state: null } );
	assert.equal( only.pass, true, 'with only the input: row left nothing fits' );
	assert.deepEqual( only.settings, [] );
} );
