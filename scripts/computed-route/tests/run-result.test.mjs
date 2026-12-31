// A site run's result tells a stage that did not do its work from what a page's Fill left over (lib/run-result.mjs, Spec 48 FR-48-122).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { completenessOf, freshWalk, leftOver } from '../lib/run-result.mjs';
import { completeRuns, completeStage, runExit, stageLine, stageProblems, stageRecord } from '../site-run.mjs';

const folder = () => fs.mkdtempSync( path.join( os.tmpdir(), 'run-result-' ) );
const SOURCE = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );

test( 'MUST FAIL: a walk that wrote nothing is not passed by the report an earlier walk left', async () => {
	const reportFile = path.join( folder(), 'report.json' );
	const old = () => fs.writeFileSync( reportFile, '{"rows":["old"]}' );
	old();
	await assert.rejects( freshWalk( { reportFile, walk: async () => {
		throw new Error( 'exit 1: the browser closed' );
	} } ), /the browser closed/ );
	assert.equal( fs.existsSync( reportFile ), false, 'nothing later reads the older report as this run\'s' );
	old();
	await assert.rejects( freshWalk( { reportFile, walk: async () => 'done' } ), /walked nothing new/ );
	// Control: the walker exits 1 for open differences, and its own report is what counts.
	const walk = async () => {
		fs.writeFileSync( reportFile, '{}' );
		throw new Error( 'exit 1: 4 open' );
	};
	assert.match( await freshWalk( { reportFile, walk, checked: ( f, said ) => said } ), /^report written \(exit 1: 4 open\)$/ );
	// The report the walk wrote is read for an absent surface by default.
	await assert.rejects( freshWalk( { reportFile, walk: async () => fs.writeFileSync( reportFile, JSON.stringify( { runs: [ { state: 'default', width: 1440, pairs: { 'gen-x-0': { draft: { w: 1 }, live: { missing: true } } } } ] } ) ) } ), /the live page has no element/ );
} );

const complete = async ( check ) => {
	const status = {};
	const note = ( key, stage, ok, ms, detail, skipped = null, na = false, failureClass = null, timing = {} ) => ( ( status[ key ] ||= {} )[ stage ] = stageRecord( { ok, ms, detail, skipped, na, failureClass, ...timing } ) );
	await completeStage( { key: 'home', out: folder(), states: null, note, check, db: () => null } );
	return status;
};
const row = ( property ) => ( { cause: 'resolver: no-setting', block: 'sgs/x', part: 'box', property, value: '"1px"', node: 'n', settings: [] } );

test( 'MUST FAIL: a run whose stages all worked ends well with its leftovers counted beside it; one with a broken stage fails', async () => {
	const status = await complete( () => [ row( 'color' ), row( 'gap' ) ] );
	assert.equal( status.home.complete.ok, true );
	assert.equal( status.home.complete.left, 2 );
	assert.equal( runExit( status, { strict: true } ), 0 );
	assert.deepEqual( stageProblems( status ), { failed: [], skipped: [] } );
	const left = leftOver( status );
	assert.deepEqual( [ left.pages, left.total ], [ 1, 2 ] );
	assert.match( left.lines[ 0 ], /^home complete: 2 leftover\(s\)/ );
	assert.match( stageLine( 'home', 'complete', status.home.complete ), /^left home complete/ );
	assert.equal( runExit( { ...status, about: { solve: stageRecord( { ok: false, detail: 'timed out' } ) } } ), 1 );
	assert.deepEqual( leftOver( await complete( () => [] ) ), { pages: 0, total: 0, lines: [] } );
} );

test( 'MUST FAIL: a completeness check that cannot read what it decides from still fails the run', async () => {
	const unread = await complete( () => {
		throw new Error( 'fill-report.json is half written' );
	} );
	assert.equal( runExit( unread ), 1 );
	const said = [];
	await completeRuns( { runs: [ { key: 'a' } ], built: true, note: ( ...a ) => said.push( a ), open: async () => {
		throw new Error( 'no browser' );
	}, stage: async () => {} } );
	assert.deepEqual( said.map( ( n ) => [ n[ 0 ], n[ 1 ], n[ 2 ] ] ), [ [ 'run', 'complete', false ] ] );
} );

test( 'MUST FAIL: completeness takes each page\'s newest Fill whether or not this run filled it, and reads the page once a stage reached it', () => {
	const pages = [ { key: 'home', out: 'an-earlier-fill' } ];
	assert.deepEqual( completenessOf( { stages: [ 'solve', 'apply', 'walk' ], pages } ), { runs: pages, built: true } );
	assert.deepEqual( completenessOf( { stages: [ 'propose', 'fill' ], pages } ), { runs: pages, built: false } );
	assert.deepEqual( completenessOf( { stages: [ 'inventory', 'propose' ], pages } ), { runs: [], built: false } );
} );

test( 'MUST FAIL: the site run walks through freshWalk, checks every page it reached and prints what is left over', () => {
	assert.ok( /await step\( 'walk', async \(\) => \{[\s\S]{0,200}?const said = await freshWalk\( \{/.test( SOURCE ) );
	assert.match( SOURCE, /\n\t\treachedPages\.push\( \{ key, out, states: entry\.states, url: liveUrl \} \);/ );
	assert.match( SOURCE, /completenessOf\( \{ stages, pages: reachedPages \} \)/ );
	assert.match( SOURCE, /const left = leftOver\( status \);/ );
} );
