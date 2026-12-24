// The site-wide settings a run read, applied to the clone's own site (Spec 48 FR-48-63, FR-48-87). A stage that reads a value
// belonging to the whole site writes it into its run folder, never onto one block: `theme-snapshot.patch.json` (the theme's
// design tokens: Fill's focus ring and scroll bar, the toast read's `settings.custom.toast.*`) and `site-options.json`
// (WordPress options). This step, run once after the builds and before any Solve, puts every such file of the run into effect:
//   - the patches are replayed in surface order into one (lib/fill-state-tokens.mjs::createPatch: a declared value beats one
//     the browser computed), merged into `sites/<client>/theme-snapshot.json` and laid over the site's user global styles;
//   - a run on some of the client's surfaces settles each value it read as the full run does: the surfaces outside the run have a say
//     through their newest Fill (`settlingFolders`), but only on the values this run's own surfaces read;
//   - a value the browser computed never replaces one the snapshot already holds from the draft (its section says
//     `source: "draft"`), and a colour or shadow equal to the held one keeps the held form (a palette reference stays a reference);
//   - the option files are promoted into `sites/<client>/build/site-options.json` and each option that differs is written.
// A protected site (every live and reference site) is refused before anything is written (lib/site-targets.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { createPatch } from './fill-state-tokens.mjs';
import { listItems } from './css-equivalence/values.mjs';
import { shadowParts } from './motion-shadow.mjs';
import { parseColour, slugColourOf, toHex } from './normalise.mjs';
import { planSiteOptions, promoteSiteOptions, readSiteOptions, readStoredOptions } from './site-build-options.mjs';
import { assertUnprotected } from './site-targets.mjs';

export const SNAPSHOT_PATCH = 'theme-snapshot.patch.json';
export const OPTION_FILE = 'site-options.json';

const PRESET = /var\(\s*--wp--preset--color--([a-z0-9-]+)\s*\)/g;
const isObject = ( v ) => !! v && 'object' === typeof v && ! Array.isArray( v );
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );
const at = ( tree, keys ) => keys.reduce( ( node, k ) => ( isObject( node ) ? node[ k ] : undefined ), tree );

// Every leaf of a patch as [ keys, value ]; a list is one value.
const leaves = ( node, keys = [] ) => ( isObject( node ) && Object.keys( node ).length ? Object.entries( node ).flatMap( ( [ k, v ] ) => leaves( v, [ ...keys, k ] ) ) : [ [ keys, node ] ] );

// The folders `runSettings` replays, in surfaces.json order (`keys`, every surface of the client): the run's own Fill folders (`running`: Map
// key -> folder), and for a surface outside the run its newest Fill (`fillDirOf( key )`, null for none), marked `settles`, when `sameDraft( key )`
// says it was filled from today's draft. Two surfaces can read one site token differently (a 3px and a 2px button press) and the first
// surface keeps it, so a run of the second alone would otherwise change the token for the whole site.
export const settlingFolders = ( { keys, running, fillDirOf, sameDraft } ) => keys.flatMap( ( from ) => {
	if ( running.has( from ) ) {
		return [ { dir: running.get( from ), from } ];
	}
	const dir = fillDirOf( from );
	return dir && sameDraft( from ) ? [ { dir, from, settles: true } ] : [];
} );

// The run's patch files as one: `folders` [ { dir, from, settles? } ] in replay order. A `settles` folder speaks only on the paths another folder
// sets, and its option files stay out. The paths Fill read from computed style (its
// report's `snapshotPatch` entries marked `browser`) are marked here too. { entries: [ { path, value, browser? } ], conflicts, options: [ file ] }.
export function runSettings( folders ) {
	const patch = createPatch();
	const options = [];
	const read = folders.map( ( f ) => {
		const file = path.join( f.dir, SNAPSHOT_PATCH );
		return { ...f, tokens: fs.existsSync( file ) ? leaves( readJson( file ) ) : [] };
	} );
	const own = new Set( read.filter( ( f ) => ! f.settles ).flatMap( ( f ) => f.tokens.map( ( [ keys ] ) => keys.join( '.' ) ) ) );
	for ( const { dir, from, settles, tokens } of read ) {
		const said = settles ? tokens.filter( ( [ keys ] ) => own.has( keys.join( '.' ) ) ) : tokens;
		if ( said.length ) {
			const report = path.join( dir, 'fill-report.json' );
			const computed = new Set( ( fs.existsSync( report ) ? readJson( report ).snapshotPatch?.entries || [] : [] ).filter( ( e ) => e.browser ).map( ( e ) => e.path ) );
			for ( const [ keys, value ] of said ) {
				patch.set( keys, value, { from, ...( computed.has( keys.join( '.' ) ) ? { browser: true } : {} ) } );
			}
		}
		const option = path.join( dir, OPTION_FILE );
		! settles && fs.existsSync( option ) && options.push( option );
	}
	return { entries: patch.entries, conflicts: patch.conflicts, options };
}

// What a colour or shadow token paints, in one form: a colour as hex, a shadow as each one's inset, lengths and hex colour. A palette or
// colour-role reference is its colour in the snapshot. Null for any other value, and for a reference the snapshot does not hold.
export function paintedAs( value, snapshot ) {
	const { color, custom } = snapshot.settings || {};
	const held = { roles: custom?.colourRoles, palette: ( color?.palette || [] ).map( ( t ) => ( { slug: t.slug, colour: parseColour( t.color ) } ) ) };
	const colourOf = ( slug ) => slugColourOf( held, slug );
	const text = String( value ).replace( PRESET, ( whole, slug ) => ( colourOf( slug ) ? toHex( colourOf( slug ) ) : whole ) ).trim();
	const hex = ( c ) => ( parseColour( c ) ? toHex( parseColour( c ) ) : null );
	if ( hex( text ) ) {
		return hex( text );
	}
	const shadows = listItems( text ).map( shadowParts );
	return shadows.length && shadows.every( ( p ) => p && hex( p.colour ) ) ? JSON.stringify( shadows.map( ( p ) => [ p.inset, p.x, p.y, p.blur, p.spread, hex( p.colour ) ] ) ) : null;
}

const fromDraft = ( snapshot, keys ) => keys.some( ( k, i ) => 'draft' === at( snapshot, keys.slice( 0, i ) )?.source );

// The entries laid over the client's snapshot: { snapshot (a new object), patch (what the site's styles take), changed (paths
// whose snapshot value differs), held ([ { path, kept, dropped } ] browser values that left the draft's own alone) }.
export function mergeSettings( snapshot, entries ) {
	const next = structuredClone( snapshot );
	const patch = {};
	const changed = [];
	const held = [];
	const put = ( tree, keys, value ) => {
		let node = tree;
		for ( const k of keys.slice( 0, -1 ) ) {
			node = node[ k ] = isObject( node[ k ] ) ? node[ k ] : {};
		}
		node[ keys.at( -1 ) ] = value;
	};
	for ( const { path: name, value, browser } of entries ) {
		const keys = name.split( '.' );
		const current = at( snapshot, keys );
		const paint = undefined === current ? null : paintedAs( value, snapshot );
		const equal = JSON.stringify( current ) === JSON.stringify( value ) || ( null !== paint && paint === paintedAs( current, snapshot ) );
		if ( ! equal && browser && undefined !== current && fromDraft( snapshot, keys ) ) {
			held.push( { path: name, kept: current, dropped: value } );
		} else if ( ! equal ) {
			put( next, keys, value );
			changed.push( name );
		}
		put( patch, keys, at( next, keys ) );
	}
	return { snapshot: next, patch, changed, held };
}

// The PHP that lays `patch` over the site's user global styles (the layer above the theme's theme.json), objects merged key
// by key, and purges the cached styles. Prints { post } or { error }.
export const globalStylesPhp = ( patch ) => `kses_remove_filters();
$patch = json_decode( base64_decode( '${ Buffer.from( JSON.stringify( patch ) ).toString( 'base64' ) }' ) );
$id = WP_Theme_JSON_Resolver::get_user_global_styles_post_id();
$post = $id ? get_post( $id ) : null;
if ( ! $post ) { echo wp_json_encode( array( 'error' => 'the site has no user global styles post' ) ); return; }
$data = json_decode( $post->post_content );
if ( ! is_object( $data ) ) { $data = new stdClass(); }
$merge = function ( $into, $from ) use ( &$merge ) {
	foreach ( get_object_vars( $from ) as $k => $v ) {
		$into->$k = is_object( $v ) && isset( $into->$k ) && is_object( $into->$k ) ? $merge( $into->$k, $v ) : $v;
	}
	return $into;
};
$data = $merge( $data, $patch );
if ( ! isset( $data->version ) ) { $data->version = WP_Theme_JSON::LATEST_SCHEMA; }
$data->isGlobalStylesUserThemeJSON = true;
$done = wp_update_post( wp_slash( array( 'ID' => $id, 'post_content' => wp_json_encode( $data ) ) ), true );
if ( is_wp_error( $done ) ) { echo wp_json_encode( array( 'error' => $done->get_error_message() ) ); return; }
wp_clean_theme_json_cache();
do_action( 'litespeed_purge_all' );
echo wp_json_encode( array( 'post' => $id ) );`;

// Applies the run's site-wide files to `site`. `folders`: runSettings'. Returns { none: true } when the run wrote no such
// file, else { tokens (paths applied), changed, held, conflicts, options (option names written) }. Throws before any write on
// a protected site, and on a styles write the site refuses.
export function applyRunSettings( { repo, client, site, targets, folders, runPhp, wp } ) {
	const read = runSettings( folders );
	if ( ! read.entries.length && ! read.options.length ) {
		return { none: true };
	}
	assertUnprotected( site, targets );
	const out = { tokens: read.entries.map( ( e ) => e.path ), changed: [], held: [], conflicts: read.conflicts, options: [] };
	const file = path.join( repo, 'sites', client, 'theme-snapshot.json' );
	if ( read.entries.length ) {
		const merged = mergeSettings( readJson( file ), read.entries );
		merged.changed.length && fs.writeFileSync( file, `${ JSON.stringify( merged.snapshot, null, 2 ) }\n` );
		const said = String( runPhp( globalStylesPhp( merged.patch ) ) );
		const reply = said.includes( '{' ) ? JSON.parse( said.slice( said.indexOf( '{' ) ) ) : { error: `it printed no JSON: ${ said.slice( 0, 200 ) }` };
		if ( ! reply.post ) {
			throw new Error( `the site's global styles were not written: ${ reply.error }` );
		}
		Object.assign( out, { changed: merged.changed, held: merged.held } );
	}
	if ( read.options.length ) {
		const names = new Set();
		for ( const from of read.options ) {
			promoteSiteOptions( { repo, client, from } );
			[ readJson( from ) ].flat().forEach( ( o ) => names.add( o.option ) );
		}
		const desired = Object.fromEntries( Object.entries( readSiteOptions( repo, client ) ).filter( ( [ name ] ) => names.has( name ) ) );
		for ( const a of planSiteOptions( { desired, stored: readStoredOptions( runPhp, desired ) } ).actions ) {
			wp( [ 'option', 'update', a.name, JSON.stringify( a.value ), '--format=json' ] );
			out.options.push( a.name );
		}
	}
	return out;
}

// The step's line in the run record.
export function settingsDetail( r ) {
	return [
		`${ r.tokens.length } token(s) applied${ r.changed.length ? ` (snapshot changed: ${ r.changed.join( ', ' ) })` : '' }`,
		r.held.length ? `computed values left out for the draft's own: ${ r.held.map( ( h ) => h.path ).join( ', ' ) }` : null,
		r.conflicts.length ? `${ r.conflicts.length } value(s) the surfaces disagree on` : null,
		r.options.length ? `options written: ${ r.options.join( ', ' ) }` : null,
	].filter( Boolean ).join( '; ' );
}
