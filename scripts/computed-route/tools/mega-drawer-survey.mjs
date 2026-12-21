#!/usr/bin/env node
// Says, for each mega menu item of a client's draft, how its drawer copy is drawn and which path the route takes for it
// (lib/mega-drawer-version.mjs, Spec 36 FR-36-34). Read-only.
//   node scripts/computed-route/tools/mega-drawer-survey.mjs <client> [--root <repo>] [--json]
// Items are the surfaces of sites/<client>/build/surfaces.json whose intake skeleton is a `menu`. The drawer's panel copies come from
// the client's skeleton (lib/apply-skeleton.mjs::loadSkeleton), whose drawer surface names each copy's panel node and its templates.
//   separate  the drawer copy has templates of its own: two versions (bar blocks marked bar, drawer copy marked drawer), no drawer* setting
//   same      the drawer copy reuses the bar's templates: one version, restyled by the drawer* settings
//   none      the drawer draws no panel copy of the item (a plain link): nothing to version
//   unjudged  the skeleton lacks the bar or the copy: the drawer* path stays
// Exit 0; 2 on a usage error.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadSkeleton } from '../lib/apply-skeleton.mjs';
import { versionSurvey } from '../lib/mega-drawer-version.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );

// The mega surfaces of a client: [ { name } ] from surfaces.json and intake.json.
export function megaSurfaces( { surfaces, intake } ) {
	return Object.entries( surfaces ).filter( ( [ , s ] ) => 'menu' === intake?.skeletons?.[ s.intakeSurface ]?.kind ).map( ( [ name ] ) => ( { name } ) );
}

export function survey( { repo = REPO, client } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const surfaces = readJson( path.join( build, 'surfaces.json' ) );
	const intake = readJson( path.join( build, 'intake', 'intake.json' ) );
	return versionSurvey( { skeleton: loadSkeleton( repo, client ), surfaces: megaSurfaces( { surfaces, intake } ) } );
}

if ( import.meta.url === `file://${ process.argv[ 1 ].replace( /\\/g, '/' ) }` || process.argv[ 1 ]?.endsWith( 'mega-drawer-survey.mjs' ) ) {
	const args = process.argv.slice( 2 );
	const client = args.find( ( a ) => ! a.startsWith( '--' ) && args[ args.indexOf( a ) - 1 ] !== '--root' );
	if ( ! client ) {
		console.error( 'usage: mega-drawer-survey.mjs <client> [--root <repo>] [--json]' );
		process.exit( 2 );
	}
	const rootAt = args.indexOf( '--root' );
	const rows = survey( { repo: rootAt >= 0 ? path.resolve( args[ rootAt + 1 ] ) : REPO, client } );
	if ( args.includes( '--json' ) ) {
		console.log( JSON.stringify( rows, null, 2 ) );
	} else {
		rows.forEach( ( r ) => console.log( `${ client }  ${ r.surface.padEnd( 24 ) } ${ r.version.padEnd( 9 ) } ${ r.why }` ) );
		rows.length || console.log( `${ client }  no mega menu surface` );
	}
}
