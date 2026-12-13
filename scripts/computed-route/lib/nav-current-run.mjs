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
	const sb = await sandbox( { folder, index: entry, harPath, mode: 'replay', widths: [ 1440 ] } );
	try {
		const record = await navCurrentRecord( { rows: JSON.parse( fs.readFileSync( mapFile, 'utf8' ) ), catalogue: loadCatalogue( o.repo, o.client ), open: ( address ) => sb.visit( address ), manifestHash: manifest.manifestHash } );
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
