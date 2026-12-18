// A site run's own copy of the framework database. Imported first by site-run.mjs and clone-surface.mjs: when the
// process is one of those commands and no database copy is named ($SGS_FRAMEWORK_DB unset), it copies the shared
// database with VACUUM INTO (a consistent copy, read through a read-only connection) to the temp folder and names the
// copy in $SGS_FRAMEWORK_DB, so every module that resolves the database at import, and every child step (Solve, Fill,
// Python scripts), reads the copy. A reseed of the shared database then never changes a run midway and never holds it:
// lib/tree.mjs::busyProcesses holds a run only for a reseed of the run's own database. The copy is removed when the
// process exits; copies left by a killed run are removed by the next run once their owner process is gone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sharedFrameworkDbPath } from './framework-db.mjs';

export const RUN_COMMANDS = [ 'site-run.mjs', 'clone-surface.mjs' ];
const PREFIX = 'sgs-run-fw-';
const COPY_NAME = /^sgs-run-fw-(\d+)\.db(?:-wal|-shm|-journal)?$/;

// True when the process was started as one of the run commands (argv[1] is its script).
export function isRunCommand( argv = process.argv ) {
	return RUN_COMMANDS.includes( path.basename( String( argv[ 1 ] || '' ) ).toLowerCase() );
}

const alive = ( pid ) => {
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( e ) {
		return 'EPERM' === e.code;
	}
};

// Removes the copies in `dir` whose owner process is gone. Returns the names removed.
export function removeOrphanCopies( dir, isAlive = alive ) {
	const removed = [];
	for ( const name of fs.readdirSync( dir ) ) {
		const m = COPY_NAME.exec( name );
		if ( m && ! isAlive( Number( m[ 1 ] ) ) ) {
			fs.rmSync( path.join( dir, name ), { force: true } );
			removed.push( name );
		}
	}
	return removed;
}

// Copies `shared` to `<dir>/sgs-run-fw-<pid>.db` and returns the copy's path.
export function copyFrameworkDb( shared, dir, pid = process.pid ) {
	const file = path.join( dir, `${ PREFIX }${ pid }.db` );
	fs.rmSync( file, { force: true } );
	const db = new DatabaseSync( shared, { readOnly: true, timeout: 60000 } );
	try {
		db.exec( `VACUUM INTO '${ file.replace( /'/g, "''" ) }'` );
	} finally {
		db.close();
	}
	return file;
}

// Gives this run its own copy when it is a run command and no copy is named. Returns the copy's path, or null.
export function useRunCopy( { env = process.env, argv = process.argv, dir = os.tmpdir(), shared = sharedFrameworkDbPath() } = {} ) {
	if ( env.SGS_FRAMEWORK_DB || ! isRunCommand( argv ) ) {
		return null;
	}
	removeOrphanCopies( dir );
	const file = copyFrameworkDb( shared, dir );
	env.SGS_FRAMEWORK_DB = file;
	process.on( 'exit', () => removeCopy( file ) );
	return file;
}

// Removes a run's copy and its WAL, shared-memory and journal files. Returns the files it could not remove. On Windows the
// run's own open database connection holds the copy at exit (EPERM, EBUSY), and a throw there would end a finished run with
// exit 1; a copy left behind is removed by the next run's removeOrphanCopies once this process is gone.
export function removeCopy( file, rm = fs.rmSync ) {
	const kept = [];
	for ( const end of [ '', '-wal', '-shm', '-journal' ] ) {
		try {
			rm( file + end, { force: true } );
		} catch {
			kept.push( file + end );
		}
	}
	return kept;
}

useRunCopy();
