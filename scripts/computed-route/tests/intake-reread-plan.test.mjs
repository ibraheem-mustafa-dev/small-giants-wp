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
import { REREAD_SKIPPED, rereadPlan, withSavedStages, pathsFor, failedStage } from '../lib/intake-run.mjs';
import { rereadCode, rereadBasis, basisProblem, PALETTE_ROOTS } from '../lib/intake-reread-basis.mjs';
import { intoIntake } from '../lib/intake-palette-into.mjs';
import { sourcesOf } from '../lib/freshness.mjs';
import { STAGES, contextFor, stagesFor } from '../lib/intake-run-stages.mjs';
import { inventoryStage } from '../lib/intake-inventory.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const tmp = ( p ) => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), p ) );

const BLOCK = ( host ) => ( { url: `https://${ host }/a.css`, host, reason: 'blocked', draftId: 'A', draftIds: [ 'A' ] } );
// What the run being planned reads at, and the basis the saved record holds (the same, unless a test changes it).
const NOW = { widths: [ 375, 768, 1440 ], code: 'code-1' };
const SAVED = ( sources ) => ( {
	client: 'c', takenOn: '2026-12-14T10:00:00.000Z', sources, rereadBasis: { ...NOW }, palette: { tokens: [ 't' ], rows: [], unused: [], oneOff: [] }, draftDefects: [ { id: 'd1' } ], notDefects: [ { id: 'n1' } ],
	gaps: [ { construct: 'defect-visit', stage: 'draft defects', error: 'x', draftId: 'a' }, { construct: 'palette:token', stage: 'tokens and palette', error: 'y', draftId: 'b' }, { construct: 'census', stage: 'census', error: 'old', draftId: 'c' } ],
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
const run = ( c, o = {}, basis = NOW ) => rereadPlan( { at: c.at, hashed: c.hashed, basis, o: { surfaces: [ 'a' ], allStages: false, rerunDefects: false, widths: NOW.widths, ...o } } );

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

test( 'MUST FAIL: a run at other widths than the saved palette and draft defects were read at runs every stage, and so does one with no widths recorded', () => {
	const reason = ( p, re ) => ( assert.deepEqual( p.skip, [] ), assert.match( p.why, re ) );
	reason( run( client(), {}, { ...NOW, widths: [ 1440 ] } ), /read at widths 375,768,1440, this run reads 1440/ );
	reason( run( client( ( s ) => ( { ...s, rereadBasis: { ...NOW, widths: [ 1440 ] } } ) ) ), /read at widths 1440, this run reads 375,768,1440/ );
	reason( run( client( ( { rereadBasis, ...s } ) => s ) ), /records no widths and code hash/ );
	reason( run( client( ( s ) => ( { ...s, rereadBasis: { code: 'code-1' } } ) ) ), /records no widths/ );
	assert.equal( basisProblem( { widths: [ 1440, 375 ], code: 'x' }, { widths: [ 375, 1440 ], code: 'x' } ) === null, false, 'the same widths in another order are another run' );
} );

test( 'MUST FAIL: a saved palette or draft-defect stage that failed, or whose forced visit timed out, is never reused', () => {
	const gapped = ( ...gaps ) => run( client( ( s ) => ( { ...s, gaps: [ ...s.gaps, ...gaps ] } ) ) );
	const stopped = ( p, re ) => ( assert.deepEqual( p.skip, [] ), assert.match( p.why, re ) );
	stopped( gapped( { construct: 'stage:draft defects', stage: 'draft defects', error: 'page.goto: boom', draftId: 'a' } ), /draft defects stage failed \(page\.goto: boom\)/ );
	stopped( gapped( { construct: 'stage:tokens and palette', stage: 'tokens and palette', error: 'no palette', draftId: 'a' } ), /tokens and palette stage failed/ );
	stopped( gapped( { construct: 'defect-visit', stage: 'draft defects', error: 'the visit timed out after 60000ms', draftId: 'a' } ), /draft-defect visit timed out/ );
	stopped( gapped( { construct: 'palette-usage', stage: 'tokens and palette', error: 'the 1440 rest reading failed', draftId: 'a' } ), /palette reading failed/ );
	assert.deepEqual( gapped( { construct: 'stage:census', stage: 'census', error: 'x', draftId: 'a' }, { construct: 'defect-visit', stage: 'draft defects', error: 'threw', draftId: 'a' } ).skip, [ ...REREAD_SKIPPED ], 'a failure of a stage that runs again, or a visit that did not time out, is no reason' );
	assert.equal( failedStage( [] ), null );
} );

test( 'MUST FAIL: palette or draft-defect code that changed since the saved intake.json runs every stage; the route commit is not the test', () => {
	const p = run( client(), {}, { ...NOW, code: 'code-2' } );
	assert.deepEqual( p.skip, [] );
	assert.match( p.why, /code that reads the palette and the draft defects changed/ );
	assert.deepEqual( p.basis, { ...NOW, code: 'code-2' }, 'a run that reads every stage records the basis it read at' );
	const c = client();
	assert.deepEqual( run( { ...c, hashed: sourcesOf( c.at.folder, { commit: 'def' } ) } ).skip, [ ...REREAD_SKIPPED ] );
	assert.deepEqual( run( c ).basis, NOW );
} );

// A lib folder holding the stage code the hash follows, small enough to change one file at a time.
function lib() {
	const dir = tmp( 'reread-lib-' );
	const put = ( f, text ) => fs.writeFileSync( path.join( dir, f ), text );
	put( 'intake-run-defects.mjs', "import './intake-defects-a.mjs';\n" );
	put( 'intake-defects-a.mjs', "import './shared.mjs';\nexport const a = 1;\n" );
	put( 'draft-defects-b.mjs', 'export const b = 1;\n' );
	put( 'shared.mjs', 'export const shared = 1;\n' );
	PALETTE_ROOTS.forEach( ( f ) => put( f, `export const x = '${ f }';\n` ) );
	put( 'palette-helper.mjs', 'export const h = 1;\n' );
	put( 'intake-palette.mjs', "import './palette-helper.mjs';\nexport const x = 1;\n" );
	put( 'intake-run-stages.mjs', "export const STAGES = [\n\t[ 'census', () => 1 ],\n\t[ 'tokens and palette', async () => 2 ],\n\t[ 'site info', () => 3 ],\n\t[ 'skeletons', () => 4 ],\n];\n" );
	return { dir, put, code: () => rereadCode( dir ) };
}

test( 'MUST FAIL: the code hash follows the draft-defect modules, the palette modules, what they import and the palette stage\'s own body, and nothing else', () => {
	const l = lib();
	const base = l.code();
	assert.equal( l.code(), base, 'the same code, the same hash' );
	const changes = [
		[ 'a defect module', 'intake-defects-a.mjs', "import './shared.mjs';\nexport const a = 2;\n" ],
		[ 'a second defect module', 'draft-defects-b.mjs', 'export const b = 2;\n' ],
		[ 'the defect stage entry', 'intake-run-defects.mjs', "import './intake-defects-a.mjs';\n// changed\n" ],
		[ 'a module a defect module imports', 'shared.mjs', 'export const shared = 2;\n' ],
		[ 'a palette module', 'tokens.mjs', 'export const x = 2;\n' ],
		[ 'a module the palette reads import', 'palette-helper.mjs', 'export const h = 2;\n' ],
		[ 'the palette stage body', 'intake-run-stages.mjs', "export const STAGES = [\n\t[ 'census', () => 1 ],\n\t[ 'tokens and palette', async () => 22 ],\n\t[ 'site info', () => 3 ],\n\t[ 'skeletons', () => 4 ],\n];\n" ],
	];
	for ( const [ what, file, text ] of changes ) {
		const before = fs.readFileSync( path.join( l.dir, file ), 'utf8' );
		l.put( file, text );
		assert.notEqual( l.code(), base, `${ what } changes the hash` );
		l.put( file, before );
		assert.equal( l.code(), base );
	}
	l.put( 'intake-run-stages.mjs', "export const STAGES = [\n\t[ 'census', () => 11 ],\n\t[ 'tokens and palette', async () => 2 ],\n\t[ 'site info', () => 3 ],\n\t[ 'skeletons', () => 44 ],\n];\n" );
	assert.equal( l.code(), base, 'another stage\'s body is not part of it' );
	l.put( 'intake-run-stages.mjs', "// no markers\n" );
	assert.notEqual( l.code(), base, 'a file without the stage markers is hashed whole' );
	const bare = l.code();
	l.put( 'intake-run-stages.mjs', "// no markers, another body\n" );
	assert.notEqual( l.code(), bare, 'every byte of a file without the markers counts' );
	assert.deepEqual( rereadBasis( [ 375, 1440 ], l.dir ).widths, [ 375, 1440 ] );
	assert.equal( basisProblem( rereadBasis( NOW.widths, l.dir ), rereadBasis( NOW.widths, l.dir ) ), null );
} );

test( 'MUST FAIL: the run records its basis (the saved one when it kept stages), and a palette-only write drops it', async () => {
	const { runIntake } = await import( '../lib/intake-run.mjs' );
	assert.match( String( runIntake ), /rereadBasis: plan\.skip\.length \? plan\.saved\.rereadBasis : plan\.basis/ );
	const schema = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'intake.schema.json' ), 'utf8' ) );
	assert.deepEqual( schema.properties.rereadBasis.required, [ 'widths', 'code' ] );
	const into = intoIntake( { intake: { client: 'c', palette: { tokens: [], rows: [], unused: [], oneOff: [] }, rereadBasis: { ...NOW }, review: [] }, reviewMd: null, palette: { tokens: [], rows: [], unused: [], oneOff: [] }, client: 'c', takenOn: 'now' } );
	assert.equal( 'rereadBasis' in into.intake, false, 'a replaced palette is no longer the saved basis\'s' );
	assert.equal( into.intake.client, 'c' );
} );
