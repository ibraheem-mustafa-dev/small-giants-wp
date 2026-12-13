// Fix card R073: a card tile's picture span is paired with the block's picture frame (EC-073).
// Eye Care home's "Start with a shape" tiles each hold one span that fills the tile and paints one background image (lib/skeleton-part-pairing.mjs::draftKind
// already classes it a picture). sgs/card-grid's calibration records no picture part under the image-wrap, so the span pairs with nothing:
// the proposal's slotNotes say "Root/161#0 paints background which parts of sgs/card-grid paint (... image-wrap ...), and no calibrated slot lands on it",
// the image-wrap keeps its default 16 / 9 frame (206x116 in a 206x258 tile) and the picture-scale hover lands on the whole tile.
// Inputs: Eye Care's saved Home inventory (the grid and its ancestors, trimmed to tests/fixtures/fix-R073/) and the sgs/card-grid record fixture
// (tests/fixtures/records/eye-care-ward-end), proposed offline with the real facts and framework DB.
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
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'eye-care-ward-end';
const inventory = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R073', 'eye-home.inventory.json' ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );

function propose() {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		const r = proposeSkeleton( { inventory, facts, surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, factRecord: null, motion: new Set(), openers: {}, calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } );
		return { grid: nodes( r.skeleton ).find( ( n ) => 'sgs/card-grid' === n.name ), row: r.proposal.rows.find( ( x ) => 'sgs/card-grid' === x.block ) };
	} finally {
		console.log = log;
	}
}
// Tile 2 (Root/159#1) holds the first picture span, Root/161#0.
const WRAP_2 = '.sgs-card-grid__item:nth-of-type(2) > .sgs-card-grid__image-wrap';

test( 'harness: the six tiles are one card grid whose tile 2 holds the span Root/161#0', () => {
	const { grid } = propose();
	assert.deepEqual( grid.draftSlots[ '.sgs-card-grid__item:nth-of-type(2)' ], { tpl: 'Root/159#1' } );
	assert.equal( inventory.elements.find( ( e ) => 'Root/161#0' === e.key ).parentKey, 'Root/159#1' );
} );

test( 'MUST FAIL: the tile\'s picture span is the draft element of the image-wrap, not left with no calibrated slot', () => {
	const { grid, row } = propose();
	assert.deepEqual( grid.draftSlots[ WRAP_2 ], { tpl: 'Root/161#0' }, `no finder for the image-wrap of tile 2 (finders: ${ Object.keys( grid.draftSlots ).length }); slotNotes: ${ ( row.slotNotes || [] ).filter( ( s ) => s.startsWith( 'Root/161#0' ) ).map( ( s ) => s.slice( 0, 90 ) ) }` );
	assert.deepEqual( ( row.slotNotes || [] ).filter( ( s ) => s.startsWith( 'Root/161#0 paints' ) ), [], 'the span is still listed as landing on no calibrated slot' );
} );
