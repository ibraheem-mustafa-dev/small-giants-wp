// The saved browser reads of a Fill run (Spec 48 FR-48-120): Fill reads the draft in a browser (the targets at every width, their states, the
// width sweep, the motion sample, the pages part-look reads), and a rebuild after a change to Fill's, Solve's or Apply's resolve logic would
// read the unchanged draft again. A read's raw result is saved before any resolve logic touches it, and a later run takes it when nothing the
// read depends on changed.
//
// Every work folder of the repo shares one store (`sharedReadsDir`): a folder per surface, one file per kind of read and key
// (`<kind>.<key>.json`), so writers in different folders, or on different code, never replace each other's reads; the newest
// KEPT of each kind stay.
//
// The key of a saved read (`partsOf`), each part named so a miss says which one changed:
//   draft       the hash of every file under the draft folder (scripts/parity/lib/draft-cache.mjs::hashTree);
//   code        the hash of the declarations the read runs, found from its call path (lib/fill-read-reach.mjs::readerCode): the in-page functions,
//               the read orchestration, the widths, sweep and state constants, and what they call, but not the resolve logic that only consumes a saved read;
//   playwright  the version of the browser library;
//   inputs      what the read is asked: the targets (finder, owner, slot), the widths, the states, the state opener, the data branches, the
//               draft's open step, whether it sweeps and may load external files, the page address without its port, the content of each mirrored file,
//               and (for the draft read) the paint properties each part's block can hold as a marked row, which come from the setting records.
// A read that ended in trouble (a declared read that threw, a revealed state that could not be set) is never saved, and a read that threw
// leaves nothing: a timeout belongs to its run, not to the draft. The address of the draft server is replaced by a token in the saved text
// and by the run's own address on the way out, so a read saved under one port is the same read under another. Every run, fresh or reused,
// carries on with the saved form (JSON parsed from the text), so the two cannot differ. `--rerun-reads` forces a fresh read.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { hashTree } from '../../parity/lib/draft-cache.mjs';
import { readerCode, READ_ROOTS } from './fill-read-reach.mjs';
import { readDraft, readJobs } from './fill-read.mjs';
import { sampleMotion } from './fill-entrance.mjs';
import { menuShowsBackdrop } from './fill-scrim-menu.mjs';
import { backdropPart } from './fill-scrim.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.dirname( HERE );
const REPO = path.join( ROUTE, '..', '..' );
// The saved reads of one kind kept per surface: enough for the work folders in use at once.
const KEPT = 4;
// 2: a read is taken only from a page proved to have loaded (lib/draft-boot.mjs), so an earlier save is read again.
export const SCHEMA = 2;
export const TOKEN = '@@draft-origin@@';

// What each part of a key is called when a miss names it.
const PART_NAMES = Object.freeze( { draft: 'the draft files', code: 'the reading code', playwright: 'the browser library', inputs: 'what the read is asked for (targets, widths, states, opener)' } );

const sha = ( text ) => crypto.createHash( 'sha256' ).update( text ).digest( 'hex' );
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
export const isLocalOrigin = ( origin ) => LOCAL.test( String( origin ) );

// The main checkout of a work folder: a linked worktree's `.git` is a file naming its git folder, whose `commondir` is the
// main checkout's `.git`.
export function mainCheckout( repo ) {
	try {
		const gitDir = path.resolve( repo, fs.readFileSync( path.join( repo, '.git' ), 'utf8' ).replace( /^gitdir:\s*/, '' ).trim() );
		return path.dirname( path.resolve( gitDir, fs.readFileSync( path.join( gitDir, 'commondir' ), 'utf8' ).trim() ) );
	} catch {
		return repo;
	}
}

// The store every work folder of the repo shares: SGS_DRAFT_READS_DIR, else the main checkout's (gitignored); 'off' keeps each
// surface's reads beside its own run folders.
export function sharedReadsDir( repo = REPO, set = process.env.SGS_DRAFT_READS_DIR ) {
	if ( set ) {
		return 'off' === set ? null : path.resolve( set );
	}
	return path.join( mainCheckout( repo ), 'scripts', 'computed-route', '.draft-reads' );
}

// The folder a surface's saved reads are kept in: in the shared store for a client of this repo (buildDir sites/<client>/build),
// else beside the build folder's run folders.
export function readCacheDir( buildDir, surface, { repo = REPO, shared = sharedReadsDir( repo ) } = {} ) {
	const inSites = path.relative( path.join( repo, 'sites' ), path.resolve( buildDir ) );
	return shared && inSites && ! inSites.startsWith( '..' ) && ! path.isAbsolute( inSites )
		? path.join( shared, inSites.split( path.sep )[ 0 ], surface )
		: path.join( buildDir, 'qa', 'fill-reads', surface );
}

export const prefixOf = ( kind ) => `${ kind.replace( /\W+/g, '-' ) }.`;
// The saved files of one kind in a surface's folder, newest used first.
const savedOf = ( dir, kind ) => {
	try {
		return fs.readdirSync( dir ).filter( ( f ) => f.startsWith( prefixOf( kind ) ) && f.endsWith( '.json' ) )
			.map( ( f ) => ( { file: path.join( dir, f ), at: fs.statSync( path.join( dir, f ) ).mtimeMs } ) ).sort( ( a, b ) => b.at - a.at ).map( ( x ) => x.file );
	} catch {
		return [];
	}
};
const entryIn = ( file ) => {
	try {
		const saved = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		return SCHEMA === saved?.schema && saved.parts ? saved : null;
	} catch {
		return null;
	}
};

// The version of the browser library the route runs (scripts/computed-route/node_modules/playwright), 'unknown' when it cannot be read.
export function playwrightVersion( route = ROUTE ) {
	try {
		return JSON.parse( fs.readFileSync( path.join( route, 'node_modules', 'playwright', 'package.json' ), 'utf8' ) ).version ?? 'unknown';
	} catch {
		return 'unknown';
	}
}

// The hash of each mirrored file's content, by the address it answers: a changed copy of a draft's CDN script is a different read.
export const mirrorKey = ( mirror = {} ) => Object.fromEntries( Object.entries( mirror ).sort().map( ( [ u, f ] ) => [ u, fs.existsSync( f ) ? sha( fs.readFileSync( f ) ) : 'missing' ] ) );

// A page address without its origin: the path, query and hash the read opens.
export const addressOf = ( url ) => {
	const u = new URL( url );
	return `${ u.pathname }${ u.search }${ u.hash }`;
};

// The saved reads of one surface. o: { dir (null: nothing is saved or reused), folder (the draft folder the read is served from; null when the
// draft is not read from a local folder), origin (the address of the draft server this run reads), force, log, route (the route folder) }.
// run( kind, { inputs, read, folder } ) returns the read's result, saved when it ended clean: read( trouble ) returns the raw result and pushes a
// line into `trouble` for each part of the read that did not complete.
export function openReadCache( { dir, folder = null, origin, force = false, log = () => {}, route = ROUTE } ) {
	const hashed = new Map();
	const once = ( key, make ) => ( hashed.has( key ) ? hashed.get( key ) : ( hashed.set( key, make() ), hashed.get( key ) ) );
	const partsOf = ( kind, inputs, from, tokenised ) => ( {
		draft: once( `draft:${ from }`, () => hashTree( from ) ),
		code: once( `code:${ kind }`, () => readerCode( READ_ROOTS[ kind ] ?? [], { route } ).hash ),
		playwright: once( 'playwright', () => playwrightVersion( route ) ),
		inputs: sha( tokenised( JSON.stringify( inputs ) ) ),
	} );
	const keyOf = ( parts ) => sha( JSON.stringify( [ SCHEMA, parts ] ) );
	const fileOf = ( kind, parts ) => path.join( dir, `${ prefixOf( kind ) }${ keyOf( parts ).slice( 0, 16 ) }.json` );
	const save = ( kind, parts, text ) => {
		const file = fileOf( kind, parts );
		fs.mkdirSync( dir, { recursive: true } );
		const tmp = `${ file }.${ process.pid }.tmp`;
		fs.writeFileSync( tmp, `${ JSON.stringify( { schema: SCHEMA, key: keyOf( parts ), parts, savedOn: new Date().toISOString(), result: JSON.parse( text ) } ) }\n` );
		try {
			fs.renameSync( tmp, file );
		} catch ( e ) {
			// Windows refuses to replace a file another run is reading: that file holds this same read.
			fs.rmSync( tmp, { force: true } );
			if ( ! fs.existsSync( file ) ) {
				throw e;
			}
		}
		for ( const old of savedOf( dir, kind ).slice( KEPT ) ) {
			try {
				fs.rmSync( old, { force: true } );
			} catch {
				// Another run is reading it; a later save drops it.
			}
		}
	};
	return {
		dir,
		async run( kind, { inputs, read, folder: from = folder, origin: here = origin } ) {
			const tokenised = ( text ) => ( here ? text.split( here ).join( TOKEN ) : text );
			const restore = ( text ) => ( here ? text.split( TOKEN ).join( here ) : text );
			const parts = dir && from ? partsOf( kind, inputs, from, tokenised ) : null;
			const entry = parts ? entryIn( fileOf( kind, parts ) ) : null;
			let why;
			if ( ! dir ) {
				why = 'no place to save reads';
			} else if ( ! from ) {
				why = `the draft is read from ${ here ?? 'a remote address' }, not from a local folder, so nothing says its files are unchanged`;
			} else if ( force ) {
				why = 'forced (--rerun-reads)';
			} else if ( entry && keyOf( entry.parts ) === keyOf( parts ) ) {
				log( `${ kind }: reused the read saved ${ String( entry.savedOn ).slice( 0, 19 ) } (the draft files, the reading code and the request are unchanged)` );
				const now = new Date();
				try {
					fs.utimesSync( fileOf( kind, parts ), now, now );
				} catch {
					// Only the order old reads are dropped in.
				}
				return JSON.parse( restore( JSON.stringify( entry.result ) ) );
			} else {
				// What differs from the read of this kind used last, for the log.
				const last = entryIn( savedOf( dir, kind )[ 0 ] ?? '' );
				const changed = last ? Object.keys( PART_NAMES ).filter( ( k ) => last.parts[ k ] !== parts[ k ] ) : [];
				why = changed.length ? `${ changed.map( ( k ) => PART_NAMES[ k ] ).join( ' and ' ) } changed since the saved read` : 'no saved read';
			}
			const trouble = [];
			const text = tokenised( JSON.stringify( await read( trouble ) ) );
			if ( ! parts ) {
				log( `${ kind }: read fresh (${ why })` );
			} else if ( trouble.length ) {
				log( `${ kind }: read fresh (${ why }) and not saved, because it did not complete: ${ trouble.slice( 0, 3 ).join( '; ' ) }${ trouble.length > 3 ? '; ...' : '' }` );
			} else {
				save( kind, parts, text );
				log( `${ kind }: read fresh (${ why }) and saved` );
			}
			return JSON.parse( restore( text ) );
		},
	};
}

// readDraft (lib/fill-read.mjs) through the saved reads. `args` are readDraft's; `cache` is openReadCache's result, or null to read as before.
export async function readDraftCached( cache, args ) {
	if ( ! cache ) {
		return readDraft( args );
	}
	const { nodes, marksOf = () => [] } = args;
	const { jobs, stamped } = readJobs( nodes );
	// The paint properties the setting records let a marked row hold, per part and state: lib/fill-odd-row.mjs::settleOddRows asks for them while it reads.
	const marks = jobs.filter( ( j ) => ! j.root && ! j.reveal ).map( ( j ) => {
		const rec = nodes.find( ( n ) => n.index === j.owner );
		return [ j.id, marksOf( rec, j.slot, 'current' ), marksOf( rec, j.slot, 'open' ) ];
	} );
	const { url, open = null, sweep = true, external = false, mirror = {}, states = [], logicRows = [], currentGroups = [], currentAttr = null, opener = null, branches = [] } = args;
	const inputs = { url: addressOf( url ), open, sweep, external, mirror: mirrorKey( mirror ), states, logicRows, currentGroups, currentAttr, opener, branches, jobs: stamped, marks };
	return cache.run( 'draft read', { inputs, read: ( trouble ) => readDraft( { ...args, trouble } ) } );
}

// The part of a read's inputs every read of the draft page shares: the address it opens (without its port), the draft's open step, whether it may load
// external files, the content of each mirrored file and the data branches it shows.
export const pageInputs = ( { url, open = null, external = false, mirror = {}, branches = [] } ) => ( { url: addressOf( url ), open, external, mirror: mirrorKey( mirror ), branches } );

// lib/fill-entrance.mjs::sampleMotion through the saved reads: the entrances and loops of every target at the sample widths.
export async function sampleMotionCached( cache, args ) {
	if ( ! cache ) {
		return sampleMotion( args );
	}
	const { jobs, open = null, opener = null, url, external = false, mirror = {} } = args;
	return cache.run( 'motion sample', { inputs: { ...pageInputs( { url, open, external, mirror } ), jobs, opener }, read: () => sampleMotion( args ) } );
}

// lib/fill-scrim-menu.mjs::menuShowsBackdrop through the saved reads: whether the draft dims the page behind an open menu.
export async function menuShowsBackdropCached( cache, args ) {
	if ( ! cache ) {
		return menuShowsBackdrop( args );
	}
	const { url, facts, openers, rootComponent, external = false, mirror = {}, width = 1440 } = args;
	const part = openers.length ? backdropPart( facts ) : null;
	return cache.run( 'menu backdrop', { inputs: { ...pageInputs( { url, external, mirror } ), part, openers, rootComponent, width }, read: () => menuShowsBackdrop( args ) } );
}
