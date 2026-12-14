// A site run takes the inventory of a state-driven or form surface from the one intake saved
// (lib/skeleton-saved-inventory.mjs). When that file was read before the inventory reader last changed
// (staleInventoryReason), only that surface is read again: the same read `intake.mjs <client> --surfaces <slug>` does, through
// lib/intake-run.mjs::runIntake, once for every stale surface of the run. A surface whose saved inventory is current is
// never touched, and one whose re-read fails is named with the reason and fails its own inventory stage, not the run.
import fs from 'fs';
import path from 'path';
import { parseArgs, runIntake } from './intake-run.mjs';
import { gitChangesSince, staleInventoryReason } from './skeleton-saved-inventory.mjs';

const savedFile = ( build, slug ) => path.join( build, 'intake', 'inventories', `${ slug }.json` );

// Why the saved inventory of intake surface `slug` is stale (lib/skeleton-saved-inventory.mjs::staleInventoryReason), or null when
// it is current or there is none. `changesSince` is for tests.
export function staleSavedReason( { build, slug, repo, changesSince = null } ) {
	const file = savedFile( build, slug );
	return fs.existsSync( file ) ? staleInventoryReason( { inventory: JSON.parse( fs.readFileSync( file, 'utf8' ) ), label: slug, changesSince: changesSince ?? ( ( from, files ) => gitChangesSince( repo, from, files ) ) } ) : null;
}

// The intake skeleton slug of every surface in `keys` that takes its inventory from the saved file (`reads( key )`), once per slug
// (several surface entries can name the same intake surface), with why it is stale; surfaces whose saved inventory is current, or
// that have none, are not listed.
export function staleSavedInventories( { keys, surfaces, build, reads, changesSince = null, repo } ) {
	const seen = new Set();
	const out = [];
	for ( const key of keys ) {
		const slug = surfaces[ key ].intakeSurface;
		if ( ! slug || seen.has( slug ) || ! reads( key ) ) {
			continue;
		}
		seen.add( slug );
		const reason = staleSavedReason( { build, slug, repo, changesSince } );
		reason && out.push( { slug, reason } );
	}
	return out;
}

// What intake recorded for each surface it could not read: a `skeleton` gap row whose error starts `<slug>: `.
function gapOf( intakeFile, slug ) {
	try {
		const gaps = JSON.parse( fs.readFileSync( intakeFile, 'utf8' ) ).gaps || [];
		const g = gaps.find( ( x ) => 'skeleton' === x.construct && String( x.error ).startsWith( `${ slug }: ` ) );
		return g ? String( g.error ).slice( slug.length + 2 ) : null;
	} catch {
		return null;
	}
}

// intake.mjs's own run for `slugs` (surfaces.json ids or intake slugs): the lines it prints go to `log`. Returns its exit code.
export function intakeReread( { client, repo, slugs, log } ) {
	const o = parseArgs( [ client, '--surfaces', slugs.join( ',' ), '--repo', repo ] );
	if ( o.error ) {
		throw new Error( o.error );
	}
	return runIntake( o, { log } );
}

// Reads every stale surface again, in one intake run, and says how each came out:
// { reread: [ slug ] (current now), failed: [ { slug, error } ], ran: boolean }. A surface counts as read again only when its saved
// inventory is current after the run, so an intake that exits 0 but leaves a surface unread still fails that surface, with the gap
// row intake recorded for it. `read` stands in for intakeReread and `changesSince` for git (tests).
export async function rereadStale( { client, repo, build, stale, read = intakeReread, changesSince = null, log = () => {} } ) {
	if ( ! stale.length ) {
		return { reread: [], failed: [], ran: false };
	}
	const slugs = stale.map( ( s ) => s.slug );
	let code;
	let thrown = null;
	try {
		code = await read( { client, repo, slugs, log } );
	} catch ( e ) {
		thrown = e.message.split( /\r?\n/ )[ 0 ];
	}
	const intakeFile = path.join( build, 'intake', 'intake.json' );
	const reread = [];
	const failed = [];
	for ( const s of stale ) {
		const still = staleSavedReason( { build, slug: s.slug, repo, changesSince } );
		if ( ! still && ! thrown && ! code ) {
			reread.push( s.slug );
			continue;
		}
		const why = thrown ?? gapOf( intakeFile, s.slug ) ?? ( code ? `intake exited ${ code } (its output is in the run's inventory-reread.log)` : 'intake ran and wrote no inventory for it' );
		failed.push( { slug: s.slug, error: `reading ${ s.slug } again failed (${ why }); it was stale: ${ s.reason }` } );
	}
	return { reread, failed, ran: true };
}
