// Temporary folders of a test process. Every folder it makes with `mkdtemp` under the system temp folder (the tests' own, and those of
// the route code they call) is removed when the process ends, a failed run included. SGS_KEEP_TEST_TEMP=1 keeps them for debugging.
// Preloaded by tools/browser-ceilings.mjs (every test process) and tools/mutate.mjs. Folders at a fixed name (the replay recordings and
// the fixture database copies that later runs reuse) are not made with `mkdtemp` and stay. A child process a test spawns is not covered.
// Windows cannot delete an open file and tests leave their databases open, so a database opened in one of these folders is closed first.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const made = new Set();
const databases = new Set();
const inTemp = ( file ) => {
	const within = path.relative( os.tmpdir(), String( file ) );
	return !! within && ! within.startsWith( '..' ) && ! path.isAbsolute( within );
};
const note = ( dir ) => {
	inTemp( dir ) && made.add( path.resolve( String( dir ) ) );
	return dir;
};

if ( ! process.env.SGS_KEEP_TEST_TEMP ) {
	const { mkdtempSync, mkdtemp } = fs;
	const later = fs.promises.mkdtemp;
	fs.mkdtempSync = ( ...a ) => note( mkdtempSync( ...a ) );
	fs.promises.mkdtemp = async ( ...a ) => note( await later( ...a ) );
	fs.mkdtemp = ( ...a ) => {
		const done = a.pop();
		mkdtemp( ...a, ( error, dir ) => done( error, error ? dir : note( dir ) ) );
	};
	// A database is noted at its first statement: `node:sqlite` gives no way to replace the constructor other modules import.
	for ( const name of [ 'exec', 'prepare' ] ) {
		const statement = DatabaseSync.prototype[ name ];
		DatabaseSync.prototype[ name ] = function ( ...a ) {
			databases.add( this );
			return statement.apply( this, a );
		};
	}
	syncBuiltinESMExports();
	process.on( 'exit', () => {
		for ( const dir of made ) {
			try {
				databases.forEach( ( db ) => db.isOpen && path.resolve( db.location() || '.' ).startsWith( dir + path.sep ) && db.close() );
				fs.rmSync( dir, { recursive: true, force: true, maxRetries: 3 } );
			} catch {
				// A file in it is still open: the folder stays, and the run's verdict is unchanged.
			}
		}
	} );
}
