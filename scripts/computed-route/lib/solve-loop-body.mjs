// Solve's half of FR-48-14 (parent writes over one loop body): the inputs lib/loop-body.mjs::loopBodyCheck needs on a real
// run. The fact record (lib/fact-record.mjs::loadFacts) names each template element's enclosing `sc-for`; the surface's
// origin map (`<surface>.origin.json` beside the tree, written by fill.mjs from lib/fill-skeleton.mjs::originMap) names the
// draft element behind each cr-ref; the served root component (the intake's animation inventory entry for the surface's
// draft index, as fill.mjs::animationInventory reads it) turns an origin `Root/<n>` key into the record's key space. With
// any input missing, the hop keeps its one-descendant rule and the reason is returned for the run log.
import fs from 'fs';
import path from 'path';
import { factsFile, loadFacts } from './fact-record.mjs';
import { latestReports } from './custom-css-log.mjs';
import { loopBodyCheck, identityFromOrigin } from './loop-body.mjs';

const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );

// The served draft's component from intake.json: the inventory draft whose file is the surface's draft index, else the first.
export function rootComponentOf( intake, draftIndex = null ) {
	const drafts = intake?.inventory?.animations?.drafts || [];
	return ( drafts.find( ( d ) => draftIndex && d.file === path.basename( draftIndex ) ) || drafts[ 0 ] )?.dc ?? null;
}

// The settings Fill decided for each cr-ref ({ ref: { setting: value } }), which a styling answer never writes over
// (lib/resolve.mjs::resolve `owned`): those the skeleton decided, from the surface's origin map (`decided`,
// lib/fill-skeleton.mjs::originMap), and those the surface's newest Fill saved as a stand-in for another property of the draft
// (`standIn` in a write record: a value Fill worked out, not copied, so the setting's own property never reads as the draft's;
// lib/fill-dimensions.mjs, lib/fill-carousel-track.mjs, lib/fill-slider-arrow-row.mjs). {} with neither.
export function decidedByRef( { repo, client, surface } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const origin = readJson( path.join( build, `${ surface }.origin.json` ) ) || {};
	const out = Object.fromEntries( Object.entries( origin ).filter( ( [ , o ] ) => o?.decided && 'object' === typeof o.decided ).map( ( [ ref, o ] ) => [ ref, { ...o.decided } ] ) );
	const file = latestReports( build ).find( ( r ) => r.surface === surface )?.file;
	const writes = ( file && readJson( file )?.writes ) || [];
	for ( const s of writes.filter( ( w ) => w.standIn && w.node ) ) {
		// A later pass of the same Fill may have written the setting again: the node holds the last value.
		const last = writes.findLast( ( w ) => w.node === s.node && w.attr === s.attr );
		undefined !== last.after && null !== last.after && ( ( out[ s.node ] ??= {} )[ s.attr ] ??= last.after );
	}
	return out;
}

// The draft element the origin map names for each live part ({ ref: { slot path: draft instance key } }, the block's root under ''):
// the element Solve's layout rows are read against (lib/solve-carrier.mjs). {} with no map.
export function draftKeysByRef( { repo, client, surface } ) {
	const origin = readJson( path.join( repo, 'sites', client, 'build', `${ surface }.origin.json` ) ) || {};
	return Object.fromEntries( Object.entries( origin ).filter( ( [ , o ] ) => o?.tpl ).map( ( [ ref, o ] ) => [ ref, { '': o.tpl, ...( o.slots || {} ) } ] ) );
}

// The colours each node's colour setting took from the parts it reaches ({ ref: [ { slot, prop, at: { width: colour } } ] }), from the
// surface's origin map (`echo`, lib/fill-colour-echo.mjs::withEchoes): a colour row on that element or a part it reaches is judged against
// them (lib/solve-colour-echo.mjs). {} with no map.
export function echoesByRef( { repo, client, surface } ) {
	const origin = readJson( path.join( repo, 'sites', client, 'build', `${ surface }.origin.json` ) ) || {};
	return Object.fromEntries( Object.entries( origin ).filter( ( [ , o ] ) => Array.isArray( o?.echo ) && o.echo.length ).map( ( [ ref, o ] ) => [ ref, o.echo ] ) );
}

// { loopBody, note }: loopBody is the hop's ctx.loopBody callback, or null with `note` naming the missing input. repo: the
// checkout; client, surface: the run's; draftIndex: surfaces.json's `draftIndex` for the surface; readFacts( client ): the
// fact record (loadFacts, which refuses an invalid or stale record).
export function solveLoopBody( { repo, client, surface, draftIndex = null, readFacts = ( c ) => loadFacts( c, { repo } ) } ) {
	const buildDir = path.join( repo, 'sites', client, 'build' );
	const originFile = path.join( buildDir, `${ surface }.origin.json` );
	const origin = readJson( originFile );
	if ( ! origin ) {
		return { loopBody: null, note: `no ${ path.relative( repo, originFile ) } (run Fill for the surface): a parent write reaches one descendant only` };
	}
	if ( ! fs.existsSync( factsFile( repo, client ) ) ) {
		return { loopBody: null, note: `no ${ path.relative( repo, factsFile( repo, client ) ) } (run intake --facts ${ client }): a parent write reaches one descendant only` };
	}
	const facts = readFacts( client );
	const rootComponent = rootComponentOf( readJson( path.join( buildDir, 'intake', 'intake.json' ) ), draftIndex );
	return { loopBody: loopBodyCheck( { facts, identityOf: identityFromOrigin( origin, rootComponent ) } ), note: `loop bodies from the fact record and ${ path.relative( repo, originFile ) } (root ${ rootComponent || 'unnamed' })` };
}
