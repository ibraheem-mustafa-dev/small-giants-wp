// The surfaces manifest generator (Spec 48 section 2): sites/<client>/build/surfaces.json from the confirmed page map.
//   node manifest.mjs <client> --site <secrets name, e.g. indus-test> [--apply] [--repo <root>] [--db <framework db>] [--only <key,key>]
// Without --apply it prints the entries it would write and every row it could not settle, and writes nothing. With
// --apply it writes surfaces.json (entries already there keep every field they have, except the generated `noDraft`
// skip). One of WooCommerce's own pages that the draft has no page for is a named skip (`no-draft-page`), never
// unresolved. Exit 0 done, 1 a row with a match rule left unresolved, 2 usage or an input it cannot use.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildManifest, surfaceKey, templateSurfaces } from './lib/manifest-build.mjs';
import { openDb } from './lib/db.mjs';
import { builtTemplate, readPageMap } from './lib/site-build-map.mjs';
import { stateRows } from './lib/state-vocab.mjs';
import { readTargets } from './lib/site-targets.mjs';

const USAGE = 'usage: node manifest.mjs <client> --site <site> [--apply] [--repo <root>] [--db <file>] [--only <key,key>]';
const usage = ( why ) => {
	console.error( `${ why }\n${ USAGE }` );
	process.exit( 2 );
};

// Flags with a value, flags without, and the one positional (the client).
const VALUE_FLAGS = [ '--site', '--repo', '--db', '--only' ];
const BOOLEAN_FLAGS = [ '--apply' ];
const given = {};
const positional = [];
const argv = process.argv.slice( 2 );
for ( let i = 0; i < argv.length; i++ ) {
	const a = argv[ i ];
	if ( VALUE_FLAGS.includes( a ) ) {
		const value = argv[ i + 1 ];
		( undefined === value || value.startsWith( '--' ) ) && usage( `${ a } needs a value` );
		given[ a ] = value;
		i++;
	} else if ( BOOLEAN_FLAGS.includes( a ) ) {
		given[ a ] = true;
	} else if ( a.startsWith( '--' ) ) {
		usage( `unknown option ${ a }` );
	} else {
		positional.push( a );
	}
}
positional.length > 1 && usage( `unexpected argument "${ positional[ 1 ] }" (the client is the only positional argument)` );
const client = positional[ 0 ];
const site = given[ '--site' ];
! client && usage( 'the client is missing' );
! site && usage( '--site is missing' );

const here = path.dirname( fileURLToPath( import.meta.url ) );
const repo = given[ '--repo' ] || path.resolve( here, '../..' );
const dir = path.join( repo, 'sites', client );
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );
const optional = ( file ) => ( fs.existsSync( file ) ? readJson( file ) : null );

try {
	const target = readTargets()[ site ];
	if ( ! target?.envFile || ! target?.envKey ) {
		throw new Error( `calibration-targets.json has no envFile and envKey for ${ site }` );
	}
	const drafts = readJson( path.join( dir, 'handoff', 'MANIFEST.json' ) ).entry_drafts || [];
	if ( ! drafts.length ) {
		throw new Error( 'handoff/MANIFEST.json entry_drafts names no file; at least one is needed' );
	}
	const vocab = stateRows( given[ '--db' ] ? openDb( given[ '--db' ] ) : null );
	if ( ! vocab.length ) {
		throw new Error( 'the states table of the framework DB has no rows: reseed it (sgs-update-v2.py) so state looks can be read' );
	}
	const outFile = path.join( dir, 'build', 'surfaces.json' );
	const keep = optional( outFile ) || {};
	const rows = readPageMap( path.join( dir, 'build', 'page-map.json' ) );
	const only = given[ '--only' ] ? given[ '--only' ].split( ',' ).filter( Boolean ) : null;
	if ( only ) {
		const valid = [ ...rows.filter( ( r ) => null != r.id || builtTemplate( r ) ).map( surfaceKey ), ...templateSurfaces( rows ).map( ( c ) => c.key ) ];
		const unknown = only.filter( ( k ) => ! valid.includes( k ) );
		unknown.length && usage( `--only names ${ unknown.join( ', ' ) }, which no page-map row with an id generates; valid keys: ${ valid.join( ', ' ) }` );
	}
	const result = buildManifest( {
		client,
		site,
		rows,
		only,
		records: readJson( path.join( dir, 'handoff', 'surfaces.json' ) ).records,
		intake: optional( path.join( dir, 'build', 'intake', 'intake.json' ) ),
		facts: optional( path.join( dir, 'build', 'intake', 'facts.json' ) ),
		target,
		entryFiles: drafts,
		vocab,
		existing: keep,
	} );
	console.log( 'key | target | record | canvas | states' );
	for ( const [ key, e ] of Object.entries( result.entries ) ) {
		const states = Object.entries( e.states ).map( ( [ k, v ] ) => `${ k }=${ v ?? 'null' }` ).join( ', ' );
		console.log( `${ key } | ${ e.target.template ? `template ${ e.target.template }` : e.target.postId } | ${ result.matched[ key ] ?? 'none' } | ${ e.canvas ? 'yes' : 'no' } | ${ states }` );
	}
	Object.entries( result.added ).forEach( ( [ key, f ] ) => console.log( `added to existing ${ key }: ${ f.join( ', ' ) }` ) );
	result.unmatched.forEach( ( u ) => console.log( `${ u.reason } ${ u.key }: ${ u.why }` ) );
	result.pointer.forEach( ( d ) => console.log( `states-pointer ${ d.key }: ${ d.name }` ) );
	result.dropped.forEach( ( d ) => console.log( `states-dropped ${ d.key }: ${ d.name }` ) );
	result.noFacts.forEach( ( u ) => console.log( `states-no-facts ${ u.key }: ${ u.why }; the key names R, item and bp decided [${ u.names.join( ' | ' ) }]` ) );
	result.noIntake.forEach( ( u ) => console.log( `no-intake-surface ${ u.key }: ${ u.why }` ) );
	result.noDraft.forEach( ( u ) => console.log( `no-draft-page ${ u.key }: ${ u.why }` ) );
	result.sameCode.forEach( ( u ) => console.log( `drawer-copy-same-code ${ u.key }: its drawer row (${ u.copy }) draws the panel's own code, so the panel stays one version` ) );
	// An entry for a WooCommerce template no draft surface plays is removed: WooCommerce's own template stands (FR-48-87).
	for ( const u of result.unplayed.filter( ( x ) => Object.hasOwn( keep, x.key ) ) ) {
		console.log( `removed ${ u.key }: ${ u.why }` );
		delete keep[ u.key ];
	}
	// A stale entry building a template that a template copy surface now builds is that surface's earlier key: replaced.
	const replaced = result.stale.filter( ( k ) => keep[ k ]?.target?.template && Object.entries( result.entries ).some( ( [ n, e ] ) => n !== k && e.target?.template === keep[ k ].target.template ) );
	replaced.forEach( ( k ) => {
		console.log( `replaced ${ k }: its ${ keep[ k ].target.template } template is built by ${ Object.keys( result.entries ).find( ( n ) => result.entries[ n ].target?.template === keep[ k ].target.template ) }` );
		delete keep[ k ];
	} );
	result.stale.filter( ( k ) => ! replaced.includes( k ) && Object.hasOwn( keep, k ) ).forEach( ( k ) => console.log( `stale ${ k }: in surfaces.json but not in the page map (kept)` ) );
	result.skipped.forEach( ( s ) => console.log( `skipped ${ s.row }: ${ s.reason }` ) );
	result.disagree.forEach( ( d ) => console.log( `states-disagree ${ d.key }: handoff [${ d.handoff.join( ' | ' ) }] intake [${ d.intake.join( ' | ' ) }]` ) );
	result.unresolved.forEach( ( u ) => console.log( `${ u.reason } ${ u.key }: ${ u.why }` ) );
	if ( given[ '--apply' ] ) {
		fs.writeFileSync( `${ outFile }.tmp`, `${ JSON.stringify( { ...keep, ...result.entries }, null, 2 ) }\n` );
		fs.renameSync( `${ outFile }.tmp`, outFile );
		console.log( `wrote ${ path.relative( repo, outFile ) } (${ Object.keys( result.entries ).length } entries)` );
	} else {
		console.log( 'dry run: re-run with --apply to write' );
	}
	process.exit( result.unresolved.length ? 1 : 0 );
} catch ( e ) {
	console.error( `STOP ${ e.message }` );
	process.exit( 2 );
}
