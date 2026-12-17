// A setting the seeder keys `input:<name>` paints nothing (lib/db.mjs::paintsCss, NO_PAINT_SQL). The Fill and calibration code that asks
// "does this setting paint" must take it for what it is: a mode, a switch or a content setting, never a painted look. Each case plants an
// `input:` row beside a plain row and a painted row in an in-memory database that ATTACHes the framework database read-only (the pattern
// of tests/skeleton-input-key-queries.test.mjs), and asks the function that held its own copy of the test:
// lib/fill-content-selector.mjs::contentSelectors, lib/calibrate-content.mjs (STRUCTURE_WHERE, isStructureRow), lib/capabilities.mjs::settingKind,
// lib/fill-fixture.mjs (fixturePreconditions, through gatedBy) and lib/fill-list-content.mjs::listTarget.
// Tests marked MUST FAIL fail with the old `css_property IS NULL` / `css_property` truthiness tests. Mutation list: tests/input-key-fill-queries.mutations.json.
// Run: node tools/run-tests.mjs tests/input-key-fill-queries.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { frameworkDbPath } from '../lib/framework-db.mjs';
import { contentSelectors } from '../lib/fill-content-selector.mjs';
import { STRUCTURE_WHERE, isStructureRow } from '../lib/calibrate-content.mjs';
import { settingKind } from '../lib/capabilities.mjs';
import { fixturePreconditions } from '../lib/fill-fixture.mjs';
import { listTarget } from '../lib/fill-list-content.mjs';

const ROW = ( block, attr, type, role, css, enumValues = null ) => ( { block, attr, type, role, css, enumValues } );
const MODE = '["a","b"]';
const PLANTED = [
	ROW( 'x/sel', 'modeSel', 'string', 'select-from-enum', 'input:mode', MODE ),
	ROW( 'x/sel', 'plainSel', 'string', 'select-from-enum', null, MODE ),
	ROW( 'x/sel', 'paintedSel', 'string', 'select-from-enum', 'color', MODE ),
	ROW( 'x/gate', 'showBadge', 'boolean', 'toggle', 'input:show' ),
	ROW( 'x/gate', 'badgeColour', 'string', 'colour', 'color' ),
	ROW( 'x/gate', 'showIcon', 'boolean', 'toggle', 'input:show' ),
	ROW( 'x/gate', 'iconMode', 'string', 'layout', 'input:mode', MODE ),
	ROW( 'x/gate', 'layoutMode', 'string', 'layout', 'input:mode', MODE ),
	ROW( 'x/lst', 'items', 'array', 'content', 'input:items' ),
	ROW( 'x/lstp', 'items', 'array', 'content', 'left,right' ),
];

function world() {
	const mem = new DatabaseSync( ':memory:' );
	mem.exec( `ATTACH DATABASE 'file:${ frameworkDbPath().replace( /\\/g, '/' ) }?mode=ro' AS real` );
	mem.exec( 'CREATE TABLE block_attributes AS SELECT * FROM real.block_attributes WHERE 0' );
	mem.exec( 'CREATE TABLE block_composition AS SELECT * FROM real.block_composition WHERE 0' );
	const add = mem.prepare( "INSERT INTO block_attributes ( block_slug, attr_name, attr_type, role, css_property, enum_values, source ) VALUES ( ?, ?, ?, ?, ?, ?, 'sgs' )" );
	PLANTED.forEach( ( r ) => add.run( r.block, r.attr, r.type, r.role, r.css, r.enumValues ) );
	return mem;
}
const mem = world();

test( 'MUST FAIL: a content selector keyed input: is a content selector, one that paints is not', () => {
	const presence = { 'modeSel=a': { hides: [ 'x' ] }, 'modeSel=b': {}, 'plainSel=a': { hides: [ 'y' ] }, 'plainSel=b': {}, 'paintedSel=a': {}, 'paintedSel=b': {} };
	const got = contentSelectors( { db: mem, block: 'x/sel', attributes: { modeSel: 'b', plainSel: 'a', paintedSel: 'b' }, calibration: { presence } } );
	assert.deepEqual( got, { modeSel: 'b', plainSel: 'a' } );
} );

test( 'MUST FAIL: a structure choice keyed input: is drawn from the database, and read as a structure choice; one that paints is neither', () => {
	const names = mem.prepare( `SELECT attr_name FROM block_attributes WHERE block_slug = ? AND ${ STRUCTURE_WHERE } ORDER BY attr_name` ).all( 'x/sel' ).map( ( r ) => r.attr_name );
	assert.deepEqual( names, [ 'modeSel', 'plainSel' ] );
	const row = ( css ) => ( { attr_name: 'm', attr_type: 'string', role: 'layout', enum_values: MODE, css_property: css } );
	assert.equal( isStructureRow( row( 'input:mode' ) ), true );
	assert.equal( isStructureRow( row( null ) ), true );
	assert.equal( isStructureRow( row( 'color' ) ), false, 'negative control: a setting that paints is no structure choice' );
} );

test( 'MUST FAIL: a mode keyed input: is a mode, not a styling setting', () => {
	assert.equal( settingKind( { attr_name: 'm', css_property: 'input:mode', enum_values: MODE, attr_type: 'string' } ), 'mode' );
	assert.equal( settingKind( { attr_name: 'c', css_property: 'input:count', enum_values: null, attr_type: 'number' } ), 'number' );
	assert.equal( settingKind( { attr_name: 'p', css_property: 'color', enum_values: null, attr_type: 'string' } ), 'styling', 'negative control' );
} );

test( 'MUST FAIL: a fixture precondition is a setting that paints, or a switch gating one; a mode or switch keyed input: styles nothing', () => {
	const schema = { showBadge: { type: 'boolean', default: false }, badgeColour: { type: 'string' }, showIcon: { type: 'boolean', default: false }, iconMode: { type: 'string', default: 'a' }, layoutMode: { type: 'string', default: 'a' } };
	const fixtures = { 'x/gate': { attributes: { showBadge: true, badgeColour: 'red', showIcon: true, iconMode: 'b', layoutMode: 'b' } } };
	const got = fixturePreconditions( 'x/gate', fixtures, schema, mem );
	assert.deepEqual( Object.keys( got ).sort(), [ 'badgeColour', 'showBadge' ], 'showBadge gates the painted badgeColour; the input: modes, and the switch whose only partner is one, style nothing' );
} );

test( 'MUST FAIL: the list pass takes a content array keyed input: as the block\'s list, and one that paints only when its items are words', () => {
	assert.equal( listTarget( mem, 'x/lst', () => ( {} ) )?.attr, 'items' );
	assert.equal( listTarget( mem, 'x/lstp', () => ( {} ) ), null, 'negative control: an array read as a style is no list' );
	const words = () => ( { items: { items: { properties: { label: { type: 'string', role: 'text-content' } } } } } );
	assert.equal( listTarget( mem, 'x/lstp', words )?.attr, 'items', 'a painted array whose items are words is still the list' );
} );
