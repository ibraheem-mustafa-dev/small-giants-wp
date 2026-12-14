// lib/skeleton-rerun.mjs::rerunSkeletons proposes each surface with the context skeleton.mjs::intakeContext passes
// (lib/skeleton-context.mjs::proposalContext): the handoff record's states, the draft's width thresholds, and the
// calibration keys and settings. A temp repo; the proposer is a spy. No browser, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { blocksOfRows, refreshIntakeSkeletons, rerunSkeletons } from '../lib/skeleton-rerun.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { intakeContext } from '../skeleton.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const CLIENT = 'eye-care-ward-end';
const footer = JSON.parse( fs.readFileSync( path.join( REPO, 'sites', CLIENT, 'build', 'skeleton', 'footer.inventory.json' ), 'utf8' ) );
const db = openDb();
const STATES = [ { name: 'open', how_to_reach: 'click', sc_if_tpl_ids: [ '5' ] } ];
const BREAKPOINTS = [ { thresholds: [ { value: 768 }, { value: '1024' } ] }, { thresholds: [ { value: 768 } ] } ];

function fixture() {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'skel-rerun-' ) );
	const build = path.join( repo, 'sites', CLIENT, 'build' );
	fs.mkdirSync( path.join( build, 'intake', 'inventories' ), { recursive: true } );
	fs.mkdirSync( path.join( repo, 'sites', CLIENT, 'handoff' ), { recursive: true } );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { footer: { site: 'x', intakeSurface: 'site-footer' } } ) );
	fs.writeFileSync( path.join( repo, 'sites', CLIENT, 'handoff', 'surfaces.json' ), JSON.stringify( { records: [ { id: 'S-14', states: STATES }, { id: 'S-99', states: [ { name: 'other' } ] } ] } ) );
	const skeletons = { 'site-footer': { id: 'S-14', kind: 'footer', name: 'Footer', inventory: {} } };
	fs.writeFileSync( path.join( build, 'intake', 'intake.json' ), JSON.stringify( { skeletons, breakpoints: BREAKPOINTS } ) );
	fs.writeFileSync( path.join( build, 'intake', 'inventories', 'site-footer.json' ), JSON.stringify( footer ) );
	const list = loadFacts( { db, client: CLIENT, repo: REPO } ).tagMap.ul.core_block_slug.replace( /^sgs\//, '' );
	fs.mkdirSync( path.join( repo, 'plugins/sgs-blocks/src/blocks', list ), { recursive: true } );
	fs.copyFileSync( path.join( REPO, 'plugins/sgs-blocks/src/blocks', list, 'block.json' ), path.join( repo, 'plugins/sgs-blocks/src/blocks', list, 'block.json' ) );
	return { repo, skeletons, done: () => fs.rmSync( repo, { recursive: true, force: true } ) };
}
const spy = ( seen ) => ( args ) => {
	seen.push( args );
	return { skeleton: [], proposal: { counts: {}, rows: [] }, problems: [] };
};

test( 'rerunSkeletons passes the surface states, thresholds, calKeys and calSettings, as intakeContext does', () => {
	const f = fixture();
	const seen = [];
	rerunSkeletons( { client: CLIENT, db, repo: f.repo, skeletons: f.skeletons, propose: spy( seen ) } );
	const a = seen[ 0 ];
	const ctx = intakeContext( { client: CLIENT, surface: 'footer', repo: f.repo } );
	assert.deepEqual( a.states, STATES, 'the handoff record of the surface id, not of another' );
	assert.deepEqual( a.states, ctx.states );
	assert.deepEqual( a.thresholds, [ 768, 1024 ], 'distinct numeric thresholds of the saved intake breakpoints' );
	assert.deepEqual( a.thresholds, ctx.thresholds );
	assert.equal( typeof a.calKeys, 'function' );
	assert.equal( typeof a.calSettings, 'function' );
	assert.deepEqual( a.calKeys( 'no-such-block' ), [] );
	assert.deepEqual( a.calSettings( 'no-such-block' ), {} );
	f.done();
} );

test( 'a breakpoints argument wins over the saved intake.json', () => {
	const f = fixture();
	const seen = [];
	rerunSkeletons( { client: CLIENT, db, repo: f.repo, skeletons: f.skeletons, breakpoints: [ { thresholds: [ { value: 600 } ] } ], propose: spy( seen ) } );
	assert.deepEqual( seen[ 0 ].thresholds, [ 600 ] );
	f.done();
} );

test( 'MUST FAIL: the looks of every block the saved rows name, chosen or scored, are built in one batch before anything is proposed', () => {
	const f = fixture();
	const rows = [ { block: 'sgs/hero', candidates: [ { block: 'sgs/hero' }, { block: 'sgs/container' } ] }, { block: null, candidates: [] }, { block: 'sgs/text' } ];
	// The surface is recorded as one the run failed to read, so nothing is proposed and only the batch is under test.
	const skeletons = { 'site-footer': { ...f.skeletons[ 'site-footer' ], gap: 'not read', rows }, empty: { id: 'S-15', kind: 'page', name: 'Empty', gap: 'not read' } };
	assert.deepEqual( blocksOfRows( skeletons ), [ 'sgs/hero', 'sgs/container', 'sgs/text' ] );
	const calls = [];
	refreshIntakeSkeletons( { intake: { skeletons: { 'site-footer': skeletons[ 'site-footer' ] } }, client: CLIENT, db, repo: f.repo, prepare: ( ...a ) => calls.push( a ) } );
	assert.deepEqual( calls, [ [ [ 'sgs/hero', 'sgs/container', 'sgs/text' ], CLIENT, { repo: f.repo } ] ] );
	f.done();
} );

test( 'MUST FAIL: refreshIntakeSkeletons with `only` proposes those surfaces again and leaves every other entry as it was saved', () => {
	const f = fixture();
	const other = { id: 'S-15', kind: 'page', name: 'Other', gap: 'not read', rows: [ { block: 'sgs/text', key: 'k1', draftId: 'k1' } ] };
	const intake = { skeletons: { 'site-footer': f.skeletons[ 'site-footer' ], other }, breakpoints: BREAKPOINTS };
	const seen = [];
	const calls = [];
	const res = refreshIntakeSkeletons( { intake, client: CLIENT, db, repo: f.repo, propose: spy( seen ), prepare: ( ...a ) => calls.push( a ), only: [ 'site-footer' ] } );
	assert.equal( seen.length, 1, 'only the named surface is proposed' );
	assert.deepEqual( calls, [ [ [], CLIENT, { repo: f.repo } ] ], 'the looks batch names the blocks of the named surfaces only' );
	assert.deepEqual( res.intake.skeletons.other, other, 'the other surface keeps its saved entry, rows and keys' );
	assert.ok( res.intake.skeletons[ 'site-footer' ] );
	// Control: with no `only` the saved rows of every surface name their blocks to the batch.
	const all = [];
	refreshIntakeSkeletons( { intake, client: CLIENT, db, repo: f.repo, propose: spy( [] ), prepare: ( ...a ) => all.push( a ) } );
	assert.deepEqual( all[ 0 ][ 0 ], [ 'sgs/text' ] );
	f.done();
} );
