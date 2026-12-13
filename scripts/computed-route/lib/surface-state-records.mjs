// The surfaces.json records that are the states of an opened surface and are read with it (data/skeleton-decisions.json
// rules.revealReach): the step and panel records whose parent is the surface, at any depth below it. lib/intake-skeletons.mjs hands
// them to the inventory's reveal reading (lib/skeleton-reveal.mjs::discoverReveals with `reach`), which sets each record's states
// through its setState calls and keeps the elements the surface shows only in them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RULE = JSON.parse( fs.readFileSync( fileURLToPath( new URL( '../data/skeleton-decisions.json', import.meta.url ) ), 'utf8' ) ).rules.revealReach;

export const REVEAL_KINDS = RULE.kinds;

// records: the parsed surfaces.json records; id: the surface's record id. Returns the records of rules.revealReach.kinds below it, in
// the file's order ([] for a surface with none: its inventory is read as it always was).
export function stateRecordsOf( records, id, kinds = REVEAL_KINDS ) {
	const byId = new Map( ( records || [] ).map( ( r ) => [ r.id, r ] ) );
	const below = ( r ) => {
		const seen = new Set();
		for ( let p = byId.get( r.parent ); p && ! seen.has( p.id ); p = byId.get( p.parent ) ) {
			if ( p.id === id ) {
				return true;
			}
			seen.add( p.id );
		}
		return false;
	};
	return ( records || [] ).filter( ( r ) => r.id !== id && kinds.includes( r.kind ) && below( r ) );
}

// The records of the surfaces.json in `folder` below the surface `id`; none when the file is missing.
export function stateRecordsIn( folder, id ) {
	const file = path.join( folder, 'surfaces.json' );
	return fs.existsSync( file ) ? stateRecordsOf( JSON.parse( fs.readFileSync( file, 'utf8' ) ).records || [], id ) : [];
}

// The `reveal` option of the inventory read (lib/skeleton-inventory.mjs::readInventory) for the opened surface `id`: its step and
// panel records and `reach` on, or null for a surface with none (its inventory is read in its opening state alone, as always).
export function revealFor( folder, id ) {
	const records = stateRecordsIn( folder, id );
	return records.length ? { records, reach: true } : null;
}
