// Shared by the fix-R<nnn> skeleton tests: propose a skeleton offline from a fixture inventory slice (tests/fixtures/fix-R<nnn>/*.inventory.json,
// a subtree copied from a clone's saved skeleton/<surface>.inventory.json), with the route's own facts and the framework database.
// No browser, no site: proposeSkeleton reads only its arguments.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

export const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const REPO = path.resolve( HERE, '../../..' );
export const CLIENTS = { indus: 'indus-foods', mamas: 'mamas-munches-redesign', eye: 'eye-care-ward-end' };
export const db = openDb();
const log = console.log;

export const fixture = ( dir, name ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', dir, name ), 'utf8' ) );
// propose( inventory, { client: 'indus', surface, kind, ...proposeSkeleton arguments } ) -> { skeleton, proposal, problems }
// The client's fact record (gitignored, present only in a checkout that ran its intake) is never read here: a test proposes from the inventory it plants,
// so it gives the same answer on a machine with the record and on one without. A test that needs a record passes `factRecord`.
export function propose( inventory, { client = 'indus', surface = 'fixture', kind = 'page', siteName = null, ...rest } = {} ) {
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENTS[ client ], repo: REPO, siteName } );
		return proposeSkeleton( { inventory, facts, surface, surfaceKind: kind, db, factRecord: null, ...rest } );
	} finally {
		console.log = log;
	}
}
export const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
export const nodeAt = ( r, key ) => nodes( r.skeleton ).find( ( n ) => n.draftRef?.tpl === key );
export const rowAt = ( r, key ) => r.proposal.rows.find( ( x ) => x.key === key );
// Every string value of a node's attributes (to find where a draft's words went).
export const wordsOf = ( list ) => [ ...new Set( nodes( list ).flatMap( ( n ) => Object.values( n.attributes || {} ).filter( ( v ) => 'string' === typeof v ).map( ( v ) => v.replace( /<[^>]+>/g, '' ).trim() ) ) ) ];

// ---- the synthetic-draft route (tests/fixtures/skeleton-widgets/build.mjs), with the inventory open to a mutation ----
import { build, draftRepo, facts as widgetFacts } from './fixtures/skeleton-widgets/build.mjs';
// runWidgets( root, logic, { mutate( inventory ), off, kind, calSettings, calParts, clientDecisions, ...} ): as build.mjs::run, but `mutate` may edit the inventory
// (a fixture cannot otherwise hold what a real inventory has, such as an allText cut at the 120-character cap with a trailing space).
export function runWidgets( root, logic, o = {} ) {
	const b = build( root );
	o.mutate?.( b.inventory );
	const draft = draftRepo( b.html, logic );
	const rec = { schema: '1', client: 'fixture-client', elements: b.recs, surfaces: o.surfaces || {}, sources: { files: { 'Root.dc.html': draft.hash } } };
	return proposeSkeleton( { inventory: b.inventory, facts: widgetFacts( draft.repo, o.off || [] ), surface: 'fixture', surfaceKind: o.kind || 'page', surfaceName: 'Fixture', motion: new Set(), db, factRecord: rec, openers: {}, carried: null, ...( o.calSettings ? { calSettings: o.calSettings } : {} ), ...( o.calParts ? { calParts: o.calParts } : {} ), ...( o.clientDecisions ? { clientDecisions: o.clientDecisions } : {} ) } );
}
