// Client data the chrome, drawer and motion families read: `sites/<client>/build/skeleton/*.inventory.json`, the draft's
// elements with their boxes at each width (`inventory`: every file's `elements`, in file order; `inventories`: each
// surface's own, by surface name), and `injectedSvgs`, the markup of every SVG file the draft's code injects into an element
// (the inventory's `injected` sources, read from `sites/<client>/handoff/`), by its source path. A client without a file
// gets no-setting rows, never a guess.
import fs from 'node:fs';
import path from 'node:path';
import { svgMarkup } from './fill-injected-svg.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );

// The draft template numbers a skeleton's blocks are taken from, added to `out`.
function drawnBy( list, out ) {
	for ( const n of [].concat( list || [] ) ) {
		const tpl = /\/(\d+)#\d+$/.exec( String( n?.draftRef?.tpl ?? '' ) )?.[ 1 ];
		tpl && out.add( tpl );
		drawnBy( n?.innerBlocks, out );
	}
	return out;
}

// The draft template numbers the panel posts draw: `drawerCarried`, those of the drawer-only panel versions (every surface named as
// a panel's `drawerTwin`, surfaces.json, lib/manifest-build.mjs), and `panelCarried`, those and the mega panels' own.
function carriedByPanels( buildDir ) {
	const drawerCarried = new Set();
	const panelCarried = new Set();
	const skeletonOf = ( key ) => readJson( path.join( buildDir, 'skeleton', `${ key }.skeleton.json` ) );
	for ( const [ key, entry ] of Object.entries( readJson( path.join( buildDir, 'surfaces.json' ) ) || {} ) ) {
		entry?.drawerTwin && drawnBy( skeletonOf( entry.drawerTwin ), drawerCarried );
		const own = skeletonOf( key );
		'sgs/mega-panel' === [].concat( own || [] )[ 0 ]?.name && drawnBy( own, panelCarried );
	}
	drawerCarried.forEach( ( tpl ) => panelCarried.add( tpl ) );
	return { drawerCarried, panelCarried };
}

export function loadClientData( repo, client ) {
	const dir = path.join( repo, 'sites', client, 'build' );
	const skeletonDir = path.join( dir, 'skeleton' );
	const handoff = path.join( repo, 'sites', client, 'handoff' );
	const files = fs.existsSync( skeletonDir ) ? fs.readdirSync( skeletonDir ).filter( ( f ) => f.endsWith( '.inventory.json' ) ).sort() : [];
	const inventories = Object.fromEntries( files.map( ( f ) => [ f.replace( /\.inventory\.json$/, '' ), JSON.parse( readDraftText( path.join( skeletonDir, f ) ) )?.elements ?? [] ] ) );
	const inventory = Object.values( inventories ).flat();
	const sources = [ ...new Set( inventory.flatMap( ( e ) => Object.values( e.injected || {} ).map( ( v ) => v?.source ) ).filter( Boolean ) ) ].sort();
	const injectedSvgs = Object.fromEntries( sources.map( ( s ) => [ s, path.join( handoff, s ) ] ).filter( ( [ , f ] ) => fs.existsSync( f ) ).map( ( [ s, f ] ) => [ s, svgMarkup( fs.readFileSync( f, 'utf8' ) ) ] ) );
	return { inventory, inventories, injectedSvgs, ...carriedByPanels( dir ) };
}
