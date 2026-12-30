// Running the check before a clone (tools/value-check.mjs): the two code sides of a change laid out as checkouts of their own, one propose and
// Fill per surface through the shared pool, and the saved results. lib/fill-diff.mjs reads and compares what they wrote.
//
// The store (SGS_VALUE_CHECK_DIR, else `.value-check/` of the main checkout's route folder, gitignored):
//   records/<client>/  the clone records and draft every side reads (freezeRecords)
//   sides/<id>/        one version of the code with the records laid under sites/, named by the hash of its files
//   reads/             the draft readings (lib/fill-read-cache.mjs), shared by every side: a reading taken by other reading code is never reused
//   values/<key>/      what Fill wrote per surface, keyed by the code Fill can run, the records and the framework database
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sha } from './foundation-plan.mjs';
import { mainCheckout } from './fill-read-cache.mjs';
import { readerCode } from './fill-read-reach.mjs';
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
// The framework database Fill reads (lib/db.mjs reads the same variable).
export const frameworkDb = () => process.env.SGS_FRAMEWORK_DB || path.join( os.homedir(), '.claude', 'skills', 'sgs-wp-engine', 'sgs-framework.db' );

// ---------------------------------------------------------------- records
// Copies one client's records out of the checkout that ran its clone: the build folder without its run folders, the draft, the snapshot.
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
	fs.copyFileSync( path.join( src, 'theme-snapshot.json' ), path.join( dest, 'theme-snapshot.json' ) );
	const files = filesUnder( dest ).sort();
	const hash = sha( files.map( ( f ) => `${ f }:${ fileSha( path.join( dest, f ) ) }` ).join( '\n' ) );
	fs.writeFileSync( path.join( dest, 'FROZEN.json' ), `${ JSON.stringify( { from: src, on: new Date().toISOString(), files: files.length, hash }, null, '\t' ) }\n` );
	return { files: files.length, hash };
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
const CODE = [ 'scripts', 'plugins/sgs-blocks', 'theme' ];
// Tests and Markdown shape nothing Fill writes.
export const isCode = ( f ) => ! /(^|\/)(computed-route|parity)\/tests\/|\.md$|\/__pycache__\/|\/node_modules\//.test( f );
const git = ( repo, args, opts = {} ) => {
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

const ROOTS = [ [ 'fill.mjs', [ 'fillSurface' ] ], [ 'skeleton.mjs', [ 'proposeSurface' ] ], [ 'site-run.mjs', [ 'surfaceReach' ] ], [ 'lib/draft.mjs', [ 'serveDraft', 'assertDraftPage' ] ] ];
// What a propose and a Fill can run or read of a side's code, one hash: the declarations reached from their entry points (readerCode), and by content
// every file that is no route module (its data, the blocks plugin, the theme, the look builder).
export function fillCode( { files, route } ) {
	const code = readerCode( ROOTS, { route } );
	const data = Object.entries( files ).filter( ( [ f ] ) => ! /^scripts\/.*\.m?js$/.test( f ) ).map( ( [ f, id ] ) => `${ f }:${ id }` ).sort();
	return { hash: sha( JSON.stringify( [ code.hash, data ] ) ).slice( 0, 16 ), modules: Object.keys( code.modules ) };
}

// A side's folder, made once: the code files, node_modules, and the records under sites/. Returns { dir, id, code, files }.
export function makeSide( { repo = REPO, store, ref, log = () => {} } ) {
	const { sha: at, files, overlay } = codeFiles( repo, ref );
	const records = recordsOf( store );
	const id = sha( JSON.stringify( [ Object.entries( files ).sort(), Object.entries( records ).map( ( [ c, r ] ) => [ c, r.hash ] ) ] ) ).slice( 0, 16 );
	const dir = path.join( store, 'sides', id );
	const done = path.join( dir, 'SIDE.json' );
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
		fs.writeFileSync( done, JSON.stringify( { sha: at, ref: ref ?? 'the working folder' } ) );
		log( `laid out ${ ref ?? 'the working folder' } (${ at.slice( 0, 9 ) }${ overlay.length ? ` and ${ overlay.length } changed file(s)` : '' }) in ${ Math.round( ( Date.now() - t ) / 1000 ) }s` );
	}
	fs.utimesSync( done, new Date(), new Date() );
	return { dir, id, files, code: fillCode( { files, route: path.join( dir, ROUTE_IN ) } ) };
}

// What a run of this check cannot show, each with its reason: what the changed files reach beyond Fill, and what stands for every change.
export function unseenOf( { before, after, unread = [], only = null } ) {
	const changed = [ ...new Set( [ ...Object.keys( before.files ), ...Object.keys( after.files ) ] ) ].filter( ( f ) => before.files[ f ] !== after.files[ f ] ).sort();
	const reached = new Set( [ ...before.code.modules, ...after.code.modules ] );
	const list = ( files ) => `${ files.slice( 0, 12 ).join( ', ' ) }${ files.length > 12 ? ` and ${ files.length - 12 } more` : '' }`;
	const beyond = changed.filter( ( f ) => /^scripts\/.*\.m?js$/.test( f ) && ! reached.has( f ) );
	const drawn = changed.filter( ( f ) => /^(plugins\/sgs-blocks|theme)\//.test( f ) );
	return [
		beyond.length && { what: `${ beyond.length } changed file(s) no propose or Fill runs (${ list( beyond ) })`, why: 'they act in intake, the site build, Solve, Apply, its last pass or a check: run the pages step, or intake for a change to how a draft is first read' },
		drawn.length && { what: `what ${ drawn.length } changed plugin or theme file(s) draw (${ list( drawn ) })`, why: 'only the settings Fill writes are compared, never the page a block prints: scripts/render-check compares that' },
		{ what: 'the site build, Solve, Apply and its last pass', why: 'they need a site: the pages step runs them for the surfaces named above' },
		{ what: 'how intake reads a draft, and the framework database', why: 'both sides use the same frozen records and the same database' },
		unread.length && { what: `${ unread.length } surface(s) with nothing to Fill (${ list( unread.map( ( u ) => u.key ) ) })`, why: [ ...new Set( unread.map( ( u ) => u.why ) ) ].join( '; ' ) },
		only && { what: 'every surface not named in --only', why: `only ${ only } surface(s) were asked for` },
	].filter( Boolean );
}

const KEEP_SIDES = 4;
// Removes the sides used longest ago, never one of `inUse`.
export function pruneSides( store, inUse, keep = KEEP_SIDES ) {
	const root = path.join( store, 'sides' );
	const old = fs.readdirSync( root ).filter( ( d ) => fs.existsSync( path.join( root, d, 'SIDE.json' ) ) ).map( ( d ) => [ d, fs.statSync( path.join( root, d, 'SIDE.json' ) ).mtimeMs ] ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( keep );
	old.filter( ( [ d ] ) => ! inUse.includes( d ) ).forEach( ( [ d ] ) => fs.rmSync( path.join( root, d ), { recursive: true, force: true } ) );
}

export const sideEnv = ( { store, dir, env = process.env } ) => {
	const modules = env.SGS_NODE_PATH || path.join( mainCheckout( REPO ), 'plugins', 'sgs-blocks', 'node_modules' );
	const out = { ...env, SGS_NO_SITE: '1', SGS_DRAFT_READS_DIR: path.join( store, 'reads' ), SGS_FRAMEWORK_DB: frameworkDb(), SGS_NODE_PATH: modules, NODE_PATH: modules, PYTHONIOENCODING: 'utf-8', SGS_VALUE_SIDE: dir };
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

// The default look of every block, built from the side's own plugin and theme; a side starts from the newest other side's looks and the builder keeps those still current.
export async function prepareSideLooks( { store, side, clients, log = () => {} } ) {
	const mark = path.join( side.dir, 'LOOKS.json' );
	if ( fs.existsSync( mark ) ) {
		return readJson( mark ).missed;
	}
	const t = Date.now();
	const looks = ( dir ) => path.join( dir, ROUTE_IN, 'site-look' );
	const root = path.join( store, 'sides' );
	const others = fs.readdirSync( root ).map( ( d ) => path.join( root, d ) ).filter( ( d ) => fs.existsSync( path.join( d, 'LOOKS.json' ) ) ).sort( ( a, b ) => fs.statSync( path.join( b, 'LOOKS.json' ) ).mtimeMs - fs.statSync( path.join( a, 'LOOKS.json' ) ).mtimeMs );
	const seed = others[ 0 ] ? looks( others[ 0 ] ) : [ REPO, mainCheckout( REPO ) ].map( looks ).find( ( d ) => fs.existsSync( d ) );
	seed && fs.cpSync( seed, looks( side.dir ), { recursive: true } );
	const results = await Promise.all( clients.map( ( c ) => runWorker( [ 'looks', side.dir, c ], { env: sideEnv( { store, dir: side.dir } ), cwd: side.dir } ) ) );
	const bad = results.findIndex( ( r ) => r.code );
	if ( bad >= 0 ) {
		throw new Error( `the default looks of ${ clients[ bad ] } could not be built: ${ results[ bad ].out.trim().slice( -600 ) }` );
	}
	const missed = results.flatMap( ( r, i ) => JSON.parse( r.out.trim().split( '\n' ).at( -1 ) ).missed.map( ( b ) => `${ clients[ i ] }: ${ b }` ) );
	fs.writeFileSync( mark, JSON.stringify( { missed } ) );
	log( `default looks ready in ${ Math.round( ( Date.now() - t ) / 1000 ) }s${ missed.length ? `; none built for ${ missed.join( ', ' ) }` : '' }` );
	return missed;
}

// ---------------------------------------------------------------- the saved results
export const valuesDir = ( { store, code, records, db } ) => path.join( store, 'values', `${ code }-${ sha( JSON.stringify( [ records, db ] ) ).slice( 0, 12 ) }` );

// Fills the named surfaces of each side that hold no saved result, all through one pool. sides: [ { name, side } ]; items: { client: [ surface ] }.
// Returns { <side name>: { '<client>/<surface>': record } }; a record is { ok, values: fillValues(), ms, reads } or { ok: false, error }.
export async function fillSides( { store, sides, items, jobs = null, fresh = false, log = () => {}, tag = '' } ) {
	const db = fileSha( frameworkDb() );
	const frozen = recordsOf( store );
	const todo = [];
	const gates = new Map();
	const fileOf = ( side, client, surface ) => path.join( valuesDir( { store, code: `${ side.code.hash }${ tag }`, records: frozen[ client ].hash, db } ), client, `${ surface }.json` );
	const queued = new Set();
	for ( const { side } of sides ) {
		for ( const [ client, wanted ] of Object.entries( items ) ) {
			const { keys, hostOf } = surfacesOf( store, client );
			const need = keys.filter( ( k ) => wanted.includes( k ) && ( fresh || ! fs.existsSync( fileOf( side, client, k ) ) ) );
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
	if ( todo.length ) {
		await workerPool( todo, async ( it ) => {
			const { gate, host, key } = gates.get( it.file );
			host && await gate.wait( host );
			const t = Date.now();
			fs.mkdirSync( path.dirname( it.file ), { recursive: true } );
			const r = await runWorker( [ 'fill', it.side.dir, it.client, it.surface, it.file ], { env: sideEnv( { store, dir: it.side.dir } ), cwd: it.side.dir } );
			gate.done( key );
			const file = `${ it.file }.tmp`;
			if ( fs.existsSync( file ) ) {
				fs.renameSync( file, it.file );
			} else {
				fs.writeFileSync( it.file, JSON.stringify( { ok: false, error: r.out.trim().slice( -1500 ) || `ended with code ${ r.code } and no words` } ) );
			}
			log( `${ ++ended }/${ todo.length } ${ it.client }/${ it.surface } ${ Math.round( ( Date.now() - t ) / 1000 ) }s` );
		}, { jobs, grew: ( n ) => ( stats.most = Math.max( stats.most, n ) ), failed: ( it, e ) => {
			gates.get( it.file ).gate.done( it.surface );
			fs.writeFileSync( it.file, JSON.stringify( { ok: false, error: String( e.stack || e ) } ) );
		} } );
	}
	const out = {};
	for ( const { name, side } of sides ) {
		out[ name ] = Object.fromEntries( Object.entries( items ).flatMap( ( [ client, wanted ] ) => wanted.map( ( k ) => [ `${ client }/${ k }`, readJson( fileOf( side, client, k ) ) ?? { ok: false, error: 'no result was saved' } ] ) ) );
		stats.reused += Object.keys( out[ name ] ).length;
	}
	// A failed Fill is never kept as a baseline: the next run tries it again.
	for ( const { side } of sides ) {
		for ( const [ client, wanted ] of Object.entries( items ) ) {
			wanted.map( ( k ) => fileOf( side, client, k ) ).filter( ( f ) => fs.existsSync( f ) && ! readJson( f ).ok ).forEach( ( f ) => fs.rmSync( f ) );
		}
	}
	stats.reused -= todo.length;
	return { results: out, stats };
}

export const importFrom = ( dir, file ) => import( pathToFileURL( path.join( dir, ROUTE_IN, file ) ).href );
