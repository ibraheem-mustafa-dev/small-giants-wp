// The pages a walk may open beyond its own, one per width, counted across every walker on this machine. Each is granted only
// while the memory free, both physical and committed, holds it with a margin to spare, and never past the number at which
// pages still draw often enough to settle. A walk refused a page runs that work after the work it has open, so a busy
// machine walks with fewer pages and takes longer; it reads the same.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Where each walker leaves a file for every extra page it holds, and for the work it has waiting.
const HELD = path.join( os.tmpdir(), 'sgs-walk-pages' );
// SGS_WALK_PAGES: the extra pages over all walkers.
export const EXTRA_PAGES = 8;
// Megabytes: what one page takes with its share of the browser, and what stays free after it for the rest of the machine.
export const PAGE_MB = 400;
export const SPARE_MB = { ram: 6000, commit: 6000 };
// Megabytes: what stays free, at the least, beside a page that is opened again after it failed to load.
export const RETRY_MB = 1500;
// A page granted this recently has not yet taken its memory, so it is still counted against what is free.
const FILLING_MS = 60000;

let committed = { at: 0, mb: null };
// The megabytes free: physical, and on Windows what can still be committed (the limit that ends a renderer first when a
// process holds memory it does not use). Elsewhere the two are one.
export async function memoryFree() {
	if ( 'win32' === process.platform && Date.now() - committed.at > 10000 ) {
		const mb = await new Promise( ( done ) => execFile( 'powershell', [ '-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory' ], { timeout: 15000 }, ( error, out ) => done( error ? null : Number( out ) / 1024 ) ) );
		committed = { at: Date.now(), mb };
	}
	const ram = os.freemem() / 1024 ** 2;
	return { ram, commit: committed.mb ?? ram };
}

const alive = ( pid ) => {
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( error ) {
		return 'EPERM' === error.code;
	}
};

// The files of live walkers in `dir` whose names start with `kind`, as [ name, pid ]; a stopped walker's are removed.
const held = ( dir, kind ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir ) : [] ).filter( ( n ) => n.startsWith( `${ kind }-` ) ).map( ( n ) => [ n, Number( n.split( '-' )[ 1 ] ) ] ).filter( ( [ n, pid ] ) => {
	if ( alive( pid ) ) {
		return true;
	}
	fs.rmSync( path.join( dir, n ), { force: true } );
	return false;
} );

// The work another walker states it has waiting; 0 when it took its note away after the folder was listed (Windows also answers EPERM or EBUSY for
// a file being deleted), because it then waits for nothing.
const waitingWork = ( file ) => {
	try {
		return Number( fs.readFileSync( file, 'utf8' ) || 0 );
	} catch ( error ) {
		if ( [ 'ENOENT', 'EPERM', 'EBUSY' ].includes( error.code ) ) {
			return 0;
		}
		throw error;
	}
};

export function pagePool( { dir = HELD, pid = process.pid, env = process.env, pages = Number( env.SGS_WALK_PAGES ?? EXTRA_PAGES ), memory = memoryFree } = {} ) {
	fs.mkdirSync( dir, { recursive: true } );
	let n = 0;
	const mine = new Set();
	const take = ( kind ) => {
		const file = path.join( dir, `${ kind }-${ pid }-${ n++ }` );
		fs.writeFileSync( file, '' );
		mine.add( file );
		return () => {
			mine.delete( file );
			fs.rmSync( file, { force: true } );
		};
	};
	const want = path.join( dir, `want-${ pid }` );
	// Each waiting caller's work, so a walker states the most it has waiting.
	const waiting = new Map();
	const state = () => ( waiting.size ? fs.writeFileSync( want, String( Math.max( ...waiting.values() ) ) ) : fs.rmSync( want, { force: true } ) );
	process.on( 'exit', () => [ ...mine, want ].forEach( ( f ) => fs.rmSync( f, { force: true } ) ) );
	const filling = () => held( dir, 'page' ).filter( ( [ name ] ) => Date.now() - ( fs.statSync( path.join( dir, name ), { throwIfNoEntry: false } )?.mtimeMs ?? 0 ) < FILLING_MS ).length;
	// A release for one more page, or null: the budget is spent, another walker with more work waiting goes first, or the
	// memory free would not hold it.
	const tryPage = async ( caller, work ) => {
		waiting.set( caller, work );
		state();
		const free = await memory();
		const most = Math.max( ...waiting.values() );
		const longer = held( dir, 'want' ).some( ( [ name, other ] ) => other !== pid && waitingWork( path.join( dir, name ) ) > most );
		const need = ( filling() + 1 ) * PAGE_MB;
		if ( longer || held( dir, 'page' ).length >= pages || free.ram - need < SPARE_MB.ram || free.commit - need < SPARE_MB.commit ) {
			return null;
		}
		return take( 'page' );
	};
	const done = ( caller ) => {
		waiting.delete( caller );
		state();
	};
	return { tryPage, done };
}

// Resolves once a page fits in what is free, physical and committed, or after `ms`: a page that failed to load on a machine
// short of memory is opened again when something has closed, not at once.
export async function untilRoom( { memory = memoryFree, ms = 300000, poll = 10000 } = {} ) {
	for ( const end = Date.now() + ms; Date.now() < end; await delay( poll ) ) {
		const free = await memory();
		if ( Math.min( free.ram, free.commit ) - PAGE_MB >= RETRY_MB ) {
			return;
		}
	}
}

// Runs fn( item, index ) over `items`, started in order, on the caller's own page and on as many more as the pool gives
// while items wait; resolves the results in item order. `weight` is the work one item stands for, which the pool uses to
// give the longest walk the most pages. A failure starts no further item and is thrown once every started one has ended.
export async function inPool( items, fn, pool, { weight = 1, poll = 4000 } = {} ) {
	const out = new Array( items.length );
	let next = 0;
	let failure = null;
	let idle;
	const ran = new Promise( ( resolve ) => ( idle = resolve ) );
	const lane = async ( release = null ) => {
		try {
			while ( ! failure && next < items.length ) {
				const i = next++;
				next === items.length && idle();
				try {
					out[ i ] = await fn( items[ i ], i );
				} catch ( error ) {
					failure ??= { error };
					idle();
				}
			}
		} finally {
			release?.();
		}
	};
	const lanes = [ lane() ];
	const caller = Symbol( 'items' );
	while ( ! failure && next < items.length ) {
		const release = await pool.tryPage( caller, ( items.length - next ) * weight );
		if ( release ) {
			lanes.push( lane( release ) );
		} else {
			const stop = new AbortController();
			await Promise.race( [ ran, delay( poll, null, { signal: stop.signal } ).catch( () => {} ) ] );
			stop.abort();
		}
	}
	pool.done( caller );
	await Promise.all( lanes );
	if ( failure ) {
		throw failure.error;
	}
	return out;
}
