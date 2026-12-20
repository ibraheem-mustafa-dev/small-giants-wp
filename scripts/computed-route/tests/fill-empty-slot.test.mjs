// An image slot the draft leaves empty draws the block's no-photo tile (lib/fill-empty-slot.mjs, Spec 49 empty-state atom, R106,
// IN-180): the Indus brand page's banner is an sgs/hero split whose `<image-slot>` has no picture, so Fill writes `splitEmptyState`
// 'tile' and the placeholder's caption as `splitEmptyLabel`. The framework database is not reseeded by this branch, so the settings'
// rows are planted in an in-memory database in the shape the reseed writes (block_attributes: block_slug, attr_name). Planted reads.
// Tests marked MUST FAIL fail without the module and its wiring in fill.mjs.
// Run: SGS_NO_SITE=1 node --test tests/fill-empty-slot.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { emptySlotWrites } from '../lib/fill-empty-slot.mjs';

const ROUTE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const db = new DatabaseSync( ':memory:' );
db.exec( 'CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT )' );
for ( const [ b, a ] of [ [ 'sgs/gallery', 'itemEmptyState' ], [ 'sgs/gallery', 'itemEmptyLabel' ], [ 'sgs/card-grid', 'imageEmptyState' ], [ 'sgs/hero', 'splitEmptyState' ], [ 'sgs/hero', 'splitEmptyLabel' ], [ 'sgs/hero', 'splitSource' ], [ 'sgs/media', 'emptyState' ], [ 'sgs/media', 'emptyLabel' ], [ 'sgs/media', 'source' ], [ 'sgs/two', 'aEmptyState' ], [ 'sgs/two', 'bEmptyState' ], [ 'sgs/bare', 'emptyState' ] ] ) {
	db.prepare( 'INSERT INTO block_attributes VALUES ( ?, ? )' ).run( b, a );
}

// One node (index 0) of `block` with `attributes`, whose element holds `empty` image placeholders at 1440.
function world( { block = 'sgs/hero', attributes = { variant: 'split' }, empty = [ { id: 'brand-sanam', placeholder: 'Sanam logo' } ] } = {} ) {
	const flat = [ { name: block, attributes: { ...attributes }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	return { flat, nodes, reads: { widths: { 1440: { '0:': { emptyPictures: empty } } } }, refOf: ( n ) => n.ref };
}
const run = ( w ) => emptySlotWrites( { reads: w.reads, nodes: w.nodes, flat: w.flat, refOf: w.refOf, db } );

test( 'MUST FAIL: a split hero whose image slot the draft leaves empty draws the no-photo tile, labelled with the placeholder\'s caption', () => {
	const w = world();
	const r = run( w );
	assert.equal( w.flat[ 0 ].attributes.splitEmptyState, 'tile' );
	assert.equal( w.flat[ 0 ].attributes.splitEmptyLabel, 'Sanam logo' );
	assert.deepEqual( r.writes.map( ( x ) => [ x.attr, x.after, x.how ] ), [ [ 'splitEmptyState', 'tile', 'empty-slot' ], [ 'splitEmptyLabel', 'Sanam logo', 'empty-slot' ] ] );
	assert.match( r.notes[ 0 ], /the draft shows an empty image placeholder \("Sanam logo"\) so the block's slot draws the shared no-photo tile/ );
} );

test( 'MUST FAIL: sgs/media takes the same atom with no prefix, and a placeholder with no caption writes the tile and no label', () => {
	const w = world( { block: 'sgs/media', attributes: {}, empty: [ { id: null, placeholder: null } ] } );
	run( w );
	assert.deepEqual( w.flat[ 0 ].attributes, { emptyState: 'tile' } );
} );

test( 'MUST FAIL: Fill\'s run calls the pass after the empty placeholders are listed', () => {
	const fill = fs.readFileSync( path.join( ROUTE, 'fill.mjs' ), 'utf8' );
	assert.match( fill, /import \{ emptySlotWrites, HOW as EMPTY_SLOT \} from '\.\/lib\/fill-empty-slot\.mjs'/ );
	assert.match( fill, /emptySlotWrites\( \{ reads, nodes, flat, refOf, db \} \)/ );
	assert.match( fill, /PASS_FILTER_BAND, EMPTY_SLOT/, 'the tile is no style value to confirm against the draft' );
} );

test( 'negative controls: no tile for a hero that is not split, a block holding its own picture, a block without the setting, one with two slots, a page with no empty placeholder', () => {
	const notSplit = world( { attributes: { variant: 'standard' } } );
	const r1 = run( notSplit );
	assert.equal( notSplit.flat[ 0 ].attributes.splitEmptyState, undefined );
	assert.match( r1.notes[ 0 ], /not the split variant/ );
	const own = world( { attributes: { variant: 'split', splitSource: { id: 705, url: 'x.png' } } } );
	run( own );
	assert.equal( own.flat[ 0 ].attributes.splitEmptyState, undefined, 'a picture of its own stays a picture' );
	const none = world( { block: 'sgs/container', attributes: {} } );
	assert.deepEqual( run( none ).writes, [] );
	const two = world( { block: 'sgs/two', attributes: {} } );
	assert.deepEqual( run( two ).writes, [], 'two empty-state slots are not guessed between' );
	const quiet = world( { empty: [] } );
	assert.deepEqual( run( quiet ).writes, [] );
	const noLabel = world( { block: 'sgs/bare', attributes: {} } );
	run( noLabel );
	assert.deepEqual( noLabel.flat[ 0 ].attributes, { emptyState: 'tile' }, 'a block with no label setting gets the tile alone' );
} );

test( 'a second run leaves the written slot alone (no second write)', () => {
	const w = world();
	run( w );
	assert.deepEqual( run( w ).writes, [] );
} );

// A repeated item set: the block's slot is of context `item` (block.json, read through lib/media/slots.mjs), so the tile is one block-level
// setting and each pictureless item is named by its alt text.
const PIC = { desktop: { id: 7, url: 'a.png' } };
const names = ( w, attr = 'mediaItems' ) => w.flat[ 0 ].attributes[ attr ].map( ( i ) => i.alt ?? null );
const rows = ( ...labels ) => labels.map( ( placeholder, i ) => ( { id: `b${ i }`, placeholder } ) );

test( 'MUST FAIL: a gallery whose items the draft shows as empty placeholders draws a tile per item, each named by its own placeholder', () => {
	const w = world( { block: 'sgs/gallery', attributes: { mediaItems: [ { linkLabel: 'Sanam' }, { linkLabel: 'Shan' }, { linkLabel: 'Partner brand' } ] }, empty: rows( 'Sanam', 'Shan', 'Partner brand' ) } );
	const r = run( w );
	assert.equal( w.flat[ 0 ].attributes.itemEmptyState, 'tile' );
	assert.equal( w.flat[ 0 ].attributes.itemEmptyLabel, undefined, 'the block-level label is not one name for every item' );
	assert.deepEqual( names( w ), [ 'Sanam', 'Shan', 'Partner brand' ] );
	assert.deepEqual( r.writes.map( ( x ) => x.attr ), [ 'itemEmptyState', 'mediaItems' ] );
	assert.match( r.notes[ 0 ], /each of its items without a picture draws the shared no-photo tile, named by the placeholder's caption in `mediaItems`/ );
} );

test( 'MUST FAIL: a card grid takes the same route on its own item list, and an item holding a picture keeps it and takes no name', () => {
	const w = world( { block: 'sgs/card-grid', attributes: { items: [ { title: 'A' }, { title: 'B', source: PIC }, { title: 'C' } ] }, empty: rows( 'First', 'Third' ) } );
	run( w );
	assert.equal( w.flat[ 0 ].attributes.imageEmptyState, 'tile' );
	assert.deepEqual( names( w, 'items' ), [ 'First', null, 'Third' ] );
} );

test( 'negative controls: an item already named keeps its alt; counts that do not match, or two lists that both match, write the tile and no names', () => {
	const named = world( { block: 'sgs/gallery', attributes: { mediaItems: [ { alt: 'Own name' }, {} ] }, empty: rows( 'One', 'Two' ) } );
	run( named );
	assert.deepEqual( names( named ), [ 'Own name', 'Two' ] );
	const fewer = world( { block: 'sgs/gallery', attributes: { mediaItems: [ {}, {}, {} ] }, empty: rows( 'One', 'Two' ) } );
	const r = run( fewer );
	assert.equal( fewer.flat[ 0 ].attributes.itemEmptyState, 'tile' );
	assert.deepEqual( names( fewer ), [ null, null, null ] );
	assert.match( r.notes[ 0 ], /the items were not named: 0 item lists hold as many pictureless items as the 2 placeholders/ );
	const two = world( { block: 'sgs/gallery', attributes: { mediaItems: [ {}, {} ], other: [ {}, {} ] }, empty: rows( 'One', 'Two' ) } );
	run( two );
	assert.equal( two.flat[ 0 ].attributes.itemEmptyState, 'tile' );
	assert.deepEqual( names( two ), [ null, null ] );
	assert.deepEqual( run( named ).writes, [], 'a second run writes nothing' );
} );
