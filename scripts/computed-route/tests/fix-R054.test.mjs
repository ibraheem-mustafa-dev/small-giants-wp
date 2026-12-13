// Fix card R054: every draft child of a testimonial card gets its own part slot (MM-061).
// Mama's home draws six review cards, each an article holding a row of stars (Root/226) and a quote glyph (Root/227), a title
// (Root/228, "Healthy and filling snack"), the quote (Root/229) and a footer row with the name (Root/231) and the date (Root/232).
// The proposal pairs each article with sgs/testimonial but gives it draftSlots for the quote and the name only, so Fill never reads
// the stars, quote glyph, title or date and the card is drawn with whatever preset the property route picks from one display row.
// Inputs: Mama's saved Home inventory (the review slider's subtree) and the fact record's Home elements (the record is gitignored:
// the slice is copied to tests/fixtures/fix-R054/), the framework DB, and sgs/testimonial's setting record (tests/fixtures/records).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'fix-R054' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'mamas-munches-redesign';
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );

function cards() {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		const r = proposeSkeleton( { inventory: read( 'mamas-home.inventory.json' ), facts, surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, factRecord: read( 'mamas-home.record.json' ), motion: new Set(), openers: {}, rootComponent: 'Home', calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } );
		return nodes( r.skeleton ).filter( ( n ) => 'sgs/testimonial' === n.name );
	} finally {
		console.log = log;
	}
}

const finderOf = ( card, tpl ) => Object.entries( card.draftSlots || {} ).find( ( [ , f ] ) => f?.tpl === tpl )?.[ 0 ];

test( 'harness: the six review articles pair with sgs/testimonial and already read the quote and the name', () => {
	const c = cards();
	assert.equal( c.length, 6 );
	c.forEach( ( n ) => {
		const i = n.draftRef.tpl.split( '#' )[ 1 ];
		assert.ok( finderOf( n, `Root/229#${ i }` ), 'quote slot' );
		assert.ok( finderOf( n, `Root/231#${ i }` ), 'name slot' );
	} );
} );

test( 'MUST FAIL: each card reads its stars, quote glyph, title and date through a part slot', () => {
	for ( const n of cards() ) {
		const i = n.draftRef.tpl.split( '#' )[ 1 ];
		const missing = [ [ 'stars', 226 ], [ 'quote glyph', 227 ], [ 'title', 228 ], [ 'date', 232 ] ].filter( ( [ , t ] ) => ! finderOf( n, `Root/${ t }#${ i }` ) ).map( ( [ w ] ) => w );
		assert.deepEqual( missing, [], `testimonial ${ n.draftRef.tpl } has no draftSlots finder for its ${ missing.join( ', ' ) } (finders: ${ JSON.stringify( Object.keys( n.draftSlots || {} ) ) })` );
	}
} );
