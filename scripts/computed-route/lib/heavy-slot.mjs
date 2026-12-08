// Heavy runs shared by every session and worker on this machine. A heavy run is a route sweep, the full test suite, a browser or
// Playwright run, render-check, site-run.mjs or a plugin build. A run starts as soon as the machine has room for it and waits
// only when it has none: how many fit at once comes from the machine's own cores and memory (slotCount), and beyond the first
// run each one also needs processor, memory and space on C: to spare at that moment (hasRoom).
//
// A slot is a folder (created atomically with mkdir) holding owner.json: { label, pid, since, beat } for a slot held by a running
// process, which rewrites `beat` every minute (keepAlive); it is freed once that process is gone or its beat is five minutes
// old, so a crashed run whose process id Windows hands to another program still lets go. { label, since, expires } is a slot taken by
// `heavy-slot.mjs acquire`, freed by `release` or when the lease runs out (a lease is never renewed). A slot folder with no
// owner.json older than ten minutes is a lock left by a crashed run and is freed too. Freeing a stale slot happens under a
// short exclusive reclaim lock, so two processes that both find it stale cannot both take it.
//
// Runs that have to wait start in the order they came, across every session: `acquire` queues the job in the shared
// `.claude/queue.md` (lib/heavy-queue.mjs) and only the job at the top looks for room.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QUEUE_FILE, queuePlace, leaveQueue } from './heavy-queue.mjs';

export const SLOT_DIR = 'E:/sgs-tmp/general-cloning/heavy';
const GB = 1024 ** 3;

// How many heavy runs this machine takes at once: one for every four logical processors and every 8 GB of memory, whichever is fewer, and two at least.
export const slotCount = ( { cores = os.availableParallelism(), totalMem = os.totalmem() } = {} ) => Math.max( 2, Math.min( Math.floor( cores / 4 ), Math.floor( totalMem / ( 8 * GB ) ) ) );
export const SLOTS = Array.from( { length: slotCount() }, ( _, i ) => `slot-${ i + 1 }` );
export const LEASE_MS = 90 * 60 * 1000;
const ORPHAN_MS = 10 * 60 * 1000;
export const BEAT_MS = 60 * 1000;
export const BEAT_STALE_MS = 5 * 60 * 1000;
const RECLAIM_LOCK_MS = 30 * 1000;
// The room a run needs beside others: the processor busy below this share, and this much memory and space on C: free.
export const ROOM = { cpuBusy: 0.85, freeMemBytes: 8 * GB, freeCBytes: 10 * GB };
// A run that has just started has not taken its memory yet, so for its first minutes it counts as still to take this much.
export const GROWING_MS = 2 * 60 * 1000;
export const GROWTH_BYTES = 4 * GB;

const ownerFile = ( p ) => path.join( p, 'owner.json' );

// Whether a process with this id is running (EPERM means it exists but belongs to another user).
export function pidAlive( pid ) {
	if ( ! pid ) {
		return false;
	}
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( e ) {
		return 'EPERM' === e.code;
	}
}

export function readOwner( p ) {
	try {
		return JSON.parse( fs.readFileSync( ownerFile( p ), 'utf8' ) );
	} catch {
		return null;
	}
}

// Whether the slot folder `p` is held by no live owner.
export function isStale( p, now = Date.now(), alive = pidAlive ) {
	const owner = readOwner( p );
	if ( ! owner ) {
		try {
			return now - fs.statSync( p ).mtimeMs > ORPHAN_MS;
		} catch {
			return false;
		}
	}
	if ( owner.pid ) {
		return ! alive( owner.pid ) || ( undefined !== owner.beat && now - owner.beat > BEAT_STALE_MS );
	}
	return now > ( owner.expires || 0 );
}

// Takes slot `name` in `dir` for `owner`, freeing it first when stale. Returns the slot path, or null when it is held.
export function tryTake( dir, name, owner, { now = Date.now(), alive = pidAlive } = {} ) {
	const p = path.join( dir, name );
	fs.mkdirSync( dir, { recursive: true } );
	if ( fs.existsSync( p ) && isStale( p, now, alive ) ) {
		reclaim( p, now, alive );
	}
	try {
		fs.mkdirSync( p );
	} catch {
		return null;
	}
	fs.writeFileSync( ownerFile( p ), JSON.stringify( owner ) );
	return p;
}

// Frees the stale slot `p` under an exclusive lock file, re-checking staleness inside the lock so a slot another process
// has just taken is left alone. A lock older than RECLAIM_LOCK_MS is left by a crash and is broken.
function reclaim( p, now, alive ) {
	const lock = `${ p }.reclaim`;
	try {
		if ( fs.existsSync( lock ) && now - fs.statSync( lock ).mtimeMs > RECLAIM_LOCK_MS ) {
			fs.rmSync( lock, { force: true } );
		}
		fs.writeFileSync( lock, String( process.pid ), { flag: 'wx' } );
	} catch {
		return;
	}
	try {
		if ( fs.existsSync( p ) && isStale( p, now, alive ) ) {
			fs.rmSync( p, { recursive: true, force: true } );
		}
	} finally {
		fs.rmSync( lock, { force: true } );
	}
}

// Rewrites `beat` in each slot's owner.json every BEAT_MS while the caller runs (the rest of the record stays); returns a function that stops it.
export function keepAlive( paths, owner, everyMs = BEAT_MS ) {
	const beat = () => {
		for ( const p of paths ) {
			try {
				fs.writeFileSync( ownerFile( p ), JSON.stringify( { ...readOwner( p ), ...owner, beat: Date.now() } ) );
			} catch {
				// slot already released
			}
		}
	};
	beat();
	const t = setInterval( beat, everyMs );
	t.unref?.();
	return () => clearInterval( t );
}

// Frees every slot `label` holds in `dir`; returns how many.
export function releaseLabel( dir, label ) {
	let n = 0;
	for ( const name of SLOTS ) {
		const p = path.join( dir, name );
		if ( readOwner( p )?.label === label ) {
			fs.rmSync( p, { recursive: true, force: true } );
			n++;
		}
	}
	return n;
}

export function releasePath( p ) {
	fs.rmSync( p, { recursive: true, force: true } );
}

// The machine's load: CPU busy share over `sampleMs`, free memory and free space on C:, in bytes.
export async function machineLoad( sampleMs = 5000 ) {
	const total = () => os.cpus().reduce( ( a, c ) => {
		const t = c.times;
		a.idle += t.idle;
		a.all += t.user + t.nice + t.sys + t.idle + t.irq;
		return a;
	}, { idle: 0, all: 0 } );
	const a = total();
	await new Promise( ( r ) => setTimeout( r, sampleMs ) );
	const b = total();
	const all = b.all - a.all;
	let freeC = Infinity;
	try {
		const s = fs.statfsSync( 'C:\\' );
		freeC = s.bavail * s.bsize;
	} catch {
		// not Windows, or C: unreadable: no limit from it
	}
	return { cpuBusy: all > 0 ? 1 - ( b.idle - a.idle ) / all : 0, freeMem: os.freemem(), freeC };
}

// Whether one more run fits beside the running ones; `growing`: how many of them started within GROWING_MS.
export function hasRoom( load, growing = 0, room = ROOM ) {
	return load.cpuBusy < room.cpuBusy && load.freeMem >= room.freeMemBytes + growing * GROWTH_BYTES && load.freeC >= room.freeCBytes;
}

// Whether slot `name` in `dir` can be taken now: no folder, or one whose owner is gone.
function slotFree( dir, name, now, alive ) {
	const p = path.join( dir, name );
	return ! fs.existsSync( p ) || isStale( p, now, alive );
}

// The live owners of the slots in `dir`.
export function holders( dir, { slots = SLOTS, now = Date.now(), alive = pidAlive } = {} ) {
	return slots.filter( ( n ) => ! slotFree( dir, n, now, alive ) ).map( ( n ) => readOwner( path.join( dir, n ) ) || { label: n } );
}

export const growingOf = ( owners, now = Date.now() ) => owners.filter( ( o ) => now - ( o.since || 0 ) < GROWING_MS ).length;

// Takes a slot as soon as there is room. The job joins the shared queue (`queueFile`: .claude/queue.md for the real slot folder, a
// queue.md inside any other `dir`, so a test never touches the real one) and only from its top takes a free slot: at once when no
// other run holds one, otherwise when the machine has room (hasRoom). Leaves the queue on return, on a throw and when the
// process exits. Returns { path }. Throws after `maxWaitMs`.
export async function acquire( { dir = SLOT_DIR, owner, slots = SLOTS, pollMs = 5000, maxWaitMs = 4 * 60 * 60 * 1000,
	wait = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) ), load = machineLoad, log = () => {}, queueFile = SLOT_DIR === dir ? QUEUE_FILE : path.join( dir, 'queue.md' ), alive = pidAlive, front = false } ) {
	const start = Date.now();
	const me = { label: String( owner.label ).replace( /\s+/g, '-' ), pid: owner.pid ?? process.pid };
	const q = { file: queueFile, lockDir: dir, me };
	// Leaving is best effort: a lock that stays taken must not turn a finished run into a failed one (the next reader drops a
	// dead waiter anyway).
	const leave = () => {
		try {
			leaveQueue( q );
		} catch ( e ) {
			log( e.message );
		}
	};
	process.once( 'exit', leave );
	try {
		for ( let told = ''; ; ) {
			const now = Date.now();
			const tell = ( m ) => {
				m !== told && log( m );
				told = m;
			};
			let place;
			try {
				place = queuePlace( { ...q, alive, now, front } );
			} catch ( e ) {
				// The queue could not be read this poll (its lock stayed taken): wait and try again rather than give up the turn.
				log( e.message );
			}
			if ( undefined !== place ) {
				const running = holders( dir, { slots, now, alive } );
				const free = slots.filter( ( n ) => slotFree( dir, n, now, alive ) );
				if ( place > 0 ) {
					tell( `${ me.label } is number ${ place + 1 } in the queue (${ queueFile })` );
				} else if ( ! free.length ) {
					tell( `${ me.label } waits: all ${ slots.length } slots are taken (${ running.map( ( o ) => o.label ).join( ', ' ) })` );
				} else if ( ! running.length || hasRoom( await load(), growingOf( running, now ) ) ) {
					const p = free.reduce( ( got, name ) => got || tryTake( dir, name, { ...owner, since: Date.now() }, { alive } ), null );
					if ( p ) {
						return { path: p };
					}
				} else {
					tell( `${ me.label } waits: the machine has no room beside ${ running.map( ( o ) => o.label ).join( ', ' ) }` );
				}
			}
			if ( Date.now() - start >= maxWaitMs ) {
				throw new Error( `no heavy slot in ${ dir } after ${ Math.round( ( Date.now() - start ) / 60000 ) } minutes` );
			}
			await wait( pollMs );
		}
	} finally {
		process.off( 'exit', leave );
		leave();
	}
}
