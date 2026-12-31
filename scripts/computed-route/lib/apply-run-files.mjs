// The files every applier process of a client shares (sites/<client>/build/qa/apply/):
//   verify.json     what each re-read measured, one row per record, target and state
//   no-effect.json  the writes a re-read took back ({ op key: render stamp }), which later runs leave out until --retry or until
//                   what they were judged on changes (the key ends in judgedOn)
//   pending.json    the ops of a write that is not judged yet
//   kept/           the writes each re-read kept, one file per write and surface
// Several appliers run at once, so verify.json and no-effect.json are read, merged and replaced under one lock file and no process writes
// over what another added. pending.json belongs to the process that holds the site's turn (lib/apply-write.mjs).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { replaceFile, withFileLock } from './file-lock.mjs';
import { pidAlive } from './process-lock.mjs';

const VERIFY = 'verify.json';
const UNDONE = 'no-effect.json';
const PENDING = 'pending.json';

const read = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );

function replace( file, value ) {
	const next = `${ file }.${ process.pid }.tmp`;
	fs.writeFileSync( next, JSON.stringify( value, null, 1 ) );
	replaceFile( next, file );
}

// verify.json rows by record, target and state: a fresh measurement replaces its earlier row, every other row stays.
export function mergeVerify( earlier, fresh ) {
	const idOf = ( r ) => `${ r.record }|${ r.target }|${ r.state }`;
	const replaced = new Set( fresh.map( idOf ) );
	return [ ...earlier.filter( ( r ) => ! replaced.has( idOf( r ) ) ), ...fresh ];
}

// What a write was judged on: the saved values of its block and of the blocks inside it as they stood before it was tried, the
// block's own drawing code, and the site stylesheet. `posts` is read-block-attrs.py's answer.
export function judgedOn( { repo, rawSnapshot, posts, postId, ref } ) {
	const blocks = posts[ postId ]?.blocks ?? {};
	const inside = ( key ) => {
		for ( let at = key, seen = 0; at && seen < 99; at = blocks[ at ]?.parent, seen++ ) {
			if ( at === ref ) {
				return true;
			}
		}
		return false;
	};
	const hash = crypto.createHash( 'sha1' ).update( JSON.stringify( Object.keys( blocks ).filter( inside ).sort().map( ( key ) => [ key, blocks[ key ].attrs ] ) ) );
	const [ space, name ] = String( blocks[ ref ]?.block ?? '' ).split( '/' );
	const dir = 'sgs' === space ? path.join( repo, 'plugins', 'sgs-blocks', 'src', 'blocks', name ) : '';
	for ( const f of dir && fs.existsSync( dir ) ? fs.readdirSync( dir ).sort() : [] ) {
		// Line endings aside: two checkouts of one commit draw the same.
		/^(.*\.php|(style|view)[\w-]*\.(s?css|js))$/.test( f ) && hash.update( f ).update( fs.readFileSync( path.join( dir, f ), 'utf8' ).replaceAll( '\r\n', '\n' ) );
	}
	return hash.update( JSON.stringify( [ rawSnapshot?.settings ?? null, rawSnapshot?.styles ?? null ] ) ).digest( 'hex' ).slice( 0, 12 );
}

// The writes earlier runs took back, as { op key: stamp }. An entry from another stamp is dropped, so a fixed renderer or a changed default
// tries the write again.
export function undoneOf( outDir, stamp ) {
	const saved = read( path.join( outDir, UNDONE ) );
	return Object.fromEntries( Object.entries( saved && ! Array.isArray( saved ) ? saved : {} ).filter( ( [ , at ] ) => at === stamp ) );
}

// Adds one run's measured rows (`fresh`) and the keys of the writes it took back (`undone`) to the shared files. A run that measured nothing, or
// only some surfaces, keeps what the others measured.
export function recordChecks( { outDir, stamp, fresh = [], undone = [] } ) {
	withFileLock( path.join( outDir, '.apply-files.lock' ), () => {
		const verify = path.join( outDir, VERIFY );
		replace( verify, { generated: new Date().toISOString(), rows: mergeVerify( read( verify )?.rows ?? [], fresh ) } );
		const all = { ...undoneOf( outDir, stamp ), ...Object.fromEntries( undone.map( ( key ) => [ key, stamp ] ) ) };
		replace( path.join( outDir, UNDONE ), Object.fromEntries( Object.entries( all ).sort( ( a, b ) => a[ 0 ].localeCompare( b[ 0 ] ) ) ) );
	} );
}

// Why nothing may be written while pending.json is there, or ''. A write no run judged is unproven: it is checked and the file deleted by hand
// first. Before its turn (`inTurn` false) a process leaves alone the file of an applier that is still running; in the turn no other
// applier is writing, so any file is a crashed run's.
export function pendingProblem( outDir, { inTurn = false, alive = pidAlive } = {} ) {
	const file = path.join( outDir, PENDING );
	if ( ! inTurn ) {
		let owner = null;
		try {
			owner = read( file )?.pid;
		} catch {
			// half written, or just removed, by the applier that owns it
		}
		if ( owner && alive( owner ) ) {
			return '';
		}
	}
	return fs.existsSync( file ) ? `${ file } exists: a previous write was never judged. Read it, check those blocks on the live page, delete it, then run again.` : '';
}

export function openPending( outDir, ops ) {
	replace( path.join( outDir, PENDING ), { written: new Date().toISOString(), pid: process.pid, ops: ops.map( ( o ) => ( { surface: o.surface, postId: o.postId, ref: o.ref, family: o.family, prop: o.prop } ) ) } );
}

export const closePending = ( outDir ) => fs.rmSync( path.join( outDir, PENDING ), { force: true } );

// The writes a re-read kept, which the walk after Apply reads again (lib/saved-shown.mjs).
export function keepOps( outDir, ops, at = Date.now() ) {
	fs.mkdirSync( path.join( outDir, 'kept' ), { recursive: true } );
	for ( const surface of new Set( ops.map( ( o ) => o.surface ) ) ) {
		replace( path.join( outDir, 'kept', `${ at }-${ surface }.json` ), ops.filter( ( o ) => o.surface === surface ) );
	}
}

// One surface's writes kept after `since` (ms), oldest first.
export function keptOps( outDir, surface, since ) {
	const dir = path.join( outDir, 'kept' );
	const names = ( fs.existsSync( dir ) ? fs.readdirSync( dir ) : [] ).filter( ( f ) => f.slice( f.indexOf( '-' ) + 1 ) === `${ surface }.json` && parseInt( f, 10 ) > since );
	return names.sort().flatMap( ( f ) => read( path.join( dir, f ) ) );
}
