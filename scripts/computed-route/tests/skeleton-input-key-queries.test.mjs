// A setting the seeder keys `input:<name>` paints nothing (lib/db.mjs::paintsCss, NO_PAINT_SQL), so every query that asks for
// "the block's settings with no CSS property" must return it. R258 (81d4a1901) gave mode settings such keys; each query below
// had still asked `css_property IS NULL`, so a content or mode setting keyed `input:text` was taken for a painted look and
// skipped (sgs/product-card ctaText, a text-content setting; sgs/buybox buyboxLayout, a layout).
// The framework DB is read through an in-memory database that ATTACHes it read-only and shadows `block_attributes` and
// `block_composition` with planted rows, so each case plants an `input:` row beside a plain row and a painted row.
// Tests marked MUST FAIL fail with the old queries. Mutation list: tests/skeleton-input-key-queries.mutations.json.
// Run: SGS_NO_SITE=1 node --test tests/skeleton-input-key-queries.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { frameworkDbPath } from '../lib/framework-db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { skeletonSettings } from '../lib/skeleton-write-content.mjs';
import { markerEnumRows } from '../lib/skeleton-write-units.mjs';
import { contentKeysSql, listTarget } from '../lib/fill-list-content.mjs';
import { currentSlide } from '../lib/skeleton-current-slide.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROW = ( block, attr, type, role, css, extra = {} ) => ( { block, attr, type, role, css, slot: null, source: 'sgs', enum: null, ...extra } );
const PLANTED = [
	ROW( 'x/b', 'plainText', 'string', 'text-content', null ),
	ROW( 'x/b', 'inputText', 'string', 'text-content', 'input:text' ),
	ROW( 'x/b', 'paintedText', 'string', 'text-content', 'color' ),
	ROW( 'x/c', 'inputFirst', 'string', 'text-content', 'input:text' ),
	ROW( 'x/c', 'plainLater', 'string', 'text-content', null ),
	ROW( 'x/c', 'paintedFirst', 'string', 'link-href', 'color' ),
	ROW( 'x/c', 'inputHref', 'string', 'link-href', 'input:href' ),
	ROW( 'x/n', 'count', 'number', 'content', 'input:count', { slot: 'number' } ),
	ROW( 'x/n', 'tagLabel', 'string', 'text-content', 'input:text', { slot: 'label' } ),
	ROW( 'x/rows', 'modeCols', 'string', 'layout', 'input:columns' ),
	ROW( 'x/rows', 'paintedCols', 'string', 'layout', 'gap' ),
	ROW( 'x/rows', 'slotAttr', 'string', 'content', null ),
	ROW( 'x/m', 'markerKind', 'string', 'layout', 'input:marker', { enum: '["disc","circle","square","none","decimal"]' } ),
	ROW( 'x/m', 'paintedKind', 'string', 'layout', 'list-style-type', { enum: '["disc","circle","square","none"]' } ),
	ROW( 'x/slide', 'quote', 'string', 'text-content', 'input:text' ),
	ROW( 'x/slide', 'photo', 'object', 'image-object', null ),
	ROW( 'x/slide', 'accent', 'string', 'text-content', 'color' ),
	ROW( 'x/slide', 'blank', 'string', 'content', '' ),
	ROW( 'x/slide', 'caption', 'string', 'text-content', 'input:caption', { type: 'array' } ),
];

function world() {
	const mem = new DatabaseSync( ':memory:' );
	mem.exec( `ATTACH DATABASE 'file:${ frameworkDbPath().replace( /\\/g, '/' ) }?mode=ro' AS real` );
	mem.exec( 'CREATE TABLE block_attributes AS SELECT * FROM real.block_attributes WHERE 0' );
	mem.exec( 'CREATE TABLE block_composition AS SELECT * FROM real.block_composition WHERE 0' );
	const add = mem.prepare( 'INSERT INTO block_attributes ( block_slug, attr_name, attr_type, role, css_property, canonical_slot, source, enum_values ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ? )' );
	PLANTED.forEach( ( r ) => add.run( r.block, r.attr, r.type, r.role, r.css, r.slot, r.source, r.enum ) );
	mem.prepare( 'INSERT INTO block_composition ( block_slug, accepts_allowed_blocks ) VALUES ( ?, ? )' ).run( 'x/slider', '["x/slide"]' );
	return mem;
}
const mem = world();
const facts = loadFacts( { db: mem, client: 'x' } );
const names = ( rows ) => rows.map( ( r ) => r.attr_name );

test( 'MUST FAIL: attrsByRole and firstAttrByRole return a setting keyed input: and leave out one that paints', () => {
	assert.deepEqual( names( facts.attrsByRole( 'x/b', 'text-content' ) ), [ 'plainText', 'inputText' ] );
	assert.equal( facts.firstAttrByRole( 'x/c', 'text-content' ), 'inputFirst' );
	assert.equal( facts.firstAttrByRole( 'x/c', 'link-href' ), 'inputHref', 'the painted link setting is skipped, the input: one is the first that paints nothing' );
} );

test( 'MUST FAIL: the decisions check accepts a header columns setting and a footer stacked-row setting keyed input:, and refuses one that paints', () => {
	const ask = ( rules ) => decisionsProblems( { ...facts, decisions: { ...facts.decisions, rules } } ).filter( ( p ) => /structural setting/.test( p ) );
	const slots = { rowBlock: 'x/rows', slotAttribute: 'slotAttr', slots: [ 'a', 'b', 'c' ] };
	assert.deepEqual( ask( { headerSlots: { ...slots, columnsSetting: 'modeCols' }, footerSlots: { ...slots, stackedRow: { modeCols: 1 } } } ), [] );
	const refused = ask( { headerSlots: { ...slots, columnsSetting: 'paintedCols' }, footerSlots: { ...slots, stackedRow: { paintedCols: 1 } } } );
	assert.equal( refused.length, 2, 'negative control: a setting that paints is refused in both places' );
} );

test( 'MUST FAIL: the number and label slots take settings keyed input:', () => {
	const stub = { ...facts, wrapperShells: [], composition: {}, logoBlocks: [], enumOf: () => [], displayTypes: [], attr: () => null };
	const got = skeletonSettings( stub, 'x/n' );
	assert.equal( got.number, 'count' );
	assert.equal( got.label, 'tagLabel' );
} );

test( 'MUST FAIL: a list marker kind keyed input: is a marker setting; one that paints is not', () => {
	assert.deepEqual( names( markerEnumRows( facts, 'x/m' ) ), [ 'markerKind' ] );
} );

test( 'MUST FAIL: the content settings an item fills include one keyed input: or empty, and not one that paints', () => {
	const keys = ( sql, block ) => mem.prepare( sql ).all( block ).map( ( r ) => r.attr_name );
	assert.deepEqual( keys( contentKeysSql(), 'x/slide' ), [ 'quote', 'photo', 'blank', 'caption' ] );
	assert.deepEqual( keys( contentKeysSql( [ 'string' ] ), 'x/slide' ), [ 'quote', 'blank' ], 'the type list narrows it' );
} );

test( 'MUST FAIL: currentSlide offers a slide block setting keyed input: to the item fields', () => {
	const mk = ( n, parent, tag, hole ) => [ { key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, words: 'x', membership: [] }, [ `Root/${ n }`, { template: { key: `Root/${ n }`, tag, realTag: tag, holes: hole ? [ hole ] : [], membership: { scFor: [] } } } ] ];
	const parts = [ mk( 1, 0, 'div' ), mk( 2, 1, 'div' ), mk( 3, 2, 'p', { where: 'text', path: 'cur.quote' } ), mk( 4, 2, 'image-slot', { where: 'attr:id', path: 'cur.photo' } ) ];
	const got = currentSlide( { facts: { q: ( sql, ...a ) => mem.prepare( sql ).all( ...a ) }, factRecord: { elements: Object.fromEntries( parts.map( ( p ) => p[ 1 ] ) ) }, inventory: { elements: parts.map( ( p ) => p[ 0 ] ) }, rootKey: 'Root/1#0', rootComponent: 'Root', slideBlock: 'x/slide', entry: ( e ) => ( { template: { key: e.key.replace( /#0$/, '' ) } } ) } );
	assert.deepEqual( got?.slideFields, [ { key: 'quote', element: 'Root/3' } ] );
} );

test( 'MUST FAIL: the list pass takes a child block setting keyed input: as an item key', () => {
	const target = listTarget( mem, 'x/slider', () => ( {} ) );
	assert.equal( target.kind, 'children' );
	assert.deepEqual( target.keys.map( ( k ) => k.key ), [ 'quote', 'photo', 'blank' ] );
} );

test( 'the slider reader takes its child keys from the shared definition', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'lib', 'skeleton-widgets.mjs' ), 'utf8' );
	assert.match( src, /facts\.q\( contentKeysSql\(\), child \)/ );
	assert.doesNotMatch( src, /css_property IS NULL/ );
} );
