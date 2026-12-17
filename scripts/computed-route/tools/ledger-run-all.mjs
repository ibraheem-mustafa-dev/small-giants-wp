#!/usr/bin/env node
// Runs tools/clone-ledger.mjs over every surface of a client, several at a time, and prints the wall-clock time.
//   node scripts/computed-route/tools/ledger-run-all.mjs <client> --site <scratch copy | url> --records <build dir> --out <run dir>
//        [--parallel n] [--only a,b] [--config <ledger-run.json>] [--draft-url <url>] [--prime-site <scratch copy address>]
// Surfaces: one per folder of <records>/qa/fill. Writes <run dir>/<surface>/ledger.json (what ledger-compare.mjs and
// register-status.mjs read) and <run dir>/<surface>.log. --config (default <records>/qa/ledger-run.json) names, per surface, the
// draft route and live page a page-less surface is read at: { "surfaces": { "<slug>": { "route": "<draft route>", "live": "<path on the site>" } } }
// (a page surface is found through page-map.json; a header, footer or other site-wide part is read on the home page). Each surface is
// read at rest and in every state its walker config holds (an overlay opened, a scrolled header, a sent form) and in the states --config
// declares for it (tools/clone-ledger.mjs, lib/ledger-states.mjs). A surface whose live side needs a product in the basket is read only with
// --prime-site <a scratch copy>: priming writes a session, so it never runs on --site; without it that surface fails (exit 3, no ledger).
// --parallel n: surfaces at once (default: lib/worker-pool.mjs::siteCeiling, every logical processor the memory holds on a local scratch copy and three on a hosted
// site, which refuses bursts of automated loads). Exit 0 when every surface ran, 1 when one failed (its log is named).
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { siteCeiling } from '../lib/worker-pool.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const client = argv[ 0 ] && ! argv[ 0 ].startsWith( '--' ) ? argv[ 0 ] : null;
if ( ! client || ! flag( '--site' ) || ! flag( '--records' ) || ! flag( '--out' ) ) {
	console.error( 'usage: ledger-run-all.mjs <client> --site <scratch copy | url> --records <build dir> --out <run dir> [--parallel n] [--only a,b] [--config file] [--draft-url url] [--prime-site url]' );
	process.exit( 2 );
}
const records = path.resolve( flag( '--records' ) );
const out = path.resolve( flag( '--out' ) );
const site = flag( '--site' );
const configFile = flag( '--config', path.join( records, 'qa', 'ledger-run.json' ) );
const config = fs.existsSync( configFile ) ? JSON.parse( fs.readFileSync( configFile, 'utf8' ) ) : { surfaces: {} };
const all = fs.readdirSync( path.join( records, 'qa', 'fill' ), { withFileTypes: true } ).filter( ( d ) => d.isDirectory() ).map( ( d ) => d.name ).sort();
const only = flag( '--only' )?.split( ',' );
const surfaces = only ? all.filter( ( s ) => only.includes( s ) ) : all;
fs.mkdirSync( out, { recursive: true } );

const flagsFor = ( s ) => {
	const c = config.surfaces?.[ s ] ?? {};
	return [ ...( c.route ? [ '--route', c.route ] : [] ), ...( c.live && /^https?:/.test( site ) ? [ '--live-url', `${ site.replace( /\/+$/, '' ) }${ c.live }` ] : [] ), ...( flag( '--draft-url' ) ? [ '--draft-url', flag( '--draft-url' ) ] : [] ), ...( flag( '--prime-site' ) ? [ '--prime-site', flag( '--prime-site' ) ] : [] ), ...( fs.existsSync( configFile ) ? [ '--config', configFile ] : [] ) ];
};
const run = ( s ) => new Promise( ( resolve ) => {
	const t0 = Date.now();
	const log = fs.createWriteStream( path.join( out, `${ s }.log` ) );
	const p = spawn( process.execPath, [ path.join( HERE, 'clone-ledger.mjs' ), client, '--surface', s, '--site', site, '--records', records, ...flagsFor( s ), '--out', path.join( out, s ) ], { stdio: [ 'ignore', 'pipe', 'pipe' ] } );
	p.stdout.pipe( log, { end: false } );
	p.stderr.pipe( log );
	p.on( 'close', ( code ) => resolve( { s, code, seconds: Math.round( ( Date.now() - t0 ) / 1000 ) } ) );
} );

const started = Date.now();
const queue = [ ...surfaces ];
const done = [];
await Promise.all( Array.from( { length: Number( flag( '--parallel', siteCeiling( site ) ) ) }, async () => {
	while ( queue.length ) {
		done.push( await run( queue.shift() ) );
	}
} ) );
const failed = done.filter( ( d ) => 0 !== d.code );
done.sort( ( a, b ) => a.s.localeCompare( b.s ) ).forEach( ( d ) => console.log( `${ d.s }: ${ 0 === d.code ? 'ok' : `FAILED (see ${ path.join( out, `${ d.s }.log` ) })` } ${ d.seconds }s` ) );
console.log( `${ surfaces.length } surfaces, ${ failed.length } failed, ${ Math.round( ( Date.now() - started ) / 1000 ) }s wall clock (${ done.reduce( ( n, d ) => n + d.seconds, 0 ) }s of work)` );
process.exit( failed.length ? 1 : 0 );
