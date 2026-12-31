// The site check as a site run's last stage (Spec 48 §3.7): every check after a whole-site run, those pages' links and forms after a
// run of a few (--only). It runs on a local copy only, and its result sits in the run's status like any other stage's.
import fs from 'fs';
import path from 'path';
import { isLocalBase } from './site-check-safety.mjs';

export const SITE_CHECK = 'site-check';

// What the stage says of a result.json: the failed checks with their counts and first failing subjects, else how many passed.
export function siteCheckDetail( result, file ) {
	const failed = result.checks.filter( ( c ) => 'fail' === c.status ).map( ( c ) => {
		const items = c.items.filter( ( i ) => 'fail' === i.status );
		return `${ c.id } ${ items.length } (${ items.slice( 0, 2 ).map( ( i ) => i.subject ).join( ', ' ) })`;
	} );
	const said = failed.length ? `failed: ${ failed.join( '; ' ) }` : `${ result.checks.filter( ( c ) => 'pass' === c.status ).length } check(s) passed, none failed`;
	return `${ said.slice( 0, 340 ) }; ${ file }`;
}

// { ok, detail, na } for the run's status. `keys` are the run's surfaces, `only` its --only list (null: the whole site), `dir` its
// folder and `run( cmd, args, { logFile } )` its command runner.
export async function siteCheckStage( { repo, client, site, base, keys, only, dir, run } ) {
	if ( ! isLocalBase( base ) ) {
		return { ok: true, na: true, detail: 'the site check runs on a local copy only' };
	}
	const out = path.join( dir, SITE_CHECK );
	const few = only ? [ '--only', 'links,forms', '--pages', keys.join( ',' ) ] : [];
	const done = await run( process.execPath, [ 'scripts/computed-route/site-check.mjs', client, '--site', site, '--repo', repo, '--out', out, ...few ], { logFile: path.join( dir, `${ SITE_CHECK }.log` ) } );
	const file = path.join( out, 'result.json' );
	if ( ! fs.existsSync( file ) ) {
		return { ok: false, na: false, detail: `the site check wrote no result (exit ${ done.code }): ${ done.tail }`.slice( 0, 500 ) };
	}
	return { ok: 0 === done.code, na: false, detail: siteCheckDetail( JSON.parse( fs.readFileSync( file, 'utf8' ) ), path.relative( repo, path.join( out, 'result.md' ) ).split( path.sep ).join( '/' ) ) };
}
