// A short exclusive lock for a file several processes change: each reads, changes and writes it inside `withFileLock`, so no
// process writes over what another added between its read and its write.
import fs from 'node:fs';
import path from 'node:path';
import { pidAlive } from './process-lock.mjs';

const STALE_MS = 30 * 1000;
const WAIT_MS = 2 * 60 * 1000;

const pause = ( ms ) => Atomics.wait( new Int32Array( new SharedArrayBuffer( 4 ) ), 0, 0, ms );

// Puts the finished file `from` in `to`'s place. Windows refuses while another process has `to` open for a read (EPERM, EACCES,
// EBUSY), which lasts a moment: it is tried again for up to 5 s.
export function replaceFile( from, to, { rename = fs.renameSync, sleep = pause } = {} ) {
	for ( let left = 100; ; left-- ) {
		try {
			return rename( from, to );
		} catch ( e ) {
			if ( ! left || ! [ 'EPERM', 'EACCES', 'EBUSY' ].includes( e.code ) ) {
				throw e;
			}
			sleep( 50 );
		}
	}
}

// What `lock` holds when it is a crash's (older than 30 s, or held by a process that is gone), else null.
function staleOwner( lock, alive, now ) {
	const text = fs.readFileSync( lock, 'utf8' );
	const holder = Number( text );
	return now() - fs.statSync( lock ).mtimeMs > STALE_MS || ( holder && ! alive( holder ) ) ? text : null;
}

// Removes `lock` when it still holds `text`, the stale owner just read, and says whether it did. One process breaks at a time (the
// `.break` guard, made exclusively) and judges again under the guard: two processes that both saw the same dead holder would
// otherwise both remove "its" lock, the second removing the fresh one a third process had taken in between, and two processes
// would then hold the lock at once. A guard older than 30 s is a crashed breaker's and is removed.
function breakStale( lock, text, { alive, now } ) {
	const guard = `${ lock }.break`;
	try {
		fs.writeFileSync( guard, String( process.pid ), { flag: 'wx' } );
	} catch {
		try {
			now() - fs.statSync( guard ).mtimeMs > STALE_MS && fs.rmSync( guard, { force: true } );
		} catch {
			// freed meanwhile
		}
		return false;
	}
	try {
		if ( staleOwner( lock, alive, now ) !== text ) {
			return false;
		}
		fs.rmSync( lock, { force: true } );
		return true;
	} catch {
		return false;
	} finally {
		fs.rmSync( guard, { force: true } );
	}
}

// Runs `fn` (synchronous) holding `lock`, a file created exclusively that holds the holder's process id. A lock whose holder
// process is gone, or older than 30 s, is a crash's and is broken (`breakStale`); a busy machine can stall a live holder for
// seconds, so the wait is long (WAIT_MS) and only a lock still taken after it is an error.
export function withFileLock( lock, fn, { sleep = pause, alive = pidAlive, now = Date.now } = {} ) {
	fs.mkdirSync( path.dirname( lock ), { recursive: true } );
	for ( const start = now(); ; ) {
		try {
			fs.writeFileSync( lock, String( process.pid ), { flag: 'wx' } );
			break;
		} catch {
			try {
				const text = staleOwner( lock, alive, now );
				if ( null !== text && breakStale( lock, text, { alive, now } ) ) {
					continue;
				}
			} catch {
				// freed meanwhile
			}
			if ( now() - start > WAIT_MS ) {
				throw new Error( `the lock ${ lock } stayed taken for ${ WAIT_MS / 1000 } s` );
			}
			sleep( 50 );
		}
	}
	try {
		return fn();
	} finally {
		fs.rmSync( lock, { force: true } );
	}
}
