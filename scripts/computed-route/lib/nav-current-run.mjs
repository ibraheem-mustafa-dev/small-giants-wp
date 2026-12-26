// `intake.mjs --nav-current <client>`: the header item each draft page and product marks as its own (R104), read in the replayed draft
// (lib/intake-sandbox.mjs::openSandbox, the recording intake made) and written to sites/<client>/build/nav-current.json
// ({ pages: { <row key>: <label> }, products: { <draft id>: <label> } }). Only a label whose link points at another page is kept: a link to
// the page's own address is marked by the menu block's own address match. The file is written even when nothing is marked, so a rerun
// holds. lib/nav-current-item.mjs reads and turns it; lib/site-build-nav-current.mjs writes the posts.
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalogue } from './catalogue-read.mjs';
import { openSandbox, recheckManifest } from './intake-sandbox.mjs';
import { navCurrentFile, navCurrentTargets, readNavCurrent } from './nav-current-item.mjs';
import { rowKey } from './site-build-map.mjs';
import { routeVisits } from './intake-run-stages.mjs';

// The address the sandbox opens for each draft route (lib/intake-run-stages.mjs::routeVisits, the spelling the replay and census
// stages visit): a hash route opens the entry at `#/<route>`, a state-page route opens the entry and sets the route's state, a
// page-file route is its own file. A page row's `route` is the routing's key, which for a hash or state-page draft is no address the
// sandbox can open: read as one, every page waited out its 60-second timeout and was never read (a measured hash draft: 29 pages, 1,742 s; a
// state-page draft: 7 pages, 420 s, both ending with no page read). Map( route key -> sandbox address ); empty without a saved routing.
export function routeAddresses( intakeFile, entry ) {
	try {
		const routing = JSON.parse( fs.readFileSync( intakeFile, 'utf8' ) ).routing;
		const { sandbox } = routeVisits( routing, entry );
		return routing?.adapter && sandbox.length === routing.routes.length ? new Map( sandbox.map( ( address, i ) => [ routing.routes[ i ].key, address ] ) ) : new Map();
	} catch {
		return new Map();
	}
}

// The address `open` is given for a target: its route's sandbox address, or the address itself (a product address, a file route).
export const visitAddress = ( addresses, address ) => addresses.get( address ) ?? address;

// A hash draft also serves routes its routing lists no entry for, one per data row (a blog post's `post-post-1`): such a row's name is
// opened as a hash on the entry. A file or a product address keeps its own.
export const withDataRows = ( addresses, address, { adapter, entry } ) => ( 'hash' === adapter && ! addresses.has( address ) && /^[\w-]+$/.test( address ) ? `${ entry }?#/${ address }` : visitAddress( addresses, address ) );

function routingAdapter( intakeFile ) {
	try {
		return JSON.parse( fs.readFileSync( intakeFile, 'utf8' ) ).routing?.adapter ?? null;
	} catch {
		return null;
	}
}

// Why the draft can never serve a page at `address`, or null: the draft server answers 404 for a file the folder does not hold
// (lib/draft.mjs::serveDraft), so the page runtime never mounts there and a visit would only wait out the sandbox's timeout. A page map's
// data rows (a blog post's `post-post-1`) name no file.
export function missingDraftFile( folder, address ) {
	const file = address.split( '?' )[ 0 ];
	return file && ! fs.existsSync( path.join( folder, file ) ) ? `the draft has no file ${ file }, so there is no page to read` : null;
}

// The file's content from the page map's rows and the catalogue, with `open( address )` giving a page of the draft. Pure of the sandbox, so
// a test passes its own pages.
export async function navCurrentRecord( { rows, catalogue, open, manifestHash = null } ) {
	const targets = navCurrentTargets( { rows, catalogue, rowKey } );
	const read = await readNavCurrent( { targets, open } );
	return { manifestHash, targets: targets.length, pages: read.pages, products: read.products, gaps: read.gaps };
}

export async function runNavCurrentRead( o, { log = ( l ) => process.stderr.write( `${ l }\n` ), sandbox = openSandbox } = {} ) {
	const say = ( l ) => log( `[intake --nav-current] ${ l }` );
	const build = path.join( o.repo, 'sites', o.client, 'build' );
	const folder = path.join( o.repo, 'sites', o.client, 'handoff' );
	const mapFile = path.join( build, 'page-map.json' );
	if ( ! fs.existsSync( mapFile ) ) {
		say( `FAILED: ${ path.relative( o.repo, mapFile ) } is missing (run intake and apply the review first)` );
		return 1;
	}
	let manifest;
	try {
		manifest = recheckManifest( folder );
	} catch ( e ) {
		say( `manifest re-check FAILED for ${ folder }: ${ e.message }` );
		return 1;
	}
	const harPath = path.join( build, 'intake', 'replay', `${ manifest.manifestHash }.har` );
	if ( ! fs.existsSync( harPath ) ) {
		say( `no replay file ${ harPath } for this export: run intake with --record first` );
		return 1;
	}
	const entry = JSON.parse( fs.readFileSync( path.join( folder, 'MANIFEST.json' ), 'utf8' ) ).entry_drafts?.[ 0 ];
	const addresses = routeAddresses( path.join( build, 'intake', 'intake.json' ), entry );
	const adapter = routingAdapter( path.join( build, 'intake', 'intake.json' ) );
	const sb = await sandbox( { folder, index: entry, harPath, mode: 'replay', widths: [ 1440 ] } );
	try {
		const record = await navCurrentRecord( { rows: JSON.parse( fs.readFileSync( mapFile, 'utf8' ) ), catalogue: loadCatalogue( o.repo, o.client ), open: ( address ) => {
			const visit = withDataRows( addresses, address, { adapter, entry } );
			const missing = missingDraftFile( folder, visit );
			if ( missing ) {
				throw new Error( missing );
			}
			return sb.visit( visit );
		}, manifestHash: manifest.manifestHash } );
		const file = navCurrentFile( o.repo, o.client );
		fs.writeFileSync( file, `${ JSON.stringify( record, null, '\t' ) }\n` );
		say( `wrote ${ path.relative( o.repo, file ) }: ${ Object.keys( record.pages ).length } page(s) and ${ Object.keys( record.products ).length } product(s) mark a header item other than their own link, of ${ record.targets } read` );
		record.gaps.forEach( ( g ) => say( `gap: ${ g.kind } ${ g.address } could not be read: ${ g.error }` ) );
		// A product page that cannot be read leaves that product's own item unset, which is a fault of the draft or the replay, not a page to skip.
		return record.gaps.some( ( g ) => 'products' === g.kind ) ? 1 : 0;
	} catch ( e ) {
		say( `FAILED: ${ e.message }` );
		return 1;
	} finally {
		await sb.close();
	}
}
