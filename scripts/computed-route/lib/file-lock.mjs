// A short exclusive lock for a file several processes change: each reads, changes and writes it inside `withFileLock`, so no
// process writes over what another added between its read and its write.
import fs from 'node:fs';
import path from 'node:path';

const STALE_MS = 30 * 1000;
const WAIT_MS = 2 * 60 * 1000;

// Whether the lock's holder process is running (EPERM: it runs as another user).
function holderAlive( pid ) {
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( e ) {
		return 'EPERM' === e.code;
	}
}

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

// Runs `fn` (synchronous) holding `lock`, a file created exclusively that holds the holder's process id. A lock whose holder
// process is gone, or older than 30 s, is a crash's and is broken; a busy machine can stall a live holder for seconds, so the
// wait is long (WAIT_MS) and only a lock still taken after it is an error.
export function withFileLock( lock, fn, { sleep = pause, alive = holderAlive, now = Date.now } = {} ) {
	fs.mkdirSync( path.dirname( lock ), { recursive: true } );
	for ( const start = now(); ; ) {
		try {
			fs.writeFileSync( lock, String( process.pid ), { flag: 'wx' } );
			break;
		} catch {
			try {
				const holder = Number( fs.readFileSync( lock, 'utf8' ) );
				if ( now() - fs.statSync( lock ).mtimeMs > STALE_MS || ( holder && ! alive( holder ) ) ) {
					fs.rmSync( lock, { force: true } );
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
