// The check after a clone, the stage of a site run before its site check (after-clone.mjs), run as its own process so that nothing it does can end the run.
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

// A sign-in for a customer of the site the run built, the newest one with an order: "<cookie name>\t<value>", or nothing where the site has no
// customer. The session ends by itself within hours, and a person who can edit the site is never signed in. A second line gives the thank-you
// page of that customer's newest order: "order\t<address>", for a copy that does not hold the order the walker recorded.
const SIGN_IN = `
$ids = array_filter( get_users( array( 'role' => 'customer', 'fields' => 'ID', 'orderby' => 'ID', 'order' => 'DESC', 'number' => 200 ) ), fn( $id ) => ! user_can( $id, 'edit_posts' ) );
$with = function_exists( 'wc_get_orders' ) ? array_filter( $ids, fn( $id ) => wc_get_orders( array( 'customer_id' => $id, 'limit' => 1, 'return' => 'ids' ) ) ) : array();
$id = (int) ( reset( $with ) ?: reset( $ids ) );
if ( $id ) {
	$ends = time() + 6 * HOUR_IN_SECONDS;
	echo LOGGED_IN_COOKIE . "\\t" . wp_generate_auth_cookie( $id, $ends, 'logged_in', WP_Session_Tokens::get_instance( $id )->create( $ends ) );
	foreach ( function_exists( 'wc_get_orders' ) ? wc_get_orders( array( 'customer_id' => $id, 'type' => 'shop_order', 'limit' => 1 ) ) : array() as $order ) {
		$at = wp_parse_url( $order->get_checkout_order_received_url() );
		echo "\\norder\\t" . $at['path'] . '?' . ( $at['query'] ?? '' );
	}
}`;

// The sign-in written to a file only for the time the check runs. `runPhp` null: the check opens another address than the site this run can sign in to.
export function signInFile( file, runPhp ) {
	try {
		const lines = String( runPhp?.( SIGN_IN ) ?? '' ).split( /\r?\n/ ).map( ( l ) => l.trim() );
		const said = lines.find( ( l ) => /^wordpress_logged_in_\w+\t\S+$/.test( l ) );
		if ( ! said ) {
			return null;
		}
		const order = lines.find( ( l ) => /^order\t\/\S+$/.test( l ) );
		fs.mkdirSync( path.dirname( file ), { recursive: true } );
		fs.writeFileSync( file, `${ [ said, order ].filter( Boolean ).join( '\n' ) }\n` );
		return file;
	} catch ( e ) {
		return null;
	}
}

// Runs the check for one run; { ok, detail }. `run( command, args, { logFile } )` resolves { code, tail }. The result counts only when this
// call wrote it. A result kept in `after-clone/reference` is compared with as well.
export async function checkStage( { repo, client, build, stamp, base, keys, jobs = null, run, logFile, runPhp = null } ) {
	const root = path.join( build, 'qa', 'after-clone' );
	const out = path.join( root, stamp );
	const was = lastResult( root, { before: stamp, keys, site: base } );
	const fixed = path.join( root, 'reference' );
	const since = Date.now();
	const signedIn = signInFile( path.join( out, 'signed-in.txt' ), runPhp );
	const r = await run( 'node', [ 'scripts/computed-route/after-clone.mjs', client, '--repo', repo, '--out', out, '--open', base, '--surfaces', keys.join( ',' ), '--run', stamp, '--within', ...( was ? [ '--was', was ] : [] ), ...( fs.existsSync( path.join( fixed, 'read.json' ) ) ? [ '--reference', fixed ] : [] ), ...( signedIn ? [ '--signed-in', signedIn ] : [] ), ...( jobs ? [ '--jobs', String( jobs ) ] : [] ) ], { logFile } );
	signedIn && fs.rmSync( signedIn, { force: true } );
	const file = path.join( out, 'after-clone.json' );
	const own = ownReport( file, since ) ? readJson( file ) : null;
	if ( own?.broken ) {
		return { ok: false, detail: `the check after the clone did not work: ${ own.broken }. ${ file }` };
	}
	if ( own?.stopped ) {
		return { ok: false, detail: `${ own.stopped }. ${ file }` };
	}
	// 3: it worked, and names what it could not answer for.
	const result = [ 0, 3 ].includes( r.code ) ? own : null;
	if ( ! result ) {
		return { ok: false, detail: `the check after the clone wrote no result (exit ${ r.code }): ${ String( r.tail ).slice( 0, 400 ) }` };
	}
	const w = result.worse;
	return { ok: true, detail: `${ result.partly?.length ? `PARTLY CHECKED (${ result.partly.join( '; ' ) }). ` : '' }${ result.counts.list ?? result.counts.faults } things look different (${ result.counts.faults } values), ${ result.unseen.length } computed values nothing seen explains, ${ w && ! w.unread ? `${ w.rows.length } worse or new since ${ path.basename( was ) }, ${ w.notCompared.length } not compared this time` : 'no earlier result to compare with' }, ${ result.counts.notChecked } things not checked. ${ file }` };
}
