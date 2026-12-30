// The last stage of a site run: the check after a clone (after-clone.mjs), run as its own process so that nothing it does can end the run.
import fs from 'fs';
import path from 'path';

export const CHECK = 'check';
const readJson = ( f ) => {
	try {
		return JSON.parse( fs.readFileSync( f, 'utf8' ) );
	} catch ( e ) {
		return null;
	}
};

// Whether the report on disk was written by the work that started at `since` (ms): an older one answers for nothing.
export const ownReport = ( file, since ) => fs.existsSync( file ) && fs.statSync( file ).mtimeMs >= since - 2000;

// The earlier result a run is compared with: the newest of the same site that read every surface of this one, else the newest.
export function lastResult( root, { before, keys, site = null } ) {
	const all = ( fs.existsSync( root ) ? fs.readdirSync( root ) : [] ).filter( ( n ) => /^\d{4}-\d\d-\d\dT/.test( n ) && n < before ).sort().reverse()
		.map( ( n ) => ( { dir: path.join( root, n ), read: readJson( path.join( root, n, 'read.json' ) ) } ) ).filter( ( r ) => r.read && ( ! site || new URL( r.read.site ).origin === new URL( site ).origin ) );
	return ( all.find( ( r ) => keys.every( ( k ) => r.read.surfaces.includes( k ) ) ) ?? all[ 0 ] )?.dir ?? null;
}

// Runs the check for one run; { ok, detail }. `run( command, args, { logFile } )` resolves { code, tail }. The result counts only when this
// call wrote it. A result kept in `after-clone/reference` is compared with as well.
export async function checkStage( { repo, client, build, stamp, base, keys, jobs = null, run, logFile } ) {
	const root = path.join( build, 'qa', 'after-clone' );
	const out = path.join( root, stamp );
	const was = lastResult( root, { before: stamp, keys, site: base } );
	const fixed = path.join( root, 'reference' );
	const since = Date.now();
	const r = await run( 'node', [ 'scripts/computed-route/after-clone.mjs', client, '--repo', repo, '--out', out, '--open', base, '--surfaces', keys.join( ',' ), '--run', stamp, '--within', ...( was ? [ '--was', was ] : [] ), ...( fs.existsSync( path.join( fixed, 'read.json' ) ) ? [ '--reference', fixed ] : [] ), ...( jobs ? [ '--jobs', String( jobs ) ] : [] ) ], { logFile } );
	const file = path.join( out, 'after-clone.json' );
	const result = 0 === r.code && ownReport( file, since ) ? readJson( file ) : null;
	if ( ! result ) {
		return { ok: false, detail: `the check after the clone wrote no result (exit ${ r.code }): ${ String( r.tail ).slice( 0, 400 ) }` };
	}
	const w = result.worse;
	return { ok: true, detail: `${ result.counts.list ?? result.counts.faults } things look different (${ result.counts.faults } values), ${ result.unseen.length } computed values nothing seen explains, ${ w && ! w.unread ? `${ w.rows.length } worse or new since ${ path.basename( was ) }, ${ w.notCompared.length } not compared this time` : 'no earlier result to compare with' }, ${ result.counts.notChecked } things not checked. ${ file }` };
}
