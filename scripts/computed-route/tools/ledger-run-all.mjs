#!/usr/bin/env node
// Runs tools/clone-ledger.mjs over every surface of a client, several at a time, and prints the wall-clock time.
//   node scripts/computed-route/tools/ledger-run-all.mjs <client> --site <scratch copy | url> --records <build dir> --out <run dir>
//        [--parallel n] [--only a,b] [--config <ledger-run.json>] [--draft-url <url>] [--prime-site <scratch copy address>]
//        [--pages n] [--widths 375,768,...] [--states a,b] [--focus-active] [--expand] [--scrolled] [--motion] [--cart] [--visible] [--bisect lo-hi,lo-hi] [--no-hover]
// The last line's flags go to every surface's clone-ledger.mjs as they are (the widths and states it reads, the element states, the expanders opened,
// the scrolled page, the entrances sampled); tools/sweep-matrix.mjs is the caller that sets them all.
// Surfaces: one per folder of <records>/qa/fill. Writes <run dir>/<surface>/ledger.json (what ledger-compare.mjs and
// register-status.mjs read) and <run dir>/<surface>.log. --config (default <records>/qa/ledger-run.json) names, per surface, the
// draft route and live page a page-less surface is read at: { "surfaces": { "<slug>": { "route": "<draft route>", "live": "<path on the site>" } } }
// (a page surface is found through page-map.json; a header, footer or other site-wide part is read on the home page). Each surface is
// read at rest and in every state its walker config holds (an overlay opened, a scrolled header, a sent form) and in the states --config
// declares for it (tools/clone-ledger.mjs, lib/ledger-states.mjs). A surface whose live side needs a product in the basket is read only with
// --prime-site <a scratch copy>: priming writes a session, so it never runs on --site; without it that surface fails (exit 3, no ledger).
// The order confirmation shows only at a real order's address: --order-site <scratch copy name> makes one test order there for the read and
// deletes it after (lib/order-address.mjs); without it that surface fails, never read at an order that no longer exists.
// --mock-basket <n>: the live side's basket read is answered in the browser with n items (lib/ledger-cart.mjs), so a surface that needs a basket is read with items and
// nothing is written to the site (no priming).
// --parallel n: surfaces at once, each a browser of its own (default SURFACES_AT_ONCE, one on a hosted site, which refuses bursts of automated loads).
// --pages n: pages open at once across all of them (lib/page-slots.mjs; default what the machine's free memory holds, on a hosted site HOSTED_PAGES). Exit 0 when every surface ran, 1 when one failed (its log is named).
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { pageCeiling, SLOT_DIR_VAR } from '../lib/page-slots.mjs';
import { isOrderSurface } from '../lib/order-address.mjs';
import { deleteTestOrdersPhp, testOrderPhp } from '../lib/site-build-apply.mjs';
import { wpEvalRunner } from '../lib/calibration-refs.mjs';
import { SCRATCH_NAME, readTargets, targetOf } from '../lib/site-targets.mjs';

// Surfaces read at once: each holds a browser of its own, so few; the pages they read side by side are shared out between them.
const SURFACES_AT_ONCE = 3;
const HOSTED_PAGES = 3;
// A surface's read that says nothing for this long is stopped (every page read has its own shorter limit, so this ends only a hang outside one).
const SILENT_LIMIT_MS = Number( process.env.SGS_LEDGER_SILENT_S || 1500 ) * 1000;

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const client = argv[ 0 ] && ! argv[ 0 ].startsWith( '--' ) ? argv[ 0 ] : null;
if ( ! client || ! flag( '--site' ) || ! flag( '--records' ) || ! flag( '--out' ) ) {
	console.error( 'usage: ledger-run-all.mjs <client> --site <scratch copy | url> --records <build dir> --out <run dir> [--parallel n] [--only a,b] [--config file] [--draft-url url] [--prime-site url] [--order-site local-mediatest-name]' );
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

// The clone-ledger flags passed on as given.
const VALUE_FLAGS = [ '--widths', '--states', '--bisect', '--mock-basket' ];
const local = /^local-|\/\/(?:localhost|127\.0\.0\.1)[:/]/.test( `${ site }/` );
const pages = Number( flag( '--pages' ) ) || ( local ? pageCeiling() : HOSTED_PAGES );
const slotDir = process.env[ SLOT_DIR_VAR ] || path.join( out, '.slots' );
const PASS = [ ...VALUE_FLAGS, '--focus-active', '--expand', '--scrolled', '--motion', '--cart', '--visible', '--no-hover' ];
const flagsFor = ( s ) => {
	const c = config.surfaces?.[ s ] ?? {};
	return [ ...( c.route ? [ '--route', c.route ] : [] ), ...( c.live && /^https?:/.test( site ) ? [ '--live-url', `${ site.replace( /\/+$/, '' ) }${ c.live }` ] : [] ), ...( flag( '--draft-url' ) ? [ '--draft-url', flag( '--draft-url' ) ] : [] ), ...PASS.flatMap( ( f ) => ( argv.includes( f ) ? ( VALUE_FLAGS.includes( f ) ? [ f, flag( f ) ] : [ f ] ) : [] ) ), ...( flag( '--prime-site' ) ? [ '--prime-site', flag( '--prime-site' ) ] : [] ), ...( fs.existsSync( configFile ) ? [ '--config', configFile ] : [] ) ];
};
// The read's own test order (its address goes before the config's: clone-ledger reads the first --live-url), under its own mark so a site run's order is never deleted with it.
const ORDER_META = '_sgs_ledger_test_order';
const manifest = JSON.parse( fs.readFileSync( path.join( records, 'surfaces.json' ), 'utf8' ) );
const orderSurfaces = surfaces.filter( ( s ) => isOrderSurface( manifest[ s ] ) );
const orderSite = flag( '--order-site' );
if ( orderSite && ! SCRATCH_NAME.test( orderSite ) ) {
	console.error( `--order-site ${ orderSite } is not a scratch copy (local-mediatest*): a test order is made only on one` );
	process.exit( 2 );
}
const orderPhp = orderSite && orderSurfaces.length ? wpEvalRunner( targetOf( orderSite, readTargets() ), orderSite, path.resolve( HERE, '../../..' ) ) : null;
function makeOrder() {
	try {
		return JSON.parse( String( orderPhp( testOrderPhp( { meta: ORDER_META } ) ) ).trim().split( /\r?\n/ ).pop() );
	} catch ( e ) {
		return { error: `the test order was not made on ${ orderSite }: ${ String( e.message || e ).split( '\n' )[ 0 ] }` };
	}
}
const order = orderPhp ? makeOrder() : null;
const orderUrl = order?.url ? new URL( `${ new URL( order.url ).pathname }${ new URL( order.url ).search }`, flag( '--prime-site', /^https?:/.test( site ) ? site : order.url ) ).href : null;
const run = ( s ) => orderSurfaces.includes( s ) && ! orderUrl ? Promise.resolve( noOrder( s ) ) : new Promise( ( resolve ) => {
	const t0 = Date.now();
	const log = fs.createWriteStream( path.join( out, `${ s }.log` ) );
	const p = spawn( process.execPath, [ path.join( HERE, 'clone-ledger.mjs' ), client, '--surface', s, '--site', site, '--records', records, ...( orderSurfaces.includes( s ) ? [ '--live-url', orderUrl ] : [] ), ...flagsFor( s ), '--pages', String( pages ), '--out', path.join( out, s ) ], { stdio: [ 'ignore', 'pipe', 'pipe' ], env: { ...process.env, [ SLOT_DIR_VAR ]: slotDir } } );
	p.stdout.pipe( log, { end: false } );
	p.stderr.pipe( log, { end: false } );
	let silent;
	const heard = () => {
		clearTimeout( silent );
		silent = setTimeout( () => {
			log.write( `STOPPED ${ s }: nothing heard for ${ SILENT_LIMIT_MS / 1000 } s; the lines above say which read was last\n` );
			p.kill();
		}, SILENT_LIMIT_MS );
	};
	heard();
	p.stdout.on( 'data', heard );
	p.stderr.on( 'data', heard );
	p.on( 'close', ( code ) => {
		clearTimeout( silent );
		log.end();
		resolve( { s, code: code ?? 1, seconds: Math.round( ( Date.now() - t0 ) / 1000 ) } );
	} );
} );

function noOrder( s ) {
	fs.writeFileSync( path.join( out, `${ s }.log` ), `${ order?.error ?? 'the order confirmation shows only at a real order\'s address: pass --order-site <scratch copy name>' }\n` );
	return { s, code: 3, seconds: 0 };
}

const started = Date.now();
const queue = [ ...surfaces ];
const done = [];
try {
	await Promise.all( Array.from( { length: Number( flag( '--parallel', local ? SURFACES_AT_ONCE : 1 ) ) }, async () => {
		while ( queue.length ) {
			done.push( await run( queue.shift() ) );
		}
	} ) );
} finally {
	orderPhp?.( deleteTestOrdersPhp( { meta: ORDER_META } ) );
}
const failed = done.filter( ( d ) => 0 !== d.code );
done.sort( ( a, b ) => a.s.localeCompare( b.s ) ).forEach( ( d ) => console.log( `${ d.s }: ${ 0 === d.code ? 'ok' : `FAILED (see ${ path.join( out, `${ d.s }.log` ) })` } ${ d.seconds }s` ) );
console.log( `${ surfaces.length } surfaces, ${ failed.length } failed, ${ Math.round( ( Date.now() - started ) / 1000 ) }s wall clock (${ done.reduce( ( n, d ) => n + d.seconds, 0 ) }s of work)` );
process.exit( failed.length ? 1 : 0 );
