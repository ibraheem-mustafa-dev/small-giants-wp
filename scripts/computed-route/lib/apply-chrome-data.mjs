// Client data the chrome, drawer and motion families read: `sites/<client>/build/skeleton/*.inventory.json`, the draft's
// elements with their boxes at each width (`inventory`: every file's `elements`, in file order; `inventories`: each
// surface's own, by surface name), and `injectedSvgs`, the markup of every SVG file the draft's code injects into an element
// (the inventory's `injected` sources, read from `sites/<client>/handoff/`), by its source path. A client without a file
// gets no-setting rows, never a guess.
import fs from 'node:fs';
import path from 'node:path';
import { svgMarkup } from './fill-injected-svg.mjs';

const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );

// The draft template numbers the drawer-only panel versions draw themselves: every draft element the skeleton of a surface named as a
// panel's `drawerTwin` (surfaces.json, lib/manifest-build.mjs) takes its blocks from.
function carriedByDrawerVersions( buildDir ) {
	const out = new Set();
	const walk = ( list ) => [].concat( list || [] ).forEach( ( n ) => {
		const tpl = /\/(\d+)#\d+$/.exec( String( n?.draftRef?.tpl ?? '' ) )?.[ 1 ];
		tpl && out.add( tpl );
		walk( n?.innerBlocks );
	} );
	for ( const entry of Object.values( readJson( path.join( buildDir, 'surfaces.json' ) ) || {} ) ) {
		entry?.drawerTwin && walk( readJson( path.join( buildDir, 'skeleton', `${ entry.drawerTwin }.skeleton.json` ) ) );
	}
	return out;
}

export function loadClientData( repo, client ) {
	const dir = path.join( repo, 'sites', client, 'build' );
	const skeletonDir = path.join( dir, 'skeleton' );
	const handoff = path.join( repo, 'sites', client, 'handoff' );
	const files = fs.existsSync( skeletonDir ) ? fs.readdirSync( skeletonDir ).filter( ( f ) => f.endsWith( '.inventory.json' ) ).sort() : [];
	const inventories = Object.fromEntries( files.map( ( f ) => [ f.replace( /\.inventory\.json$/, '' ), readJson( path.join( skeletonDir, f ) )?.elements ?? [] ] ) );
	const inventory = Object.values( inventories ).flat();
	const sources = [ ...new Set( inventory.flatMap( ( e ) => Object.values( e.injected || {} ).map( ( v ) => v?.source ) ).filter( Boolean ) ) ].sort();
	const injectedSvgs = Object.fromEntries( sources.map( ( s ) => [ s, path.join( handoff, s ) ] ).filter( ( [ , f ] ) => fs.existsSync( f ) ).map( ( [ s, f ] ) => [ s, svgMarkup( fs.readFileSync( f, 'utf8' ) ) ] ) );
	return { inventory, inventories, injectedSvgs, drawerCarried: carriedByDrawerVersions( dir ) };
}
