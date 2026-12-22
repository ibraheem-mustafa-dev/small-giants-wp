// Whether a record the route saved (intake.json, a saved inventory) still describes the export on disk. Intake writes a
// `sources` object into each record: the sha256 of every draft (`*.dc.html`), `support.js`, `surfaces.json`,
// `animations.json`, `README.md`, `tokens/*.css`, every file under `assets/` and every `*.js` file anywhere under the handoff folder, and the commit of the route that built it. Every reader
// of a record calls assertCurrent( record, handoffRoot ), which throws a StaleRecordError naming each changed file. A
// record written before `sources` existed passes with one warning, never silently.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { walkFolder, sha256 } from './handoff.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

// The handoff files a record depends on: drafts, the runtime and every script (`*.js`, at any depth), the two inventories, the token stylesheets and the assets.
export const isSourceFile = ( rel ) => /\.dc\.html$/.test( rel ) || /^assets\/./.test( rel ) || /\.js$/.test( rel ) || [ 'support.js', 'surfaces.json', 'animations.json', 'README.md' ].includes( rel ) || /^tokens\/[^/]+\.css$/.test( rel );

// The commit of the route working tree, or null when git cannot answer.
export function routeCommit() {
	try {
		return execFileSync( 'git', [ 'rev-parse', 'HEAD' ], { cwd: HERE, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'ignore' ] } ).trim();
	} catch {
		return null;
	}
}

// { files: { <folder-relative path>: sha256 }, route: { commit } } for a handoff folder.
export function sourcesOf( handoffRoot, { commit = routeCommit() } = {} ) {
	const files = {};
	for ( const rel of walkFolder( handoffRoot ).files.filter( isSourceFile ) ) {
		files[ rel ] = sha256( fs.readFileSync( path.join( handoffRoot, rel ) ) );
	}
	return { files, route: { commit } };
}

export class StaleRecordError extends Error {
	constructor( label, changed, remedy = 'run intake again' ) {
		super( `${ label } is stale: the export changed since it was written (${ changed.join( '; ' ) }); ${ remedy }` );
		this.name = 'StaleRecordError';
		this.changed = changed;
	}
}

// Each file whose hash differs between the recorded sources and the folder now: [ 'support.js changed', 'x.dc.html
// added', 'y.dc.html removed' ]. `current` is a sourcesOf result the caller already took (so a loop over many records
// hashes the folder once); without it the folder is hashed here.
export function changedSources( recorded, handoffRoot, current = null ) {
	const now = ( current || sourcesOf( handoffRoot, { commit: null } ) ).files;
	const was = recorded?.files || {};
	return [
		...Object.keys( was ).filter( ( f ) => f in now && was[ f ] !== now[ f ] ).map( ( f ) => `${ f } changed` ),
		...Object.keys( now ).filter( ( f ) => ! ( f in was ) ).map( ( f ) => `${ f } added` ),
		...Object.keys( was ).filter( ( f ) => ! ( f in now ) ).map( ( f ) => `${ f } removed` ),
	];
}

// Throws StaleRecordError when the record's `sources` disagree with the folder. A record with no `sources` passes with
// one warning through `warn` (default console.warn) and returns { checked: false }; a current one returns { checked: true }.
// `current`: an optional sourcesOf result already taken for the folder.
export function assertCurrent( record, handoffRoot, { label = 'the record', warn = ( line ) => console.warn( line ), current = null } = {} ) {
	if ( ! record?.sources ) {
		warn( `freshness: ${ label } has no sources (written before the route recorded them); its currency is not checked` );
		return { checked: false };
	}
	const changed = changedSources( record.sources, handoffRoot, current );
	if ( changed.length ) {
		throw new StaleRecordError( label, changed );
	}
	return { checked: true };
}

// The handoff folder a client's inventories are read from, or null when the checkout holds none.
const handoffOf = ( repo, client ) => {
	const root = path.join( repo, 'sites', client, 'handoff' );
	return fs.existsSync( root ) ? root : null;
};

// { sources } for an inventory about to be read from the client's draft, taken before the read so an edit during it shows as a change
// ({} when the checkout holds no handoff folder).
export function inventorySources( repo, client ) {
	const root = handoffOf( repo, client );
	return root ? { sources: sourcesOf( root ) } : {};
}

// Refuses (StaleRecordError) to propose from a surface's saved inventory read from another version of the draft: an element's key is its
// position in the draft, so a changed draft pairs each decision with the wrong element. An inventory with no `sources` passes with a warning.
export function assertInventoryCurrent( inventory, { repo, client, surface, warn } ) {
	const root = handoffOf( repo, client );
	return root ? assertCurrent( inventory, root, { label: `${ client } ${ surface }.inventory.json`, ...( warn ? { warn } : {} ) } ) : { checked: false };
}

// Refuses (StaleRecordError) to Fill a surface from records not proved current. A proposed skeleton has its proposal and inventory beside
// it (<surface>.proposal.json, <surface>.inventory.json), each holding the `sources` of the draft it was read from: a record with none, or
// with hashes the draft no longer matches, stops the run naming the surface and the file. A skeleton with neither beside it was written
// by hand and names no draft version; a checkout with no handoff folder holds no draft to compare with. Returns the files checked.
export function assertSkeletonInputsCurrent( { skeleton, repo, client, surface } ) {
	const root = handoffOf( repo, client );
	const beside = [ 'proposal', 'inventory' ].map( ( kind ) => skeleton.replace( /\.skeleton\.json$/, `.${ kind }.json` ) ).filter( ( file ) => file !== skeleton && fs.existsSync( file ) );
	if ( ! root || ! beside.length ) {
		return [];
	}
	const current = sourcesOf( root, { commit: null } );
	for ( const file of beside ) {
		const record = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		const label = `fill ${ surface }: ${ path.relative( repo, file ).split( path.sep ).join( '/' ) }`;
		if ( ! record?.sources ) {
			const unproved = new StaleRecordError( label, [ 'no draft hashes' ] );
			unproved.message = `${ label } records no draft hashes (\`sources\`), so it is not proved current; run the inventory and propose stages again`;
			throw unproved;
		}
		const changed = changedSources( record.sources, root, current );
		if ( changed.length ) {
			throw new StaleRecordError( label, changed, 'run the inventory and propose stages again' );
		}
	}
	return beside;
}
