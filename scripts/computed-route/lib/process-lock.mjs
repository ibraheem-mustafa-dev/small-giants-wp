// A lock held by a running process, shared across processes on this machine: a folder made atomically with mkdir, holding
// owner.json { label, pid, ... }. It is freed once its process is gone; a folder with no owner.json older than ten minutes is a
// lock a crash left half made and is freed too. Freeing a stale lock happens under a short exclusive reclaim lock, so two
// processes that both find it stale cannot both take it. lib/build-turn.mjs uses one per site so only one build runs on a site at a time.
import fs from 'node:fs';
import path from 'node:path';

const ORPHAN_MS = 10 * 60 * 1000;
const RECLAIM_LOCK_MS = 30 * 1000;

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

// Whether the lock folder `p` is held by no live owner.
export function isStale( p, now = Date.now(), alive = pidAlive ) {
	const owner = readOwner( p );
	if ( ! owner ) {
		try {
			return now - fs.statSync( p ).mtimeMs > ORPHAN_MS;
		} catch {
			return false;
		}
	}
	return ! alive( owner.pid );
}

// Takes lock `name` in `dir` for `owner` ({ label, pid }), freeing it first when stale. Returns the lock's path, or null when it is held.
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

// Frees the stale lock `p` under an exclusive lock file, re-checking staleness inside it so a lock another process has just
// taken is left alone. A reclaim lock older than RECLAIM_LOCK_MS is left by a crash and is broken.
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
