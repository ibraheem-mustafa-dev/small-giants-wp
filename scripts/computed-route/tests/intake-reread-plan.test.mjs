// A `--surfaces` run (the saved-inventory reread a site run starts with) leaves out the palette reads and the draft defects when the
// saved intake.json holds them for this export (lib/intake-run.mjs::rereadPlan, ::withSavedStages, REREAD_SKIPPED; the worker's
// `skipStages` and `reuse`). Indus's reread of 9 surfaces took 2,201 s (1,897 s of draft defects, 537 s of palette reads) and Eye
// Care's of 8 took 3,120 s (2,504 s of draft defects). Each test MUST FAIL when its rule breaks (tests/intake-reread-plan.mutations.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REREAD_SKIPPED, rereadPlan, withSavedStages, pathsFor } from '../lib/intake-run.mjs';
import { sourcesOf } from '../lib/freshness.mjs';
import { STAGES, contextFor, stagesFor } from '../lib/intake-run-stages.mjs';
import { inventoryStage } from '../lib/intake-inventory.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const tmp = ( p ) => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), p ) );

const BLOCK = ( host ) => ( { url: `https://${ host }/a.css`, host, reason: 'blocked', draftId: 'A', draftIds: [ 'A' ] } );
const SAVED = ( sources ) => ( {
	client: 'c', takenOn: '2026-12-14T10:00:00.000Z', sources, palette: { tokens: [ 't' ], rows: [], unused: [], oneOff: [] }, draftDefects: [ { id: 'd1' } ], notDefects: [ { id: 'n1' } ],
	gaps: [ { construct: 'defect-visit', stage: 'draft defects', error: 'x', draftId: 'a' }, { construct: 'palette-usage', stage: 'tokens and palette', error: 'y', draftId: 'b' }, { construct: 'census', stage: 'census', error: 'old', draftId: 'c' } ],
	notices: { prose: [], blockedHosts: [ BLOCK( 'old.example' ) ] },
} );

// A client folder with a draft and a saved intake.json; returns { at, hashed, repo }.
function client( edit = ( s ) => s ) {
	const repo = tmp( 'reread-' );
	const at = pathsFor( repo, 'c' );
	fs.mkdirSync( at.folder, { recursive: true } );
	fs.mkdirSync( at.dir, { recursive: true } );
	fs.writeFileSync( path.join( at.folder, 'Home.dc.html' ), '<x-draft>one</x-draft>' );
	fs.writeFileSync( path.join( at.folder, 'surfaces.json' ), '{}' );
	const hashed = sourcesOf( at.folder, { commit: 'abc' } );
	const saved = edit( SAVED( hashed ) );
	saved && fs.writeFileSync( at.intake, JSON.stringify( saved ) );
	return { at, hashed, repo };
}
const run = ( c, o = {} ) => rereadPlan( { at: c.at, hashed: c.hashed, o: { surfaces: [ 'a' ], allStages: false, rerunDefects: false, ...o } } );

test( 'MUST FAIL: a surfaces run on an unchanged export takes the saved palette and draft defects, and every other stage still runs', () => {
	const p = run( client() );
	assert.deepEqual( p.skip, [ 'tokens and palette', 'draft defects' ] );
	assert.deepEqual( p.skip, [ ...REREAD_SKIPPED ] );
	assert.equal( p.why, null );
	assert.equal( p.saved.takenOn, '2026-12-14T10:00:00.000Z' );
	const stages = STAGES.map( ( [ n ] ) => n ).filter( ( n ) => ! p.skip.includes( n ) );
	assert.deepEqual( [ 'routing', 'replay', 'census', 'page map', 'skeletons', 'inventory', 'facts', 'missing features' ].filter( ( n ) => ! stages.includes( n ) ), [], 'the stages that read the surfaces run' );
} );

test( 'MUST FAIL: every stage runs when the run names no surfaces, asks for all stages or a defects rerun, or the saved record cannot be trusted', () => {
	const reason = ( p, re ) => ( assert.deepEqual( p.skip, [] ), assert.match( p.why, re ) );
	reason( run( client(), { surfaces: null } ), /no --surfaces/ );
	reason( run( client(), { allStages: true } ), /--all-stages/ );
	reason( run( client(), { rerunDefects: true } ), /--rerun-defects/ );
	reason( run( client( () => null ) ), /no saved intake\.json/ );
	reason( run( client( ( s ) => ( { ...s, paletteOnly: { note: 'x' } } ) ) ), /lacks the palette/ );
	reason( run( client( ( { palette, ...s } ) => s ) ), /lacks the palette/ );
	reason( run( client( ( { draftDefects, ...s } ) => s ) ), /lacks the palette or the draft defects/ );
	reason( run( client( ( { notDefects, ...s } ) => s ) ), /lacks the palette or the draft defects/ );
	reason( run( client( ( { sources, ...s } ) => s ) ), /records no sources/ );
	const changed = client();
	fs.writeFileSync( path.join( changed.at.folder, 'Home.dc.html' ), '<x-draft>two</x-draft>' );
	reason( run( { ...changed, hashed: sourcesOf( changed.at.folder, { commit: 'abc' } ) } ), /Home\.dc\.html changed/ );
	const added = client();
	fs.writeFileSync( path.join( added.at.folder, 'About.dc.html' ), '<x-draft>three</x-draft>' );
	reason( run( { ...added, hashed: sourcesOf( added.at.folder, { commit: 'abc' } ) } ), /About\.dc\.html added/ );
} );

test( 'the route code\'s commit is not part of whether the export changed: a new commit with the same draft still reuses', () => {
	const c = client();
	assert.deepEqual( run( { ...c, hashed: sourcesOf( c.at.folder, { commit: 'def' } ) } ).skip, [ ...REREAD_SKIPPED ] );
} );

test( 'MUST FAIL: the record takes the skipped stages\' fields and gap rows from the saved record, the blocked hosts of both, and nothing else', () => {
	const c = client();
	const plan = run( c );
	const record = { client: 'c', palette: { tokens: [] }, draftDefects: [], notDefects: [], census: [ 'new' ], gaps: [ { construct: 'census', stage: 'census', error: 'new' } ], notices: { prose: [ 'p' ], blockedHosts: [ BLOCK( 'new.example' ) ] } };
	const out = withSavedStages( record, plan );
	assert.deepEqual( out.palette, plan.saved.palette );
	assert.deepEqual( out.draftDefects, [ { id: 'd1' } ] );
	assert.deepEqual( out.notDefects, [ { id: 'n1' } ] );
	assert.deepEqual( out.census, [ 'new' ], 'a stage that ran keeps its own result' );
	assert.deepEqual( out.gaps.map( ( g ) => [ g.stage, g.error ] ), [ [ 'census', 'new' ], [ 'draft defects', 'x' ], [ 'tokens and palette', 'y' ] ], 'the saved census gap row is not carried' );
	assert.deepEqual( out.notices.blockedHosts.map( ( b ) => b.host ), [ 'new.example', 'old.example' ] );
	assert.deepEqual( out.notices.prose, [ 'p' ] );
	assert.deepEqual( withSavedStages( record, { skip: [], saved: plan.saved } ).draftDefects, [], 'a run that skipped nothing takes nothing' );
} );

// The fields of the context each stage writes and reads, from the stage's source (the detector of intake-run-schedule.test.mjs).
const writes = ( fn ) => [ ...String( fn ).matchAll( /\bctx\.([A-Za-z_]\w*)\s*=(?!=)/g ) ].map( ( m ) => m[ 1 ] );
const reads = ( fn ) => [ ...( String( fn ) + ( /\binventoryStage\s*\(\s*job\s*,\s*ctx\s*\)/.test( String( fn ) ) ? String( inventoryStage ) : '' ) ).matchAll( /\bctx\.([A-Za-z_]\w*)\b(?!\s*=(?!=))/g ) ].map( ( m ) => m[ 1 ] );

test( 'MUST FAIL: no stage that runs reads a context field only a skipped stage writes, except the one the worker is given (notDefects)', () => {
	const gone = STAGES.filter( ( [ n ] ) => REREAD_SKIPPED.includes( n ) );
	const fields = new Set( gone.flatMap( ( [ , fn ] ) => writes( fn ) ) );
	const stay = STAGES.filter( ( [ n ] ) => ! REREAD_SKIPPED.includes( n ) );
	const needed = new Set( stay.flatMap( ( [ , fn ] ) => reads( fn ) ).filter( ( f ) => fields.has( f ) ) );
	assert.deepEqual( [ ...needed ], [ 'notDefects' ] );
} );

test( 'MUST FAIL: a job\'s stages are those it lists less those it skips, and its saved draft defects reach the context', () => {
	const names = ( job ) => stagesFor( job ).map( ( [ n ] ) => n );
	assert.deepEqual( names( {} ), STAGES.map( ( [ n ] ) => n ), 'a job with neither runs every stage' );
	assert.deepEqual( names( { skipStages: [ ...REREAD_SKIPPED ] } ), STAGES.map( ( [ n ] ) => n ).filter( ( n ) => ! REREAD_SKIPPED.includes( n ) ) );
	assert.deepEqual( names( { stages: [ 'notices', 'routing', 'census' ], skipStages: [ 'census' ] } ), [ 'routing', 'notices' ], 'in STAGES order' );
	assert.deepEqual( contextFor( {} ), { gaps: [], blocked: [] } );
	assert.deepEqual( contextFor( { reuse: null } ), { gaps: [], blocked: [] } );
	assert.deepEqual( contextFor( { reuse: { notDefects: [ { id: 'n1' } ] } } ).notDefects, [ { id: 'n1' } ] );
	assert.deepEqual( contextFor( { reuse: { notDefects: [] } } ).notDefects, [], 'saved defects of none are still saved defects' );
} );

test( 'MUST FAIL: the worker leaves out the stages a job skips, and every other stage of the job still runs', () => {
	const work = tmp( 'reread-worker-' );
	const folder = path.join( HERE, 'fixtures', 'state-route' );
	const job = { t0: Date.now(), stages: [ 'routing', 'breakpoints', 'notices' ], skipStages: [ 'breakpoints' ], folder, entry: 'Home.dc.html', widths: [ 1440 ], runtimeSha: 'x', progressFile: path.join( work, 'p.log' ), outFile: path.join( work, 'r.json' ) };
	fs.writeFileSync( path.join( work, 'job.json' ), JSON.stringify( job ) );
	const r = spawnSync( process.execPath, [ path.join( HERE, '..', 'lib', 'intake-run-worker.mjs' ), path.join( work, 'job.json' ) ], { env: { PATH: process.env.PATH, TEMP: process.env.TEMP, TMP: process.env.TMP, SystemRoot: process.env.SystemRoot }, encoding: 'utf8' } );
	assert.equal( r.status, 0, r.stderr );
	const out = JSON.parse( fs.readFileSync( job.outFile, 'utf8' ) );
	assert.deepEqual( Object.keys( out.parts ).sort(), [ 'notices', 'routing' ] );
	assert.deepEqual( out.timings.map( ( t ) => t.stage ), [ 'routing', 'notices' ] );
} );

test( 'MUST FAIL: runIntake hands the plan to the worker and merges the saved stages before the skeleton rows are refreshed', async () => {
	const { runIntake } = await import( '../lib/intake-run.mjs' );
	const src = String( runIntake );
	assert.match( src, /skipStages: plan\.skip, reuse: plan\.skip\.length \? \{ notDefects: plan\.saved\.notDefects \} : null/ );
	assert.ok( src.indexOf( 'withSavedStages( record, plan )' ) > src.indexOf( 'buildRecord(' ), 'merged after the worker result becomes a record' );
	assert.ok( src.indexOf( 'withSavedStages( record, plan )' ) < src.indexOf( 'refreshIntakeSkeletons(' ), 'merged before the skeleton refresh reads the record\'s inventory' );
	assert.ok( src.indexOf( 'rereadPlan(' ) < src.indexOf( 'const job = {' ), 'the plan is made before the job is written' );
} );
