// The saved result of the intake command's draft-defect stage (Spec 48 FR-48-28, FR-48-34). The stage opens a forced
// browser page per route and width, so it is the longest step of a from-blank run (30 to 40 minutes); its result is a
// function of the draft, the census it is given, the flag rows it reads, the visits and widths, the replay file and the
// code that runs it, so a run whose inputs are all the saved run's takes the saved result instead of forcing again.
//
// The key (`defectsKey`) holds: the manifest hash (the draft's files), a hash of the census rows and sources the stage
// reads, a hash of the flag rows, the visits, widths and entry, the replay file's hash, and the code hash: the hash of
// every module the stage runs (`codeHash`: lib/intake-run-defects.mjs, every lib/intake-defects*.mjs and
// lib/draft-defects*.mjs, and everything they import, followed through each import and dynamic import) with the version
// of every package those modules import. Any other value is a miss and the stage runs. `INTAKE_RERUN_DEFECTS=1` (read in the worker) or the
// command's `--rerun-defects` forces a miss. The result is saved in one file next to the other intake outputs
// (sites/<client>/build/intake/defects-saved.json, gitignored) after a run that ended clean; a run with a visit that timed
// out is never saved, because the timeout belongs to that run, not to the draft.
//
// INTAKE_POOL, INTAKE_PARALLEL_WIDTHS, INTAKE_PARALLEL_VISITS and INTAKE_SKIP_QUIET are not in the key: each is a speed
// setting whose run gives the one-at-a-time result (lib/intake-pool.mjs, lib/intake-harness.mjs).
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { builtinModules } from 'module';
import { fileURLToPath } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const SCHEMA = 1;
const sha = ( data ) => crypto.createHash( 'sha256' ).update( data ).digest( 'hex' );
const lf = ( text ) => text.replace( /\r\n/g, '\n' );
const IMPORTS = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g;

// The roots of the stage's code: its module, every defect and draft-defect library, in `lib` (this module only decides
// whether to reuse, so it is not part of what the stage runs).
export function stageRoots( lib = HERE ) {
	return [ 'intake-run-defects.mjs', ...fs.readdirSync( lib ).filter( ( f ) => /^(intake-defects|draft-defects)[\w-]*\.mjs$/.test( f ) && 'intake-defects-store.mjs' !== f ) ].filter( ( f ) => fs.existsSync( path.join( lib, f ) ) ).sort().map( ( f ) => path.join( lib, f ) );
}

// The version of a package imported from `file`, found by walking up to its node_modules folder.
function packageVersion( name, file ) {
	for ( let dir = path.dirname( file ); ; dir = path.dirname( dir ) ) {
		const manifest = path.join( dir, 'node_modules', name, 'package.json' );
		if ( fs.existsSync( manifest ) ) {
			return JSON.parse( fs.readFileSync( manifest, 'utf8' ) ).version ?? 'unversioned';
		}
		if ( dir === path.dirname( dir ) ) {
			return 'not installed';
		}
	}
}

// { hash, files (how many), names (their relative paths), packages (how many) } of the source of `roots` and every file they import, relative path by relative path, plus the version of every
// package they import (a bare specifier that is not a Node built-in). `base` is what paths are shown relative to.
export function codeHash( roots = stageRoots(), base = path.dirname( HERE ) ) {
	const seen = new Map();
	const packages = new Map();
	const walk = ( file ) => {
		if ( seen.has( file ) ) {
			return;
		}
		const text = lf( fs.readFileSync( file, 'utf8' ) );
		seen.set( file, sha( text ) );
		for ( const m of text.matchAll( IMPORTS ) ) {
			const spec = m[ 1 ];
			if ( spec.startsWith( '.' ) ) {
				const target = path.resolve( path.dirname( file ), spec );
				fs.existsSync( target ) && fs.statSync( target ).isFile() && walk( target );
			} else if ( ! spec.startsWith( 'node:' ) && ! builtinModules.includes( spec.split( '/' )[ 0 ] ) ) {
				const name = spec.startsWith( '@' ) ? spec.split( '/' ).slice( 0, 2 ).join( '/' ) : spec.split( '/' )[ 0 ];
				packages.set( name, packages.get( name ) ?? packageVersion( name, file ) );
			}
		}
	};
	roots.forEach( walk );
	const files = [ ...seen ].map( ( [ f, h ] ) => [ path.relative( base, f ).replace( /\\/g, '/' ), h ] ).sort( ( a, b ) => ( a[ 0 ] < b[ 0 ] ? -1 : 1 ) );
	const pkgs = [ ...packages ].sort( ( a, b ) => ( a[ 0 ] < b[ 0 ] ? -1 : 1 ) );
	return { hash: sha( JSON.stringify( [ files, pkgs ] ) ), files: files.length, names: files.map( ( f ) => f[ 0 ] ), packages: pkgs.length };
}

const fileHash = ( file ) => ( file && fs.existsSync( file ) ? sha( fs.readFileSync( file ) ) : 'none' );

// { key, parts } for one run of the stage. `parts` names each input's hash so a miss can say which input changed.
// o: { manifestHash, census ({ rows, sources }), flags (rows or null), visits, widths, entry, harPath, code (a codeHash result; default the stage's) }.
export function defectsKey( { manifestHash, census, flags, visits, widths, entry, harPath, code = codeHash() } ) {
	const parts = {
		manifest: String( manifestHash ),
		census: sha( JSON.stringify( [ census.rows, census.sources ] ) ),
		flags: sha( JSON.stringify( flags ?? null ) ),
		run: sha( JSON.stringify( [ visits, widths, entry ] ) ),
		replay: fileHash( harPath ),
		code: code.hash,
	};
	return { key: sha( JSON.stringify( [ SCHEMA, parts ] ) ), parts };
}

// The saved file's { key, parts, result }, or null when it is missing or does not parse.
export function readSaved( file ) {
	try {
		const saved = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		return saved?.schema === SCHEMA && saved.key && saved.result ? saved : null;
	} catch {
		return null;
	}
}

export const isTimeout = ( g ) => 'defect-visit' === g.construct && /timed out/.test( g.error || '' );

// Whether a stage result may be saved: no forced visit timed out.
export const saveable = ( result ) => ! ( result.gaps || [] ).some( isTimeout );

// Writes the saved file whole (a temporary file, then a rename, so a stopped run never leaves half a file).
export function writeSaved( file, { key, parts }, result ) {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	const tmp = `${ file }.${ process.pid }.tmp`;
	fs.writeFileSync( tmp, `${ JSON.stringify( { schema: SCHEMA, key, parts, savedOn: new Date().toISOString(), result } ) }\n` );
	fs.renameSync( tmp, file );
}

// The inputs that differ between two `parts`, named.
const changed = ( a, b ) => Object.keys( b ).filter( ( k ) => a[ k ] !== b[ k ] );

// The stage's result: the saved one when the key matches (and no rerun is forced), else `run()`'s, saved when it ended
// clean. `run` returns the stage's result with a `note`; the saved result has no note (a time by nature), and a reused one
// gets a note naming the key. `file` null means no saving (a test's run with no client folder).
export async function reuseOrRun( { file, rerun = false, inputs, run, log = () => {} } ) {
	const k = defectsKey( inputs );
	const saved = file ? readSaved( file ) : null;
	if ( saved && ! rerun && saved.key === k.key ) {
		log( `  defects: reusing the saved result (${ path.basename( file ) }, key ${ k.key.slice( 0, 12 ) }, saved ${ saved.savedOn })` );
		return { ...saved.result, note: `reused the saved result from ${ saved.savedOn }, key ${ k.key.slice( 0, 12 ) }` };
	}
	log( `  defects: running (${ rerun ? 'a rerun was asked for' : saved ? `changed since the saved result: ${ changed( saved.parts, k.parts ).join( ', ' ) || 'schema' }` : 'no saved result' }; key ${ k.key.slice( 0, 12 ) })` );
	const { note, ...result } = await run();
	if ( file && saveable( result ) ) {
		writeSaved( file, k, result );
	} else if ( file ) {
		log( '  defects: not saved, a forced visit timed out' );
	}
	return { ...result, note };
}

// The intake worker's draft-defect stage around `runStage` (lib/intake-run-defects.mjs::runDefectsStage): the job names the
// saved file (`defectsFile`, none for a run with no client folder), the manifest hash, the widths, the entry, the replay
// file and whether a rerun was asked for; the context supplies the census, flag rows and visits the stage reads.
export function defectsStage( { job, census, flags, visits, log, runStage } ) {
	return reuseOrRun( {
		file: job.defectsFile ?? null, rerun: Boolean( job.rerunDefects ) || [ '1', 'true' ].includes( process.env.INTAKE_RERUN_DEFECTS ?? '' ), log,
		inputs: { manifestHash: job.manifestHash, census, flags, visits, widths: job.widths, entry: job.entry, harPath: job.harPath },
		run: () => runStage( { folder: job.folder, entry: job.entry, harPath: job.harPath, census, visits, widths: job.widths, flags, log } ),
	} );
}
