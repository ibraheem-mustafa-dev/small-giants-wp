// lib/skeleton-propose.mjs::proposeSkeleton finds the header row of each pinned track (rules.pinnedPanelRow) by classifying the track,
// and the classifier's surface hooks call the writer functions in `w` (unwrapReads, absorbInto, wordRuns and others). The rows are
// found once those functions exist, so a surface with a pinned track proposes without throwing: Indus Our Story's heritage section
// (Root/344#0), whose pinned timeline track is classified while its counter, bar and hint row is matched. Before, a classify that
// reached a hook threw "Cannot access 'w' before initialization".
// Fixtures: the heritage section's inventory slice and fact record, and the intake animation record of its scroll writer, from the
// Indus clone's build records (skeleton/our-story.inventory.json, intake/facts.json, intake/animations.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'skeleton-propose-pinned-order' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const C = 'indus-foods';
const read = ( name ) => JSON.parse( fs.readFileSync( path.join( FIX, name ), 'utf8' ) );
const db = openDb();

function propose( { animations } ) {
	const log = console.log;
	console.log = () => {};
	try {
		return proposeSkeleton( {
			inventory: read( 'indus-story-heritage.inventory.json' ), facts: loadFacts( { db, client: C, repo: REPO } ), surface: 'our-story', surfaceKind: 'page',
			surfaceName: 'Our Story', db, factRecord: read( 'indus-story-heritage.record.json' ), motion: new Set(), animations, openers: {},
			rootComponent: 'Indus Foods Website v2', calKeys: calKeysFor( C, CACHE ), calTags: calTagsFor( C, CACHE ), calSettings: calSettingsFor( C, CACHE ),
			calParts: calPartsFor( C, CACHE ),
		} );
	} finally {
		console.log = log;
	}
}

test( 'a surface whose pinned track has a header row proposes without throwing', () => {
	let r = null;
	let error = null;
	try {
		r = propose( { animations: read( 'indus-animations.json' ) } );
	} catch ( e ) {
		error = e.message;
	}
	assert.equal( error, null, `proposeSkeleton threw: ${ error }` );
	assert.ok( r.skeleton.length > 0, 'a skeleton is proposed for the heritage section' );
} );

test( 'control: with no scroll writer recorded, no row is absorbed as a pinned track header', () => {
	const r = propose( { animations: { records: [] } } );
	assert.equal( r.proposal.rows.filter( ( x ) => 'pinnedPanelRow' === x.rule ).length, 0 );
} );
