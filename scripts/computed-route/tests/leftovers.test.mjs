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

test( 'MUST FAIL: a site run records what a Fill leaves over as a count on a `complete` stage that did its work, and none when nothing is left', async () => {
	const { completeStage } = await import( '../site-run.mjs' );
	const stage = async ( report ) => {
		const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) );
		report && fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( report ) );
		const notes = [];
		await completeStage( { key: 'k', out: dir, states: null, note: ( ...a ) => notes.push( a ), db: () => null } );
		return { dir, notes };
	};
	const open = await stage( { unmapped: [ row( 'something open' ) ] } );
	assert.deepEqual( open.notes.map( ( n ) => [ n[ 0 ], n[ 1 ], n[ 2 ], n.at( -1 ).left ] ), [ [ 'k', 'complete', true, 1 ] ] );
	assert.match( open.notes[ 0 ][ 4 ], /1 leftover\(s\).*sgs\/x box color/ );
	assert.equal( JSON.parse( fs.readFileSync( path.join( open.dir, 'leftovers.json' ), 'utf8' ) ).length, 1 );
	assert.equal( ( await stage( { unmapped: [] } ) ).notes[ 0 ].at( -1 ).left, 0 );
	assert.deepEqual( ( await stage( null ) ).notes, [] );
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

test( 'MUST FAIL: a row the built page already paints is dropped; one it paints otherwise, or cannot be read, stays', async () => {
	const { builtReader, draftText, selectorsOf, shows } = await import( '../lib/leftovers-paint.mjs' );
	assert.ok( shows( 'color', '#000000', 'rgb(0, 0, 0)' ) );
	assert.ok( shows( 'padding', '4px 8px', '4px 8px 4px 8px' ) );
	assert.ok( shows( 'line-height', '1.5', '24px', 16 ) );
	assert.ok( shows( 'transition-duration', '0.2s', '0.2s, 0.2s' ) );
	assert.ok( ! shows( 'display', 'grid', 'block' ) );
	assert.ok( shows( 'border-radius', '999px', '50% 50% 50% 50%' ) );
	assert.ok( ! shows( 'border-radius', '8px', '50% 50% 50% 50%' ) );
	assert.equal( draftText( { property: 'gap', value: '{"375":"4px","1440":"8px"}' } ), '8px' );
	assert.equal( draftText( { property: '(part)', value: '"x"' } ), null );
	assert.deepEqual( selectorsOf( { node: 'n', part: 'badge' } ), [], 'a part with no live selector has no element' );
	const reader = await builtReader();
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'paint-' ) );
	const page = 'data:text/html,<style>.a{color:rgb(1,2,3)} .h:hover{color:rgb(9,9,9)}</style><div class="a">x</div><a class="h" href="x">y</a><a class="s" href="x">z</a>';
	const l = ( node, property, value, over = {} ) => ( { node, part: '', property, value, cause: 'resolver: no-setting', ...over } );
	const hover = { cause: 'block-default-state', detail: 'default-state: sgs/x changes color on hover by itself' };
	const open = [ l( 'a', 'color', '"rgb(1, 2, 3)"' ), l( 'a', 'color', '"rgb(4, 4, 4)"' ), l( 'gone', 'color', '"rgb(1, 2, 3)"' ), l( 'h', 'color', 'null', hover ), l( 's', 'color', 'null', hover ) ];
	const left = await reader.check( page, open, dir );
	assert.deepEqual( left.map( ( { seen, ...row } ) => row ), [ open[ 1 ], open[ 2 ], open[ 3 ] ] );
	assert.deepEqual( left.map( ( row ) => !! row.seen ), [ true, false, true ], 'a difference a visitor sees is marked; a row not found on the page is not' );
} );

test( 'MUST FAIL: a run that built its pages reads each; one that did not reads none', async () => {
	const { completeRuns } = await import( '../site-run.mjs' );
	const seen = [];
	const stage = async ( r ) => seen.push( !! r.reader );
	const open = async () => ( {} );
	await completeRuns( { runs: [ { key: 'a' } ], built: true, note: () => {}, open, stage } );
	await completeRuns( { runs: [ { key: 'a' } ], built: false, note: () => {}, open, stage } );
	assert.deepEqual( seen, [ true, false ] );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) );
	fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( { unmapped: [ row( 'something open' ) ] } ) );
	const { completeStage } = await import( '../site-run.mjs' );
	const notes = [];
	await completeStage( { key: 'k', out: dir, states: null, url: 'u', reader: { check: async () => [] }, note: ( ...a ) => notes.push( a ), db: () => null } );
	assert.equal( notes[ 0 ][ 2 ], true );
} );

// A page pool that always has room, and what it handed out.
const roomy = () => {
	const pool = { given: 0, tryPage: async () => {
		pool.given++;
		return () => {};
	}, done: () => {} };
	return pool;
};

test( 'MUST FAIL: a list is judged in parts, each in a browser of its own, and comes back whole and in order', async () => {
	const { builtReader } = await import( '../lib/leftovers-paint.mjs' );
	const seen = { open: 0, most: 0, browsers: 0, pages: [] };
	const launch = async () => {
		const id = seen.browsers++;
		seen.most = Math.max( seen.most, ++seen.open );
		return {
			newPage: async () => ( { goto: async () => {
				seen.pages.push( id );
				// The first part ends last.
				await new Promise( ( done ) => setTimeout( done, 0 === id ? 60 : 20 ) );
				return { ok: () => true };
			} } ),
			close: async () => seen.open--,
		};
	};
	const reader = await builtReader( { load: async () => ( { chromium: { launch } } ), pool: roomy(), rows: 2 } );
	const rows = [ 1, 2, 3, 4, 5 ].map( ( n ) => ( { n, property: 'color', value: 'null' } ) );
	assert.deepEqual( await reader.check( 'u', rows, os.tmpdir() ), rows );
	assert.deepEqual( seen.pages.sort(), [ 0, 1, 2 ], 'three parts, one page in each of three browsers' );
	assert.ok( seen.most > 1, 'the parts are judged side by side' );
	assert.equal( seen.open, 0, 'every browser is closed' );
} );

test( 'MUST FAIL: surfaces are checked side by side on the reader\'s own pool, and the check records the time it took', async () => {
	const { completeRuns, completeStage } = await import( '../site-run.mjs' );
	const pool = roomy();
	let [ now, most ] = [ 0, 0 ];
	const stage = async () => {
		most = Math.max( most, ++now );
		await new Promise( ( done ) => setTimeout( done, 30 ) );
		now--;
	};
	await completeRuns( { runs: [ 'a', 'b', 'c' ].map( ( key ) => ( { key } ) ), built: true, note: () => {}, open: async () => ( { pool } ), stage } );
	assert.ok( most > 1 && pool.given > 0 );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'left-' ) );
	const notes = [];
	const check = async () => {
		await new Promise( ( done ) => setTimeout( done, 40 ) );
		return [];
	};
	await completeStage( { key: 'k', out: dir, states: null, url: 'u', reader: { check }, check: () => [ row( 'open' ) ], note: ( ...a ) => notes.push( a ), db: () => null } );
	assert.ok( notes[ 0 ][ 3 ] >= 30, `the stage took ${ notes[ 0 ][ 3 ] } ms` );
} );

test( 'MUST FAIL: the looks a visitor sees and nothing holds are listed apart from the other leftovers', async () => {
	const { leftoverDetail, unheldLooks } = await import( '../lib/leftovers.mjs' );
	const row = ( over ) => ( { cause: 'resolver: no-setting', block: 'sgs/x', part: 'title', property: 'color', value: '"red"', node: 'n', existing: 'none', settings: [], stage: 'fill', ...over } );
	const open = [ row( { seen: true } ), row( { seen: true, property: 'gap', existing: 'block' } ), row( { seen: true, property: 'width', existing: 'part' } ), row( { property: 'height' } ) ];
	assert.deepEqual( unheldLooks( open ).map( ( l ) => l.property ), [ 'color', 'gap' ], 'seen, and no setting of its part holds it' );
	assert.match( leftoverDetail( open ), /; 2 a visitor sees and nothing holds \(unheld-looks\.json\): sgs\/x title color, sgs\/x title gap$/ );
	assert.doesNotMatch( leftoverDetail( open.slice( 2 ) ), /nothing holds/ );
} );
