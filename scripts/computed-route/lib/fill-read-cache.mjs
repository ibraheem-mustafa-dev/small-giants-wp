// The saved browser reads of a Fill run (Spec 48 FR-48-120): Fill reads the draft in a browser (the targets at every width, their states, the
// width sweep, the motion sample, the pages part-look reads), and a rebuild after a change to Fill's, Solve's or Apply's resolve logic would
// read the unchanged draft again. A read's raw result is saved before any resolve logic touches it, in one file per surface
// (sites/<client>/build/qa/fill-reads/<surface>.json, gitignored), and a later run takes it when nothing the read depends on changed.
//
// The key of a saved read (`partsOf`), each part named so a miss says which one changed:
//   draft       the hash of every file under the draft folder (scripts/parity/lib/draft-cache.mjs::hashTree);
//   code        the hash of the reading module and every module it imports (draft-cache.mjs::codeHash), the same hashing the walker's draft cache uses;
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
import { hashTree, codeHash } from '../../parity/lib/draft-cache.mjs';
import { readDraft, readJobs } from './fill-read.mjs';
import { sampleMotion } from './fill-entrance.mjs';
import { menuShowsBackdrop } from './fill-scrim-menu.mjs';
import { backdropPart } from './fill-scrim.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.dirname( HERE );
export const SCHEMA = 1;
export const TOKEN = '@@draft-origin@@';

// The reading module each kind of read is judged by (the module that opens the browser; its imports are followed).
export const KIND_CODE = Object.freeze( {
	'draft read': [ 'fill-read.mjs' ],
	'motion sample': [ 'fill-entrance.mjs' ],
	'appearing parts': [ 'fill-appearing.mjs' ],
	'menu backdrop': [ 'fill-scrim-menu.mjs' ],
	'part-look read': [ 'part-look-run.mjs' ],
} );
// What each part of a key is called when a miss names it.
const PART_NAMES = Object.freeze( { draft: 'the draft files', code: 'the reading code', playwright: 'the browser library', inputs: 'what the read is asked for (targets, widths, states, opener)' } );

const sha = ( text ) => crypto.createHash( 'sha256' ).update( text ).digest( 'hex' );
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
export const isLocalOrigin = ( origin ) => LOCAL.test( String( origin ) );

// The file a surface's saved reads are kept in.
export const readCacheFile = ( buildDir, surface ) => path.join( buildDir, 'qa', 'fill-reads', `${ surface }.json` );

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

// The saved reads of one surface. o: { file (null: nothing is saved or reused), folder (the draft folder the read is served from; null when the
// draft is not read from a local folder), origin (the address of the draft server this run reads), force, log, route (the route folder) }.
// run( kind, { inputs, read, folder } ) returns the read's result, saved when it ended clean: read( trouble ) returns the raw result and pushes a
// line into `trouble` for each part of the read that did not complete.
export function openReadCache( { file, folder = null, origin, force = false, log = () => {}, route = ROUTE } ) {
	const lib = path.join( route, 'lib' );
	const hashed = new Map();
	const once = ( key, make ) => ( hashed.has( key ) ? hashed.get( key ) : ( hashed.set( key, make() ), hashed.get( key ) ) );
	const load = () => {
		try {
			const saved = JSON.parse( fs.readFileSync( file, 'utf8' ) );
			return SCHEMA === saved?.schema && saved.entries ? saved : { schema: SCHEMA, entries: {} };
		} catch {
			return { schema: SCHEMA, entries: {} };
		}
	};
	const partsOf = ( kind, inputs, from, tokenised ) => ( {
		draft: once( `draft:${ from }`, () => hashTree( from ) ),
		code: once( `code:${ kind }`, () => sha( ( KIND_CODE[ kind ] || [] ).map( ( f ) => codeHash( path.join( lib, f ) ) ).join( ';' ) ) ),
		playwright: once( 'playwright', () => playwrightVersion( route ) ),
		inputs: sha( tokenised( JSON.stringify( inputs ) ) ),
	} );
	const save = ( kind, parts, text ) => {
		const saved = load();
		saved.entries[ kind ] = { key: sha( JSON.stringify( [ SCHEMA, parts ] ) ), parts, savedOn: new Date().toISOString(), result: JSON.parse( text ) };
		fs.mkdirSync( path.dirname( file ), { recursive: true } );
		const tmp = `${ file }.${ process.pid }.tmp`;
		fs.writeFileSync( tmp, `${ JSON.stringify( saved ) }\n` );
		fs.renameSync( tmp, file );
	};
	return {
		file,
		async run( kind, { inputs, read, folder: from = folder, origin: here = origin } ) {
			const tokenised = ( text ) => ( here ? text.split( here ).join( TOKEN ) : text );
			const restore = ( text ) => ( here ? text.split( TOKEN ).join( here ) : text );
			const parts = file && from ? partsOf( kind, inputs, from, tokenised ) : null;
			const entry = parts ? load().entries[ kind ] : null;
			let why;
			if ( ! file ) {
				why = 'no place to save reads';
			} else if ( ! from ) {
				why = `the draft is read from ${ here ?? 'a remote address' }, not from a local folder, so nothing says its files are unchanged`;
			} else if ( force ) {
				why = 'forced (--rerun-reads)';
			} else if ( ! entry ) {
				why = 'no saved read';
			} else {
				const changed = Object.keys( PART_NAMES ).filter( ( k ) => entry.parts?.[ k ] !== parts[ k ] );
				if ( ! changed.length ) {
					log( `${ kind }: reused the read saved ${ String( entry.savedOn ).slice( 0, 19 ) } (the draft files, the reading code and the request are unchanged)` );
					return JSON.parse( restore( JSON.stringify( entry.result ) ) );
				}
				why = `${ changed.map( ( k ) => PART_NAMES[ k ] ).join( ' and ' ) } changed since the saved read`;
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
