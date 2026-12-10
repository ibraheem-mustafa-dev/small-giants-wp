// Spec 48 FR-48-28, lib/intake-defects-store.mjs: the draft-defect stage's result is saved under a key (manifest hash,
// census, flags, visits and widths, replay file, code) and reused only when every part is the saved run's. A changed
// part reruns the stage (MUST FAIL when the key ignores it); an identical key reuses (the negative control).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { codeHash, defectsKey, stageRoots, reuseOrRun, readSaved, saveable, defectsStage } from '../lib/intake-defects-store.mjs';

const tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-defects-store-' ) );
process.on( 'exit', () => fs.rmSync( tmp, { recursive: true, force: true } ) );
let n = 0;
const fresh = () => {
	const dir = path.join( tmp, `t${ ++n }` );
	fs.mkdirSync( dir, { recursive: true } );
	return dir;
};

// A small code tree: root.mjs imports ./a.mjs, which imports ./b.mjs and dynamically imports ./c.mjs, and a package.
function codeTree() {
	const dir = fresh();
	const w = ( f, text ) => {
		fs.mkdirSync( path.dirname( path.join( dir, f ) ), { recursive: true } );
		fs.writeFileSync( path.join( dir, f ), text );
	};
	w( 'lib/root.mjs', "import { a } from './a.mjs';\nimport fs from 'fs';\nimport 'left-pad';\nexport const r = a;\n" );
	w( 'lib/a.mjs', "import { b } from './b.mjs';\nexport const a = async () => ( await import( './c.mjs' ) ).c + b;\n" );
	w( 'lib/b.mjs', 'export const b = 1;\n' );
	w( 'lib/c.mjs', 'export const c = 2;\n' );
	w( 'node_modules/left-pad/package.json', '{"name":"left-pad","version":"1.0.0"}' );
	return { dir, w, hash: () => codeHash( [ path.join( dir, 'lib/root.mjs' ) ], dir ) };
}

const census = { rows: [ { id: 'c1', kind: 'sc-if', unreached: true } ], sources: [ { component: 'X', scripts: [] } ] };
const base = ( over = {} ) => ( { manifestHash: 'm1', census, flags: [ { id: 'f1' } ], visits: [ 'a.html#x', 'a.html#y' ], widths: [ 375, 768, 1440 ], entry: 'a.html', harPath: null, code: { hash: 'code1' }, ...over } );

test( 'MUST FAIL: a changed file anywhere in the import chain, a dynamic import included, changes the code hash', () => {
	const t = codeTree();
	const before = t.hash().hash;
	for ( const f of [ 'lib/root.mjs', 'lib/a.mjs', 'lib/b.mjs', 'lib/c.mjs' ] ) {
		const was = fs.readFileSync( path.join( t.dir, f ), 'utf8' );
		t.w( f, `${ was }// edit\n` );
		assert.notEqual( t.hash().hash, before, `${ f } is not in the code hash` );
		t.w( f, was );
		assert.equal( t.hash().hash, before, `${ f } restored but the hash differs` );
	}
} );

test( 'MUST FAIL: a changed version of an imported package changes the code hash', () => {
	const t = codeTree();
	const before = t.hash().hash;
	t.w( 'node_modules/left-pad/package.json', '{"name":"left-pad","version":"1.0.1"}' );
	assert.notEqual( t.hash().hash, before );
} );

test( 'the code hash counts every module of the tree and ignores line endings', () => {
	const t = codeTree();
	const h = t.hash();
	assert.equal( h.files, 4 );
	assert.equal( h.packages, 1 );
	t.w( 'lib/b.mjs', 'export const b = 1;\r\n' );
	assert.equal( t.hash().hash, h.hash );
} );

test( "the stage's code hash reaches the defect forcing, the harness and the sandbox it runs on", () => {
	const lib = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'lib' );
	const roots = stageRoots( lib ).map( ( f ) => path.basename( f ) );
	assert.ok( roots.includes( 'intake-run-defects.mjs' ) && roots.includes( 'intake-defects-force.mjs' ), roots.join( ',' ) );
	const h = codeHash( stageRoots( lib ), path.dirname( lib ) );
	for ( const f of [ 'lib/intake-run-defects.mjs', 'lib/intake-defects.mjs', 'lib/intake-defects-force.mjs', 'lib/intake-harness.mjs', 'lib/intake-sandbox.mjs', 'lib/intake-defects-datagate.mjs', 'lib/intake-pool.mjs', 'lib/intake-state.mjs' ] ) {
		assert.ok( h.names.includes( f ), `${ f } is not in the stage's code hash` );
	}
	assert.ok( h.packages >= 1 );
} );

test( 'MUST FAIL: a changed manifest hash, census row, census source, flag row, visit list, width list, entry, replay file or code changes the key', () => {
	const har = path.join( fresh(), 'x.har' );
	fs.writeFileSync( har, 'one' );
	const k0 = defectsKey( base( { harPath: har } ) ).key;
	assert.equal( defectsKey( base( { harPath: har } ) ).key, k0, 'the same inputs give a different key' );
	const changes = {
		manifest: { manifestHash: 'm2' },
		'census row': { census: { ...census, rows: [ { ...census.rows[ 0 ], unreached: false } ] } },
		'census source': { census: { ...census, sources: [ { component: 'Y', scripts: [] } ] } },
		flags: { flags: [ { id: 'f2' } ] },
		'no flags': { flags: null },
		visits: { visits: [ 'a.html#x' ] },
		widths: { widths: [ 375 ] },
		entry: { entry: 'b.html' },
		code: { code: { hash: 'code2' } },
	};
	for ( const [ what, over ] of Object.entries( changes ) ) {
		assert.notEqual( defectsKey( base( { harPath: har, ...over } ) ).key, k0, `a changed ${ what } leaves the key as it was` );
	}
	fs.writeFileSync( har, 'two' );
	assert.notEqual( defectsKey( base( { harPath: har } ) ).key, k0, 'a changed replay file leaves the key as it was' );
} );

// A fake stage: counts its runs, returns a result with a note (a time by nature).
function stage( gaps = [] ) {
	const s = { runs: 0, run: async () => ( { draftDefects: [ { rowId: 'g1' } ], notDefects: [ { censusId: 'c1' } ], passes: { a: { ms: ++s.runs } }, gaps, blocked: [], note: `ran ${ s.runs }` } ) };
	return s;
}
const lines = () => {
	const l = [];
	l.log = ( x ) => l.push( x );
	return l;
};

test( 'negative control: an identical key reuses the saved result and does not run the stage', async () => {
	const file = path.join( fresh(), 'defects-saved.json' );
	const s = stage();
	const first = await reuseOrRun( { file, inputs: base(), run: s.run } );
	const again = await reuseOrRun( { file, inputs: base(), run: s.run } );
	assert.equal( s.runs, 1, 'the stage ran again for an identical key' );
	const { note: n1, ...r1 } = first;
	const { note: n2, ...r2 } = again;
	assert.deepEqual( r2, r1 );
	assert.match( n2, /^reused the saved result/ );
	assert.match( n1, /^ran 1/ );
} );

test( 'MUST FAIL: a changed census, draft hash or code hash runs the stage again and saves the new result', async () => {
	const file = path.join( fresh(), 'defects-saved.json' );
	const s = stage();
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	const cases = [ { manifestHash: 'm2' }, { census: { ...census, rows: [] } }, { code: { hash: 'code2' } } ];
	for ( const [ i, over ] of cases.entries() ) {
		const l = lines();
		await reuseOrRun( { file, inputs: base( over ), run: s.run, log: l.log } );
		assert.equal( s.runs, i + 2, `${ Object.keys( over )[ 0 ] } changed and the stage did not run` );
		assert.match( l.join( '\n' ), /changed since the saved result/ );
		await reuseOrRun( { file, inputs: base( over ), run: s.run } );
		assert.equal( s.runs, i + 2, 'the new result was not saved' );
	}
} );

test( 'MUST FAIL: a forced rerun runs the stage although the key matches', async () => {
	const file = path.join( fresh(), 'defects-saved.json' );
	const s = stage();
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	await reuseOrRun( { file, inputs: base(), run: s.run, rerun: true } );
	assert.equal( s.runs, 2 );
} );

test( 'MUST FAIL: a result with a timed-out visit is not saved', async () => {
	const file = path.join( fresh(), 'defects-saved.json' );
	const s = stage( [ { construct: 'defect-visit', draftId: 'a@375', error: 'the forced visit timed out: page.evaluate' } ] );
	assert.equal( saveable( await s.run() ), false );
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	assert.equal( fs.existsSync( file ), false );
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	assert.equal( s.runs, 3 );
} );

test( 'a missing, unparseable or other-schema saved file runs the stage', async () => {
	const dir = fresh();
	const file = path.join( dir, 'defects-saved.json' );
	const s = stage();
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	const saved = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	fs.writeFileSync( file, '{"schema":1,' );
	assert.equal( readSaved( file ), null );
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	assert.equal( s.runs, 2 );
	fs.writeFileSync( file, JSON.stringify( { ...saved, schema: 99 } ) );
	assert.equal( readSaved( file ), null );
	await reuseOrRun( { file, inputs: base(), run: s.run } );
	assert.equal( s.runs, 3 );
} );

test( 'without a file the stage always runs and nothing is written', async () => {
	const s = stage();
	await reuseOrRun( { file: null, inputs: base(), run: s.run } );
	await reuseOrRun( { file: null, inputs: base(), run: s.run } );
	assert.equal( s.runs, 2 );
} );

// The worker's wiring: the job names the file, the rerun and the draft; the stage's own inputs come from the context.
function wired( over = {} ) {
	const dir = fresh();
	const s = stage();
	const seen = [];
	const job = { defectsFile: path.join( dir, 'defects-saved.json' ), rerunDefects: false, manifestHash: 'm1', widths: [ 375 ], entry: 'a.html', harPath: null, folder: dir, ...over };
	const go = ( input = {} ) => defectsStage( { job, census, flags: [ { id: 'f1' } ], visits: [ 'a.html#x' ], log: () => {}, runStage: ( a ) => ( seen.push( a ), s.run() ), ...input } );
	return { s, seen, job, go };
}

test( 'the stage hands the job and the context to the run, saves under the job\'s file and reuses it on the next run', async () => {
	const w = wired();
	await w.go();
	assert.equal( w.seen.length, 1 );
	assert.deepEqual( Object.keys( w.seen[ 0 ] ).sort(), [ 'census', 'entry', 'flags', 'folder', 'harPath', 'log', 'visits', 'widths' ] );
	assert.equal( w.seen[ 0 ].entry, 'a.html' );
	assert.deepEqual( w.seen[ 0 ].widths, [ 375 ] );
	assert.deepEqual( w.seen[ 0 ].visits, [ 'a.html#x' ] );
	assert.deepEqual( w.seen[ 0 ].flags, [ { id: 'f1' } ] );
	assert.equal( w.seen[ 0 ].folder, w.job.folder );
	assert.ok( fs.existsSync( w.job.defectsFile ) );
	await w.go();
	assert.equal( w.s.runs, 1 );
} );

test( 'MUST FAIL: the job\'s rerun flag runs the stage again; a changed manifest hash, widths, entry or visits in the job does too', async () => {
	const w = wired();
	await w.go();
	w.job.rerunDefects = true;
	await w.go();
	assert.equal( w.s.runs, 2 );
	w.job.rerunDefects = false;
	await w.go();
	assert.equal( w.s.runs, 2 );
	for ( const [ i, over ] of [ { manifestHash: 'm2' }, { widths: [ 768 ] }, { entry: 'b.html' } ].entries() ) {
		Object.assign( w.job, over );
		await w.go();
		assert.equal( w.s.runs, 3 + i, `${ Object.keys( over )[ 0 ] } changed in the job and the stage reused` );
	}
	await w.go( { visits: [ 'a.html#z' ] } );
	assert.equal( w.s.runs, 6 );
	await w.go( { flags: null } );
	assert.equal( w.s.runs, 7 );
} );

test( 'a job with no saved file runs and saves nothing', async () => {
	const w = wired( { defectsFile: undefined } );
	await w.go();
	await w.go();
	assert.equal( w.s.runs, 2 );
} );

test( 'MUST FAIL: INTAKE_RERUN_DEFECTS=1 in the worker runs the stage although the key matches; any other value does not', async () => {
	const w = wired();
	await w.go();
	const was = process.env.INTAKE_RERUN_DEFECTS;
	try {
		process.env.INTAKE_RERUN_DEFECTS = '0';
		await w.go();
		assert.equal( w.s.runs, 1 );
		process.env.INTAKE_RERUN_DEFECTS = '1';
		await w.go();
		assert.equal( w.s.runs, 2 );
	} finally {
		undefined === was ? delete process.env.INTAKE_RERUN_DEFECTS : ( process.env.INTAKE_RERUN_DEFECTS = was );
	}
} );

test( 'MUST FAIL: --rerun-defects sets the job\'s rerun request on a run and is an error with any other mode', async () => {
	const { parseArgs } = await import( '../lib/intake-run.mjs' );
	assert.equal( parseArgs( [ 'fx' ] ).rerunDefects, false );
	assert.equal( parseArgs( [ 'fx', '--rerun-defects' ] ).rerunDefects, true );
	assert.match( parseArgs( [ '--render', 'fx', '--rerun-defects' ] ).error, /takes only the client/ );
} );
