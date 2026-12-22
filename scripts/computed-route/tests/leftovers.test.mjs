// The completeness check of a Fill run (lib/leftovers.mjs, Spec 48 FR-48-122): every leftover is accepted by a ruled entry or it is open.
// Run: node tools/run-tests.mjs tests/leftovers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { accepts, causeOfRow, causeTable, existingFor, leftoversOf, loadAccepted, openLeftovers } from '../lib/leftovers.mjs';
import { loadRules } from '../lib/fill-census.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const rules = loadRules();
const row = ( reason, over = {} ) => ( { block: 'sgs/x', slot: 'box', property: 'color', value: '"#000"', node: 'n', reason, ...over } );
const LOOK = 'part-look x: a look the draft element carries and no setting of its part holds';
const dbOf = () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, css_property TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT)' );
	db.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?, ?)' ).run( 'sgs/x', 'boxColour', 'box', 'color' );
	db.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?, ?)' ).run( 'sgs/x', 'tileSize', 'tile', null );
	db.prepare( 'INSERT INTO setting_placements VALUES (?, ?, ?, ?)' ).run( 'sgs/x', 'tileSize', 'sgs-x__tile', '["font-size"]' );
	return db;
};

test( 'each kind of unmapped row has its cause, and the writer\'s code wins', () => {
	assert.equal( causeOfRow( row( LOOK ), rules ), 'not-offered-to-the-css-writer' );
	assert.equal( causeOfRow( row( LOOK, { code: 'setting-left-empty: a, b' } ), rules ), 'setting-left-empty' );
	assert.equal( causeOfRow( row( 'part-look x: a locator, no draft element (2 settings)' ), rules ), 'part-not-found-in-draft' );
	assert.equal( causeOfRow( row( 'part-look x: no locator for the part, so the draft was not read for it (2 settings)' ), rules ), 'no-locator' );
	assert.equal( causeOfRow( row( 'default-state: sgs/x changes color on hover by itself' ), rules ), 'block-default-state' );
	assert.equal( causeOfRow( row( 'something no rule has heard of' ), rules ), 'resolver: unclassified' );
} );

test( 'an existing setting is found on the part, else elsewhere on the block, else none', () => {
	const db = dbOf();
	assert.deepEqual( existingFor( db, 'sgs/x', 'box', 'color' ), { level: 'part', settings: [ 'boxColour' ] } );
	assert.deepEqual( existingFor( db, 'sgs/x', 'box', 'font-size' ), { level: 'block', settings: [ 'tileSize' ] } );
	assert.deepEqual( existingFor( db, 'sgs/x', 'box', 'margin' ), { level: 'none', settings: [] } );
} );

test( 'MUST FAIL: unmapped rows, unread settings and unread states are all leftovers', () => {
	const report = { unmapped: [ row( LOOK, { code: 'setting-left-empty: boxColour' } ) ], unread: [ { kind: 'element', block: 'sgs/x', slot: 'tile', node: 'n', settings: [ 'tileSize' ], reason: 'no finder' } ] };
	const all = leftoversOf( { report, states: { desktop: null, mobile: null, tablet: null, empty: null }, db: dbOf() } );
	assert.deepEqual( all.map( ( l ) => [ l.cause, l.existing ] ), [ [ 'setting-left-empty', 'part' ], [ 'setting-element-not-read', 'part' ], [ 'state-not-read', 'none' ] ] );
	assert.deepEqual( all[ 0 ].settings, [ 'boxColour' ] );
	assert.equal( all[ 2 ].value, 'empty' );
	assert.equal( openLeftovers( all, [] ).length, 3 );
	assert.equal( causeTable( [ { name: 'a/b', leftovers: all } ] ).length, 3 );
} );

test( 'a rule accepts only what every key of its match equals; a trailing star matches any ending', () => {
	const l = { cause: 'state-not-read', block: '', property: '(state)', value: 'empty', settings: [ 'sgsHideOnMobile' ] };
	assert.ok( accepts( { match: { cause: 'state-not-read' } }, l ) );
	assert.ok( accepts( { match: { cause: 'state-not-read', setting: 'sgsHideOn*' } }, l ) );
	assert.ok( ! accepts( { match: { cause: 'state-not-read', value: 'full' } }, l ) );
} );

test( 'MUST FAIL: a rule with no reason or no ruling is refused', () => {
	const file = path.join( fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) ), 'a.json' );
	for ( const bad of [ { match: { cause: 'x' }, reason: 'r' }, { match: { cause: 'x' }, ruling: 'r' }, { match: {}, reason: 'r', ruling: 'r' } ] ) {
		fs.writeFileSync( file, JSON.stringify( { accepted: [ bad ] } ) );
		assert.throws( () => loadAccepted( file ), /names match.cause, a reason and a ruling/ );
	}
} );

// The list only shrinks: a new rule needs a ruling, and this ceiling raised in the commit that gives it.
test( 'the accepted list holds no more rules than its ceiling', () => {
	assert.ok( loadAccepted().length <= 4 );
} );

test( 'MUST FAIL: the command exits 1 on an open leftover and 0 on a run with none', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) );
	const check = ( report ) => {
		fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( { client: 'c', surface: 's', ...report } ) );
		return spawnSync( process.execPath, [ path.join( ROUTE, 'tools', 'leftovers.mjs' ), dir, '--check' ], { encoding: 'utf8' } );
	};
	const open = check( { unmapped: [ row( 'something open', { block: 'sgs/heading' } ) ] } );
	assert.equal( open.status, 1 );
	assert.match( open.stdout, /resolver: unclassified: sgs\/heading box color/ );
	assert.equal( check( { unmapped: [] } ).status, 0 );
} );

test( 'MUST FAIL: a site run records a failed `complete` stage while a Fill leaves something over, and a clean one when it does not', async () => {
	const { completeStage } = await import( '../site-run.mjs' );
	const stage = ( report ) => {
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) );
		report && fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( report ) );
		const notes = [];
		completeStage( { key: 'k', out: dir, states: null, note: ( ...a ) => notes.push( a ), db: () => null } );
		return { dir, notes };
	};
	const open = stage( { unmapped: [ row( 'something open' ) ] } );
	assert.deepEqual( open.notes.map( ( n ) => [ n[ 0 ], n[ 1 ], n[ 2 ] ] ), [ [ 'k', 'complete', false ] ] );
	assert.match( open.notes[ 0 ][ 4 ], /1 leftover\(s\).*sgs\/x box color/ );
	assert.equal( JSON.parse( fs.readFileSync( path.join( open.dir, 'leftovers.json' ), 'utf8' ) ).length, 1 );
	assert.equal( stage( { unmapped: [] } ).notes[ 0 ][ 2 ], true );
	assert.deepEqual( stage( null ).notes, [] );
} );

test( 'MUST FAIL: a display row the node\'s own layout setting draws is settled, and no other row is', async () => {
	const { layoutHeld } = await import( '../lib/fill-report.mjs' );
	const flat = [ { attributes: { layout: 'grid' } }, { attributes: {} } ];
	const of = ( node, property, value, state = null ) => ( { node, block: 'sgs/x', slot: '', property, value, state, reason: 'no-setting' } );
	const rows = [ of( 'a', 'display', 'grid' ), of( 'b', 'display', 'grid' ), of( 'a', 'display', 'flex' ), of( 'a', 'color', 'grid' ), of( 'a', 'display', 'grid', 'hover' ) ];
	const r = layoutHeld( rows, { nodes: [ { index: 0 }, { index: 1 } ], flat, refOf: ( n ) => ( n === flat[ 0 ] ? 'a' : 'b' ), widths: [ 1440 ] } );
	assert.equal( r.answered.length, 1 );
	assert.deepEqual( r.unmapped, rows.slice( 1 ) );
} );
