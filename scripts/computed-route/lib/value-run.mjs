// Running the check before a clone (tools/value-check.mjs): the two code sides of a change laid out as checkouts of their own, one propose and
// Fill per surface through the shared pool, and the saved results. lib/fill-diff.mjs reads and compares what they wrote.
//
// The store (SGS_VALUE_CHECK_DIR, else `.value-check/` of the main checkout's route folder, gitignored):
//   records/<client>/  the clone records and draft every side reads (freezeRecords)
//   rows/<client>.json  every difference the clone's own last comparison saved (lib/value-agreed.mjs judges them again)
//   kept/<client>.json  what the clone's own last Fill of each surface wrote (keptValues); --kept Fills it again and compares
//   sides/<id>/        one version of the code with the records laid under sites/, named by the hash of its files
//   steady-reads/<id>/ the draft readings (lib/fill-read-cache.mjs) of one version of the reading code, shared by every side that has it; a kind
//                      of reading whose own code is the same is copied across versions (seedReadings), so a busy machine never times an entrance
//                      twice for a change that does not touch how it is read. Each is taken with the page's dice fixed (lib/value-steady.mjs)
//   kept-reads/<pid>/  the clone's own draft readings, copied for one --kept run and deleted when it ends (cloneReadings)
//   values/<key>/      what Fill wrote per surface, keyed by the code Fill can run, the records and the framework database
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { savedRows } from './value-agreed.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sha } from './foundation-plan.mjs';
import { mainCheckout, prefixOf, sharedReadsDir } from './fill-read-cache.mjs';
import { fillValues, tokensOf } from './fill-diff.mjs';
import { savedCount } from './value-count.mjs';
import { frameworkDbPath } from './framework-db.mjs';
import { readerCode, READ_ROOTS } from './fill-read-reach.mjs';
import { pidAlive, tryTake } from './process-lock.mjs';
import { readTargets, recordSites } from './site-targets.mjs';
import { hostSurfaceKey } from './fill-host-paint.mjs';
import { hostsFirst, fillGate } from './site-run-order.mjs';
import { filesUnder } from './route-sweep.mjs';
import { workerPool } from './worker-pool.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
export const REPO = path.resolve( ROUTE, '..', '..' );
export const WORKER = path.join( ROUTE, 'tools', 'value-check-worker.mjs' );
const ROUTE_IN = 'scripts/computed-route';
const readJson = ( file, fallback = null ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : fallback );
const fileSha = ( file ) => ( fs.existsSync( file ) ? sha( fs.readFileSync( file ) ) : 'none' );

export const storeDir = ( set = process.env.SGS_VALUE_CHECK_DIR ) => ( set ? path.resolve( set ) : path.join( mainCheckout( REPO ), 'scripts', 'computed-route', '.value-check' ) );

// ---------------------------------------------------------------- records
// The theme snapshot and every other data file in the client's own folder (its map of draft placeholders to site details, its stand-in pictures): the skeleton and Fill read them there.
export function copyClientData( src, dest ) {
	fs.readdirSync( src, { withFileTypes: true } ).filter( ( f ) => f.isFile() && f.name.endsWith( '.json' ) ).forEach( ( f ) => fs.copyFileSync( path.join( src, f.name ), path.join( dest, f.name ) ) );
}

// Copies one client's records out of the checkout that ran its clone: the build folder without its run folders, the draft, the snapshot and the data files beside it.
export function freezeRecords( { store, client, from } ) {
	const src = path.join( from, 'sites', client );
	const dest = path.join( store, 'records', client );
	if ( ! fs.existsSync( path.join( src, 'build', 'surfaces.json' ) ) ) {
		throw new Error( `${ src } holds no build/surfaces.json: name the checkout that ran the clone` );
	}
	fs.rmSync( dest, { recursive: true, force: true } );
	const qa = path.join( src, 'build', 'qa' );
	fs.cpSync( path.join( src, 'build' ), path.join( dest, 'build' ), { recursive: true, filter: ( f ) => f !== qa } );
	const register = path.join( qa, 'divergences.json' );
	if ( fs.existsSync( register ) ) {
		fs.mkdirSync( path.join( dest, 'build', 'qa' ), { recursive: true } );
		fs.copyFileSync( register, path.join( dest, 'build', 'qa', 'divergences.json' ) );
	}
	fs.cpSync( path.join( src, 'handoff' ), path.join( dest, 'handoff' ), { recursive: true } );
	copyClientData( src, dest );
	fs.writeFileSync( path.join( dest, 'SITES.json' ), JSON.stringify( sitesOf( { from, src } ), null, '\t' ) );
	const files = filesUnder( dest ).sort();
	const hash = sha( files.map( ( f ) => `${ f }:${ fileSha( path.join( dest, f ) ) }` ).join( '\n' ) );
	const commit = git( from, [ 'rev-parse', 'HEAD' ] ).trim();
	const rows = savedRows( path.join( qa, 'parity', 'out' ) );
	fs.mkdirSync( path.join( store, 'kept' ), { recursive: true } );
	const kept = keptValues( src, readJson( path.join( qa, 'divergences.json' ), [] ) );
	fs.writeFileSync( path.join( store, 'kept', `${ client }.json` ), JSON.stringify( kept ) );
	fs.writeFileSync( path.join( store, 'kept', `${ client }.counts.json` ), JSON.stringify( Object.fromEntries( Object.entries( kept ).map( ( [ surface, k ] ) => [ surface, k.counted ] ) ) ) );
	fs.mkdirSync( path.join( store, 'rows' ), { recursive: true } );
	fs.writeFileSync( path.join( store, 'rows', `${ client }.json` ), JSON.stringify( rows ) );
	fs.writeFileSync( path.join( dest, 'FROZEN.json' ), `${ JSON.stringify( { from: src, commit, on: new Date().toISOString(), files: files.length, hash }, null, '\t' ) }\n` );
	return { files: files.length, hash, commit, rows: rows.length };
}

// { '<surface>': { run, counted: savedCount(), values: fillValues() } } of the clone's own last Fill of each surface, its records under `src` (sites/<client> of its checkout).
export function keptValues( src, agreed ) {
	const root = path.join( src, 'build', 'qa', 'fill' );
	const out = {};
	for ( const surface of fs.existsSync( root ) ? fs.readdirSync( root ) : [] ) {
		const run = fs.readdirSync( path.join( root, surface ) ).filter( ( d ) => fs.existsSync( path.join( root, surface, d, 'filled.tree.json' ) ) ).sort().at( -1 );
		if ( run ) {
			out[ surface ] = { run, counted: savedCount( readJson( path.join( root, surface, run, 'filled.tree.json' ) ) ), values: valuesOf( { out: path.join( root, surface, run ), src, surface, agreed } ).values };
		}
	}
	return out;
}
// How many values the clone's own last Fill saved: { last: { '<client>/<surface>': count }, older: [ the clients whose change starts from code older than their clone,
// which no such count speaks for ] }. pairs: [ { client, before: side } ].
export function lastCounts( { store, repo, frozen, pairs } ) {
	const older = pairs.filter( ( { client, before } ) => spawnSync( 'git', [ '-C', repo, 'merge-base', '--is-ancestor', frozen[ client ].commit, before.sha ] ).status ).map( ( p ) => p.client );
	const last = {};
	for ( const { client } of pairs.filter( ( p ) => ! older.includes( p.client ) ) ) {
		const counts = readJson( path.join( store, 'kept', `${ client }.counts.json` ) );
		if ( ! counts ) {
			throw new Error( `the frozen records of ${ client } hold no count of what its clone saved: run --freeze ${ client }:<checkout that ran its clone> again` );
		}
		Object.entries( counts ).forEach( ( [ surface, n ] ) => ( last[ `${ client }/${ surface }` ] = n ) );
	}
	return { last, older };
}

// What an endless animation was moving when a surface's draft was read (lib/fill-read-collect.mjs marks it), from the reading its last Fill used in `reads`:
// [ [ number of the draft element, slot, property ] ].
export function movingIn( reads ) {
	const saved = ( reads && fs.existsSync( reads ) ? fs.readdirSync( reads ) : [] ).filter( ( f ) => f.startsWith( prefixOf( 'draft-read' ) ) && f.endsWith( '.json' ) ).map( ( f ) => path.join( reads, f ) );
	const last = saved.sort( ( a, b ) => fs.statSync( a ).mtimeMs - fs.statSync( b ).mtimeMs ).at( -1 );
	const out = new Set();
	for ( const width of Object.values( last ? readJson( last ).result.widths : {} ) ) {
		for ( const [ at, snap ] of Object.entries( width ) ) {
			const [ , index, slot ] = /^(\d+):?([\s\S]*)$/.exec( at ) ?? [];
			index && ( snap?.moving ?? [] ).forEach( ( property ) => out.add( JSON.stringify( [ index, slot, property ] ) ) );
		}
	}
	return [ ...out ].map( ( m ) => JSON.parse( m ) );
}

// One Fill's output folder as the record two runs are compared by, with the run it was read from. src: the client's folder; reads: the folder of the draft readings it used; stopped: Fill's refusal.
export function valuesOf( { out, src, surface, agreed, reads = null, stopped = null } ) {
	const report = readJson( path.join( out, 'fill-report.json' ), {} );
	const run = {
		tree: readJson( path.join( out, 'filled.tree.json' ) ), report, origin: readJson( path.join( src, 'build', `${ surface }.origin.json` ), {} ),
		siteOptions: readJson( path.join( out, 'site-options.json' ) ), stopped, agreed: agreed.filter( ( e ) => 'fill' === e.by && surface === e.scope ),
		tokens: tokensOf( readJson( path.join( src, 'theme-snapshot.json' ), {} ), report.snapshotPatch ), moving: movingIn( reads ),
	};
	return { run, values: fillValues( run ) };
}

// The site the clone's last run built, and which site it copies, by name alone: { site, sites: { site: { mirrorOf, scratchOf } } }. A picture's media id and
// a menu are found under the copied site's name (lib/cache.mjs::paintSite), and the names of scratch sites are kept only on the machine that made them.
export function sitesOf( { from, src, targets = readTargets( { repo: from } ) } ) {
	const runs = path.join( src, 'build', 'qa', 'site-run' );
	const last = ( fs.existsSync( runs ) ? fs.readdirSync( runs ) : [] ).filter( ( d ) => fs.existsSync( path.join( runs, d, 'run.json' ) ) ).sort().at( -1 );
	const site = last && readJson( path.join( runs, last, 'run.json' ) ).site;
	if ( ! site || ! Object.hasOwn( targets, site ) ) {
		throw new Error( `${ site ? `${ site }, the site ${ src } was last cloned to, is in neither calibration-targets file of ${ from }` : `${ runs } holds no run` }: a Fill of these records would find no picture` );
	}
	const named = recordSites( site, targets ).filter( ( s ) => Object.hasOwn( targets, s ) );
	return { site, sites: Object.fromEntries( named.map( ( s ) => [ s, Object.fromEntries( [ 'mirrorOf', 'scratchOf' ].filter( ( k ) => targets[ s ][ k ] ).map( ( k ) => [ k, targets[ s ][ k ] ] ) ) ] ) ) };
}
// The scratch sites of every client's records, written beside a side's committed targets.
function layTargets( { store, clients, route } ) {
	const committed = readTargets( { repo: path.resolve( route, '..', '..' ), local: false } );
	const sites = Object.assign( {}, ...clients.map( ( c ) => readJson( path.join( store, 'records', c, 'SITES.json' ) ).sites ) );
	fs.writeFileSync( path.join( route, 'calibration-targets.local.json' ), JSON.stringify( Object.fromEntries( Object.entries( sites ).filter( ( [ s ] ) => ! Object.hasOwn( committed, s ) ) ), null, '\t' ) );
}

export function recordsOf( store ) {
	const dir = path.join( store, 'records' );
	return Object.fromEntries( ( fs.existsSync( dir ) ? fs.readdirSync( dir ) : [] ).sort().map( ( c ) => [ c, readJson( path.join( dir, c, 'FROZEN.json' ) ) ] ).filter( ( [ , f ] ) => f ) );
}

// Every surface of a client's records: { keys (those a Fill reads, hosts first), hostOf, unread: [ { key, why } ] }.
export function surfacesOf( store, client ) {
	const build = path.join( store, 'records', client, 'build' );
	const surfaces = readJson( path.join( build, 'surfaces.json' ), {} );
	const skeletons = readJson( path.join( build, 'intake', 'intake.json' ), {} ).skeletons ?? {};
	const facts = readJson( path.join( build, 'intake', 'facts.json' ), {} );
	const hostOf = ( key ) => hostSurfaceKey( { surfaces, skeletons, facts, key } );
	const unread = [];
	const keys = Object.keys( surfaces ).filter( ( key ) => {
		const why = surfaces[ key ].noDraft ? 'the draft has no page for it' : ! fs.existsSync( path.join( build, 'skeleton', `${ key }.inventory.json` ) ) ? 'it has no draft reading of its own (built from another surface\'s shell)' : null;
		why && unread.push( { key: `${ client }/${ key }`, why } );
		return ! why;
	} );
	return { keys: hostsFirst( keys, hostOf ), hostOf, unread };
}

// ---------------------------------------------------------------- one side of a change
// The folders a side is laid out from. The handoff schemas are what intake checks a draft's own animation and surface records against (lib/handoff.mjs::MASTER_SCHEMAS).
export const CODE = [ 'scripts', 'plugins/sgs-blocks', 'theme', '.claude/claude-design-handoff/handoff-schema' ];
// Tests and Markdown shape nothing Fill writes.
export const isCode = ( f ) => ! /(^|\/)(computed-route|parity)\/tests\/|\.md$|\/__pycache__\/|\/node_modules\//.test( f );
export const git = ( repo, args, opts = {} ) => {
	const r = spawnSync( 'git', [ '-C', repo, ...args ], { encoding: 'utf8', maxBuffer: 1 << 28, ...opts } );
	if ( r.status ) {
		throw new Error( `git ${ args.slice( 0, 3 ).join( ' ' ) }: ${ String( r.stderr ).trim().slice( 0, 300 ) }` );
	}
	return r.stdout;
};

// The files of one version of the code: { sha, files: { path: content id }, overlay: [ paths taken from the working folder ] }. ref null: the working folder.
export function codeFiles( repo, ref ) {
	const at = git( repo, [ 'rev-parse', '--verify', `${ ref ?? 'HEAD' }^{commit}` ] ).trim();
	const files = {};
	for ( const line of git( repo, [ 'ls-tree', '-r', '-z', at, '--', ...CODE ] ).split( '\0' ).filter( Boolean ) ) {
		const [ head, file ] = line.split( '\t' );
		isCode( file ) && ( files[ file ] = head.split( ' ' )[ 2 ] );
	}
	const overlay = [];
	if ( null === ref ) {
		const changed = [ ...git( repo, [ 'diff', '--name-only', '-z', 'HEAD', '--', ...CODE ] ).split( '\0' ), ...git( repo, [ 'ls-files', '-o', '--exclude-standard', '-z', '--', ...CODE ] ).split( '\0' ) ].filter( ( f ) => f && isCode( f ) );
		for ( const f of changed ) {
			if ( fs.existsSync( path.join( repo, f ) ) ) {
				files[ f ] = `working:${ fileSha( path.join( repo, f ) ) }`;
				overlay.push( f );
			} else {
				delete files[ f ];
			}
		}
	}
	return { sha: at, files, overlay };
}

// The entry points a propose and a Fill start from (readerCode's shape).
export const ROOTS = [ [ 'fill.mjs', [ 'fillSurface' ] ], [ 'skeleton.mjs', [ 'proposeSurface' ] ], [ 'site-run.mjs', [ 'surfaceReach' ] ], [ 'lib/draft.mjs', [ 'serveDraft', 'assertDraftPage' ] ] ];
// What a propose and a Fill can run or read of a side's code, one hash: the declarations reached from their entry points and the statements outside every
// declaration (readerCode), and by content every file that is no route module (its data, the blocks plugin, the theme, the
// look builder) and every script that code loads by its name (createRequire, a command it starts), with the scripts those name in turn. `kinds` is the same hash for each kind of draft reading, `reads` one of them all: each has its own folder of saved readings.
export function fillCode( { files, route, readRoots = READ_ROOTS } ) {
	const repo = path.resolve( route, '..', '..' );
	const isScript = ( f ) => /^scripts\/.*\.[mc]?js$/.test( f );
	const loadedBy = ( { modules, written } ) => {
		const loaded = new Set();
		const queue = [ ...written ];
		for ( const name of queue ) {
			for ( const f of Object.keys( files ).filter( ( x ) => isScript( x ) && path.posix.basename( x ) === name && ! modules[ x ] && ! loaded.has( x ) ) ) {
				loaded.add( f );
				queue.push( ...[ ...fs.readFileSync( path.join( repo, f ), 'utf8' ).matchAll( /['"`/]([\w.-]+\.[mc]?js)['"`]/g ) ].map( ( m ) => m[ 1 ] ) );
			}
		}
		return [ ...loaded ].sort();
	};
	const idsOf = ( list ) => list.map( ( f ) => `${ f }:${ files[ f ] }` ).sort();
	const code = readerCode( ROOTS, { route, parts: true } );
	const loaded = loadedBy( code );
	const data = idsOf( Object.keys( files ).filter( ( f ) => ! isScript( f ) ).concat( loaded ) );
	const kinds = Object.fromEntries( Object.entries( readRoots ).map( ( [ kind, roots ] ) => [ kind, readerCode( roots, { route, parts: true } ) ] ).map( ( [ kind, r ] ) => [ kind, sha( JSON.stringify( [ r.hash, idsOf( loadedBy( r ) ) ] ) ).slice( 0, 12 ) ] ) );
	return { hash: sha( JSON.stringify( [ code.hash, data ] ) ).slice( 0, 16 ), modules: Object.keys( code.modules ), loaded, kinds, reads: sha( JSON.stringify( kinds ) ).slice( 0, 12 ) };
}

// Copies into one version's folder of a surface's readings those another version holds of a kind both read with the same code. Returns whether the folder then holds one.
export function seedReadings( { store, code, client, surface } ) {
	const root = path.join( store, 'steady-reads' );
	const mine = path.join( root, code.reads, client, surface );
	const json = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir ).filter( ( f ) => f.endsWith( '.json' ) ) : [] );
	fs.mkdirSync( path.join( root, code.reads ), { recursive: true } );
	fs.writeFileSync( path.join( root, code.reads, `KINDS.${ process.pid }.tmp` ), JSON.stringify( code.kinds ) );
	fs.renameSync( path.join( root, code.reads, `KINDS.${ process.pid }.tmp` ), path.join( root, code.reads, 'KINDS.json' ) );
	for ( const other of fs.readdirSync( root ).filter( ( d ) => d !== code.reads ) ) {
		const kinds = readJson( path.join( root, other, 'KINDS.json' ), {} );
		const same = Object.keys( code.kinds ).filter( ( k ) => code.kinds[ k ] === kinds[ k ] ).map( prefixOf );
		const from = path.join( root, other, client, surface );
		for ( const f of json( from ).filter( ( x ) => same.some( ( p ) => x.startsWith( p ) ) && ! fs.existsSync( path.join( mine, x ) ) ) ) {
			fs.mkdirSync( mine, { recursive: true } );
			const tmp = path.join( mine, `${ f }.${ process.pid }.tmp` );
			fs.copyFileSync( path.join( from, f ), tmp );
			fs.renameSync( tmp, path.join( mine, f ) );
		}
	}
	return json( mine ).length > 0;
}

// The draft readings a clone's own last Fill of a surface used, for a Fill that must write what that one wrote: an entrance timed again, or a draft that draws
// at random, reads differently each time. That Fill saved or touched each one after its run began (`run`, the run folder's name), so an older one is another
// run's. Copies them under `to`, as nothing here may write where a clone reads. Returns their names.
export function cloneReadings( { from = sharedReadsDir( REPO ), to, client, surface, run } ) {
	const since = Date.parse( `${ String( run ).replace( /T(\d\d)-(\d\d)-(\d\d).*$/, 'T$1:$2:$3' ) }Z` );
	const [ theirs, mine ] = [ from, to ].map( ( root ) => path.join( root, client, surface ) );
	const used = ( fs.existsSync( theirs ) ? fs.readdirSync( theirs ) : [] ).filter( ( f ) => f.endsWith( '.json' ) && fs.statSync( path.join( theirs, f ) ).mtimeMs >= since );
	fs.mkdirSync( mine, { recursive: true } );
	for ( const f of used ) {
		const { atime, mtime } = fs.statSync( path.join( theirs, f ) );
		fs.copyFileSync( path.join( theirs, f ), path.join( mine, f ) );
		fs.utimesSync( path.join( mine, f ), atime, mtime );
	}
	return used.sort();
}

// A side whose Fills use the clone's own readings and nothing else's; its results are kept apart from those of a side that read for itself. runOf: ( client, surface ) => the run folder's name.
export function keptSide( { store, side, runOf, from, pid = process.pid } ) {
	const root = path.join( store, 'kept-reads' );
	const reads = path.join( root, String( pid ) );
	( fs.existsSync( root ) ? fs.readdirSync( root ) : [] ).filter( ( p ) => ! pidAlive( Number( p ) ) ).forEach( ( p ) => fs.rmSync( path.join( root, p ), { recursive: true, force: true } ) );
	return { ...side, variant: `${ side.variant }-kept`, reads, seed: ( { client, surface } ) => cloneReadings( { from, to: reads, client, surface, run: runOf( client, surface ) } ).length > 0 };
}

// The checks at work on a side, one file each named after its process, kept beside the side's folder.
const holders = ( root, id ) => ( fs.existsSync( path.join( root, `${ id }.held` ) ) ? fs.readdirSync( path.join( root, `${ id }.held` ) ).filter( ( pid ) => pidAlive( Number( pid ) ) ) : [] );
export function holdSide( store, id, pid = process.pid ) {
	const dir = path.join( store, 'sides', `${ id }.held` );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, String( pid ) ), '' );
}

// One check at a time lays a side out; another that needs it waits. Returns the release.
export function takeTurn( root, name ) {
	let lock = null;
	while ( ! ( lock = tryTake( root, name, { label: 'value-check', pid: process.pid } ) ) ) {
		Atomics.wait( new Int32Array( new SharedArrayBuffer( 4 ) ), 0, 0, 500 );
	}
	return () => fs.rmSync( lock, { recursive: true, force: true } );
}

// A side's folder, made once: the code files, node_modules, and the records under sites/. Returns { dir, id, code, files, sha, overlay, db, variant }.
// db: the framework database its Fill reads. reread: its own intake reads each draft again in place of the frozen readings (a folder of its own).
export function makeSide( { repo = REPO, store, ref, db = frameworkDbPath(), reread = false, log = () => {} } ) {
	const { sha: at, files, overlay } = codeFiles( repo, ref );
	const records = recordsOf( store );
	const id = sha( JSON.stringify( [ Object.entries( files ).sort(), Object.entries( records ).map( ( [ c, r ] ) => [ c, r.hash ] ), ...( reread ? [ 'reread', fileSha( db ) ] : [] ) ] ) ).slice( 0, 16 );
	const dir = path.join( store, 'sides', id );
	const done = path.join( dir, 'SIDE.json' );
	holdSide( store, id );
	const release = takeTurn( path.join( store, 'sides' ), `${ id }.turn` );
	if ( ! fs.existsSync( done ) ) {
		const t = Date.now();
		fs.rmSync( dir, { recursive: true, force: true } );
		fs.mkdirSync( dir, { recursive: true } );
		const env = { ...process.env, GIT_INDEX_FILE: path.join( store, 'sides', `${ id }.index` ) };
		git( repo, [ 'read-tree', at ], { env } );
		const over = new Set( overlay );
		git( repo, [ '-c', 'checkout.workers=8', 'checkout-index', '-z', '--stdin', `--prefix=${ dir.replace( /\\/g, '/' ) }/` ], { env, input: Object.keys( files ).filter( ( f ) => ! over.has( f ) ).join( '\0' ) } );
		fs.rmSync( env.GIT_INDEX_FILE, { force: true } );
		for ( const f of overlay ) {
			fs.mkdirSync( path.dirname( path.join( dir, f ) ), { recursive: true } );
			fs.copyFileSync( path.join( repo, f ), path.join( dir, f ) );
		}
		// Real copies: a side is deleted whole, and a link inside it would lead the delete into the checkout.
		fs.cpSync( fs.realpathSync( [ repo, REPO, mainCheckout( REPO ) ].map( ( r ) => path.join( r, ROUTE_IN, 'node_modules' ) ).find( ( d ) => fs.existsSync( d ) ) ), path.join( dir, ROUTE_IN, 'node_modules' ), { recursive: true, dereference: true } );
		for ( const c of Object.keys( records ) ) {
			fs.cpSync( path.join( store, 'records', c ), path.join( dir, 'sites', c ), { recursive: true } );
		}
		layTargets( { store, clients: Object.keys( records ), route: path.join( dir, ROUTE_IN ) } );
		fs.writeFileSync( done, JSON.stringify( { sha: at, ref: ref ?? 'the working folder' } ) );
		log( `laid out ${ ref ?? 'the working folder' } (${ at.slice( 0, 9 ) }${ overlay.length ? ` and ${ overlay.length } changed file(s)` : '' }) in ${ Math.round( ( Date.now() - t ) / 1000 ) }s` );
	}
	fs.utimesSync( done, new Date(), new Date() );
	release();
	return { dir, id, files, sha: at, overlay, db, reread, variant: reread ? `-reread-${ id }` : '', code: fillCode( { files, route: path.join( dir, ROUTE_IN ) } ) };
}

// Each client's draft read again by the side's own intake, then each surface's inventory taken from what intake saved. Returns the surfaces that kept the frozen one.
export async function rereadSide( { store, side, clients, log = () => {}, run = runWorker } ) {
	const mark = ( c ) => path.join( side.dir, `REREAD.${ c }.json` );
	const left = clients.filter( ( c ) => ! fs.existsSync( mark( c ) ) );
	const t = Date.now();
	const runs = await Promise.all( left.map( ( c ) => run( [ 'reread', side.dir, c ], { env: sideEnv( { store, side } ), cwd: side.dir, limitMs: 60 * 60e3 } ) ) );
	runs.forEach( ( r, i ) => r.code || fs.writeFileSync( mark( left[ i ] ), JSON.stringify( JSON.parse( r.out.trim().split( '\n' ).at( -1 ) ).kept ) ) );
	const bad = runs.findIndex( ( r ) => r.code );
	if ( bad >= 0 ) {
		throw new Error( `intake could not read ${ left[ bad ] } again: ${ runs[ bad ].out.trim().slice( -600 ) }` );
	}
	left.length && log( `every draft of ${ left.join( ', ' ) } read again by the side's own intake in ${ Math.round( ( Date.now() - t ) / 1000 ) }s` );
	return clients.flatMap( ( c ) => readJson( mark( c ) ) );
}

const KEEP_SIDES = 6;
// Removes the sides used longest ago, never one that a check still at work holds. A folder something has open is left for a later run:
// it is renamed first, so it goes whole or not at all.
export function pruneSides( store, keep = KEEP_SIDES ) {
	const root = path.join( store, 'sides' );
	const used = ( d ) => fs.statSync( path.join( root, d, 'SIDE.json' ), { throwIfNoEntry: false } )?.mtimeMs;
	const old = fs.readdirSync( root ).map( ( d ) => [ d, used( d ) ] ).filter( ( [ , at ] ) => at ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( keep );
	old.filter( ( [ id ] ) => ! holders( root, id ).length ).forEach( ( [ id ] ) => removeSide( root, id ) );
}
// One side's folder, which another check may be removing at the same moment.
export function removeSide( root, id ) {
	const going = path.join( root, `${ id }.going` );
	try {
		fs.renameSync( path.join( root, id ), going );
		fs.rmSync( going, { recursive: true, force: true } );
		fs.rmSync( path.join( root, `${ id }.held` ), { recursive: true, force: true } );
	} catch ( e ) {
		if ( ! [ 'ENOENT', 'EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY' ].includes( e.code ) ) {
			throw e;
		}
	}
}

export const sideEnv = ( { store, side: { dir, db, code, reads }, env = process.env } ) => {
	const modules = env.SGS_NODE_PATH || path.join( mainCheckout( REPO ), 'plugins', 'sgs-blocks', 'node_modules' );
	const out = { ...env, SGS_NO_SITE: '1', SGS_VALUE_STEADY: '1', SGS_DRAFT_READS_DIR: reads ?? path.join( store, 'steady-reads', code.reads ), ...( reads ? { SGS_VALUE_SAME_READS: '1' } : {} ), SGS_FRAMEWORK_DB: db, SGS_NODE_PATH: modules, NODE_PATH: modules, PYTHONIOENCODING: 'utf-8', SGS_VALUE_SIDE: dir };
	delete out.SGS_LOOK_BUILD;
	return out;
};

export function runWorker( args, { env, cwd, limitMs = 30 * 60e3 } ) {
	return new Promise( ( resolve ) => {
		const child = spawn( process.execPath, [ WORKER, ...args ], { env, cwd, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
		let out = '';
		const take = ( d ) => ( out = ( out + d ).slice( -20000 ) );
		child.stdout.on( 'data', take );
		child.stderr.on( 'data', take );
		const timer = setTimeout( () => {
			take( `\nended after ${ limitMs / 60e3 } minutes` );
			child.kill();
		}, limitMs );
		child.on( 'exit', ( code ) => ( clearTimeout( timer ), resolve( { code, out } ) ) );
	} );
}

// The default look of every block for the named clients, built from the side's own plugin and theme; a side starts from the newest other side's looks and the builder keeps those still current.
export async function prepareSideLooks( { store, side, clients, log = () => {} } ) {
	const markOf = ( c ) => path.join( side.dir, `LOOKS-${ fileSha( side.db ).slice( 0, 8 ) }-${ c }.json` );
	const named = () => clients.flatMap( ( c ) => readJson( markOf( c ) ).missed.map( ( b ) => `${ c }: ${ b }` ) );
	const wanted = clients.filter( ( c ) => ! fs.existsSync( markOf( c ) ) );
	if ( ! wanted.length ) {
		return named();
	}
	const t = Date.now();
	const looks = ( dir ) => path.join( dir, ROUTE_IN, 'site-look' );
	if ( ! fs.existsSync( looks( side.dir ) ) ) {
		const root = path.join( store, 'sides' );
		const usedAt = ( d ) => fs.statSync( path.join( d, 'SIDE.json' ) ).mtimeMs;
		const others = fs.readdirSync( root ).map( ( d ) => path.join( root, d ) ).filter( ( d ) => fs.existsSync( path.join( d, 'SIDE.json' ) ) && fs.readdirSync( d ).some( ( f ) => /^LOOKS/.test( f ) ) ).sort( ( a, b ) => usedAt( b ) - usedAt( a ) );
		const seed = others[ 0 ] ? looks( others[ 0 ] ) : [ REPO, mainCheckout( REPO ) ].map( looks ).find( ( d ) => fs.existsSync( d ) );
		seed && fs.cpSync( seed, looks( side.dir ), { recursive: true } );
	}
	const results = await Promise.all( wanted.map( ( c ) => runWorker( [ 'looks', side.dir, c ], { env: sideEnv( { store, side } ), cwd: side.dir } ) ) );
	const bad = results.findIndex( ( r ) => r.code );
	if ( bad >= 0 ) {
		throw new Error( `the default looks of ${ wanted[ bad ] } could not be built: ${ results[ bad ].out.trim().slice( -600 ) }` );
	}
	results.forEach( ( r, i ) => fs.writeFileSync( markOf( wanted[ i ] ), JSON.stringify( { missed: JSON.parse( r.out.trim().split( '\n' ).at( -1 ) ).missed } ) ) );
	const missed = named();
	log( `default looks of ${ wanted.join( ', ' ) } ready in ${ Math.round( ( Date.now() - t ) / 1000 ) }s${ missed.length ? `; none built for ${ missed.join( ', ' ) }` : '' }` );
	return missed;
}

// ---------------------------------------------------------------- the saved results
// How this check reads a Fill, one hash: a result saved by another reading is never compared.
const readerTag = () => readerCode( [ [ 'lib/fill-diff.mjs', [ 'fillValues', 'plantedFault', 'tokensOf' ] ], [ 'tools/value-check-worker.mjs', [ 'fill' ] ] ], { route: ROUTE } ).hash.slice( 0, 8 );
export const valuesDir = ( { store, code, records, db } ) => path.join( store, 'values', `${ code }-${ sha( JSON.stringify( [ records, db ] ) ).slice( 0, 12 ) }` );

// Fills the named surfaces of each side that hold no saved result, all through one pool. sides: [ { name, side, clients (left out: every one) } ]; items: { client: [ surface ] }.
// Returns { results: { <side name>: { '<client>/<surface>': record } }, stats }; a record is { ok, values: fillValues(), planted, ms, reads }, { ok, refused: words }
// for a surface Fill refuses before writing anything, or { ok: false, error }.
// Whether a Fill's result rests on a reading of the draft that did not arrive: its fonts or its page, or a part reading Fill went on without (`unread`).
export const missedReading = ( r ) => Boolean( r?.ok ? r.unread?.length : /did not load (in|after) /.test( r?.error ?? '' ) );
// The kinds of draft reading a Fill took for itself, from what it said of each.
export const readAfresh = ( r ) => ( r?.reads ?? [] ).map( ( l ) => /^(.+?): read fresh/.exec( l )?.[ 1 ] ).filter( Boolean );
// Whether a saved result is an answer: a Fill that failed, was stopped half way or went on without a reading is run again.
export const settled = ( r ) => Boolean( r?.ok ) && ! missedReading( r );

export async function fillSides( { store, sides, items, jobs = null, fresh = false, log = () => {}, run = runWorker } ) {
	const tag = readerTag();
	const dbs = Object.fromEntries( [ ...new Set( sides.map( ( s ) => s.side.db ) ) ].map( ( d ) => [ d, fileSha( d ) ] ) );
	const itemsOf = ( clients ) => Object.entries( items ).filter( ( [ c ] ) => ! clients || clients.includes( c ) );
	const frozen = recordsOf( store );
	const todo = [];
	const gates = new Map();
	const fileOf = ( side, client, surface ) => path.join( valuesDir( { store, code: `${ side.code.hash }-${ tag }${ side.variant }`, records: frozen[ client ].hash, db: dbs[ side.db ] } ), client, `${ surface }.json` );
	const queued = new Set();
	for ( const { side, clients } of sides ) {
		for ( const [ client, wanted ] of itemsOf( clients ) ) {
			const { keys, hostOf } = surfacesOf( store, client );
			const need = keys.filter( ( k ) => wanted.includes( k ) && ( fresh || ! settled( readJson( fileOf( side, client, k ) ) ) ) );
			// A panel reads what its host's Fill saved in the side's folder.
			const hostSaved = ( h ) => fs.existsSync( path.join( side.dir, 'sites', client, 'build', 'qa', 'fill', h ) );
			const all = hostsFirst( [ ...new Set( [ ...need, ...need.map( hostOf ).filter( ( h ) => h && ! hostSaved( h ) ) ] ) ], hostOf );
			const gate = fillGate( all );
			for ( const k of all ) {
				const file = fileOf( side, client, k );
				if ( ! queued.has( file ) ) {
					queued.add( file );
					gates.set( file, { gate, host: hostOf( k ), key: k } );
					todo.push( { side, client, surface: k, file, first: all.some( ( x ) => k === hostOf( x ) ) } );
				}
			}
		}
	}
	todo.sort( ( a, b ) => Number( b.first ) - Number( a.first ) );
	const stats = { filled: todo.length, reused: 0, most: 0 };
	let ended = 0;
	// The other side's Fill of a surface whose draft has no saved reading waits for the first one's, and takes its readings.
	const turns = new Map();
	const inTurn = async ( it, go ) => {
		const key = `${ it.client }/${ it.surface }`;
		const first = turns.get( key );
		const seed = () => ( it.side.seed ?? ( ( at ) => seedReadings( { store, code: it.side.code, ...at } ) ) )( { client: it.client, surface: it.surface } );
		if ( first ) {
			seed() || ( await first, seed() );
			return go();
		}
		let over;
		turns.set( key, new Promise( ( r ) => ( over = r ) ) );
		try {
			seed();
			return await go();
		} finally {
			over();
		}
	};
	if ( todo.length ) {
		await workerPool( todo, ( it ) => inTurn( it, async () => {
			const { gate, host, key } = gates.get( it.file );
			host && await gate.wait( host );
			const t = Date.now();
			fs.mkdirSync( path.dirname( it.file ), { recursive: true } );
			// A reading that did not arrive is tried once more: none of it was saved, so the second Fill reads it again.
			for ( let turn = 1; turn <= 2; turn++ ) {
				const file = `${ it.file }.tmp`;
				fs.rmSync( file, { force: true } );
				const r = await run( [ 'fill', it.side.dir, it.client, it.surface, it.file ], { env: sideEnv( { store, side: it.side } ), cwd: it.side.dir } );
				if ( fs.existsSync( file ) ) {
					fs.renameSync( file, it.file );
				} else {
					fs.writeFileSync( it.file, JSON.stringify( { ok: false, error: r.out.trim().slice( -1500 ) || `ended with code ${ r.code } and no words` } ) );
				}
				if ( ! missedReading( readJson( it.file ) ) ) {
					break;
				}
				1 === turn && log( `${ it.client }/${ it.surface }: a reading of its draft did not arrive, so it is Filled once more` );
			}
			gate.done( key );
			log( `${ ++ended }/${ todo.length } ${ it.client }/${ it.surface } ${ Math.round( ( Date.now() - t ) / 1000 ) }s` );
		} ), { jobs, grew: ( n ) => ( stats.most = Math.max( stats.most, n ) ), failed: ( it, e ) => {
			gates.get( it.file ).gate.done( it.surface );
			fs.writeFileSync( it.file, JSON.stringify( { ok: false, error: String( e.stack || e ) } ) );
		} } );
	}
	const out = {};
	for ( const { name, side, clients } of sides ) {
		out[ name ] ??= {};
		const mine = Object.fromEntries( itemsOf( clients ).flatMap( ( [ client, wanted ] ) => wanted.map( ( k ) => [ `${ client }/${ k }`, readJson( fileOf( side, client, k ) ) ?? { ok: false, error: 'no result was saved' } ] ) ) );
		Object.assign( out[ name ], mine );
		stats.reused += Object.keys( mine ).length;
	}
	// A failed Fill, or one that went on without a reading, is never kept as a baseline: the next run tries it again.
	for ( const { side, clients } of sides ) {
		for ( const [ client, wanted ] of itemsOf( clients ) ) {
			wanted.map( ( k ) => fileOf( side, client, k ) ).filter( ( f ) => fs.existsSync( f ) && ! settled( readJson( f ) ) ).forEach( ( f ) => fs.rmSync( f ) );
		}
	}
	stats.reused -= todo.length;
	return { results: out, stats };
}

export const routeOf = ( dir ) => path.join( dir, ROUTE_IN );
export const importFrom = ( dir, file ) => import( pathToFileURL( path.join( routeOf( dir ), file ) ).href );
