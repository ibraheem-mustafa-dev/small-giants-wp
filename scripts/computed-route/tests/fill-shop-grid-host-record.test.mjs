// The shop's grid settings through the main road (R251, Spec 48 FR-48-61): the product list's columns and gap are SGS extension
// settings on WooCommerce's `woocommerce/product-template`, a block with no setting record. The record of such a block is derived
// from its extension rows in the framework DB (lib/setting-record-host.mjs::hostRecord): the rows with a css_property and no
// part of their own, placed on the block's root, marked derived (not proved). Fill then reads the draft's grid at the node the
// skeleton gives a draftRef and writes the settings through the resolver, as it does for any block.
// The DB here is a copy with the css_property rows the reseed gives the shop settings (settings.json rows), never the shared one.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, openDb } from '../lib/db.mjs';
import { loadRecord } from '../lib/setting-record.mjs';
import { derivedCandidates } from '../lib/setting-record-host.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const LIST = 'woocommerce/product-template';
const THREE = [ 375, 768, 1440 ];
const BASE = { display: 'block', direction: 'ltr', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'background-color': 'rgba(0, 0, 0, 0)' };
const GRID = ( cols, gap ) => ( { ...BASE, display: 'grid', 'grid-template-columns': Array( cols ).fill( '200px' ).join( ' ' ), 'row-gap': gap, 'column-gap': gap } );
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 700, h: 400 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid' } );

let work;
let db;
before( () => {
	work = fs.mkdtempSync( path.join( os.tmpdir(), 'host-record-' ) );
	const copy = path.join( work, 'framework.db' );
	fs.copyFileSync( DB_PATH, copy );
	// What the reseed writes once settings.json names the shop grid's properties (the generator copies them to the roster).
	const rw = new DatabaseSync( copy );
	rw.prepare( "UPDATE block_attributes SET css_property = 'grid-template-columns:count' WHERE block_slug = ? AND attr_name = 'sgsShopGridColumns'" ).run( LIST );
	rw.prepare( "UPDATE block_attributes SET css_property = 'grid-template-columns:min' WHERE block_slug = ? AND attr_name = 'sgsShopCardMinWidth'" ).run( LIST );
	rw.prepare( "UPDATE block_attributes SET css_property = 'gap' WHERE block_slug = ? AND attr_name = 'sgsShopGridGap'" ).run( LIST );
	// Two planted rows no real block has: an extension row on another Woo block and on a block of another namespace.
	rw.exec( 'PRAGMA foreign_keys = OFF' );
	const plant = rw.prepare( "INSERT INTO block_attributes ( block_slug, attr_name, attr_type, source, css_property ) VALUES ( ?, 'sgsPlantedGap', 'string', 'sgs-ext', 'row-gap' )" );
	plant.run( 'woocommerce/mini-cart' );
	plant.run( 'core/group' );
	rw.close();
	db = openDb( copy );
} );
after( () => {
	db?.close();
	fs.rmSync( work, { recursive: true, force: true } );
} );

const calFor = ( block ) => loadRecord( block, null, { db } );
const run = ( { grids, declared = {}, ref = { tpl: 'Root/1#0' } } ) => {
	const skeleton = [ { name: 'woocommerce/product-collection', attributes: {}, innerBlocks: [ { name: LIST, ...( ref ? { draftRef: ref } : {} ), attributes: {}, innerBlocks: [] } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'shop' );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': snap( grids[ w ] ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.entries( declared ).map( ( [ w, v ] ) => [ w, { '1:': { 'grid-template-columns': v } } ] ) ), sweep: {}, origin: {}, states: {} };
	return fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor, ledger: [], ledgerStates: [] } );
};
const DRAFT = { 1440: GRID( 3, '24px' ), 768: GRID( 2, '24px' ), 375: GRID( 1, '24px' ) };

test( 'MUST FAIL: a Woo block with root-placed extension rows has a derived record, marked derived and placing each setting on the root', () => {
	const cal = calFor( LIST );
	assert.ok( cal, 'the block gets a record' );
	assert.equal( cal.source, 'derived-from-attributes' );
	assert.match( cal.derived.why, /not proved/ );
	assert.deepEqual( Object.keys( cal.settings ).sort(), [ 'sgsShopCardMinWidth', 'sgsShopGridColumns', 'sgsShopGridGap' ] );
	assert.deepEqual( [ cal.settings.sgsShopGridColumns.slot, cal.settings.sgsShopGridColumns.property, cal.settings.sgsShopGridColumns.forms ], [ '', 'grid-template-columns', [ 'count' ] ] );
	assert.deepEqual( [ cal.settings.sgsShopGridGap.slot, cal.settings.sgsShopGridGap.property, cal.settings.sgsShopGridGap.derived ], [ '', 'gap', true ] );
	assert.deepEqual( Object.keys( cal.elements ), [ '' ], 'one root element: nothing else of the block is drawn' );
	assert.equal( cal.paintMissing, undefined, 'a derived record has a root to place on, so the paint gate does not stop it' );
} );

test( 'MUST FAIL: a planted shop draft of 3, 2 and 1 columns with a 24px gap is written those columns and that gap by Fill', () => {
	const r = run( { grids: DRAFT } );
	const columns = r.writes.filter( ( w ) => 'sgsShopGridColumns' === w.attr );
	const gap = r.writes.filter( ( w ) => 'sgsShopGridGap' === w.attr );
	assert.equal( columns.length, 1, JSON.stringify( r.writes.map( ( w ) => w.attr ) ) );
	assert.deepEqual( columns[ 0 ].after, { desktop: 3, tablet: 2, mobile: 1 } );
	assert.equal( gap.length, 1 );
	assert.deepEqual( gap[ 0 ].after, { desktop: '24px' } );
	assert.ok( ! r.writes.some( ( w ) => /^(gridTemplateColumns|columns)$/.test( w.attr ) ), 'no sgs/container setting is invented on the Woo block' );
} );

test( 'a draft whose gap changes with the width writes the gap per device', () => {
	const r = run( { grids: { 1440: GRID( 4, '32px' ), 768: GRID( 3, '24px' ), 375: GRID( 2, '16px' ) } } );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopGridColumns' === w.attr )?.after, { desktop: 4, tablet: 3, mobile: 2 } );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopGridGap' === w.attr )?.after, { desktop: '32px', tablet: '24px', mobile: '16px' } );
} );

const AUTO = ( min ) => `repeat(auto-fill, minmax(${ min }, 1fr))`;
const CLAMPED = ( px ) => `repeat(auto-fill, minmax(min(100%, ${ px }px), 1fr))`;
test( 'MUST FAIL: a draft whose grid is auto-fill gives the card minimum width, not a column count', () => {
	const r = run( { grids: DRAFT, declared: { 1440: AUTO( '220px' ), 768: AUTO( '220px' ), 375: AUTO( '160px' ) } } );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopCardMinWidth' === w.attr )?.after, { desktop: '220px', mobile: '160px' } );
	assert.equal( r.writes.find( ( w ) => 'sgsShopGridColumns' === w.attr ), undefined, 'the count is not written beside the minimum' );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopGridGap' === w.attr )?.after, { desktop: '24px' } );
} );

test( 'a minimum written as min(100%, <length>) is the length', () => {
	const r = run( { grids: DRAFT, declared: { 1440: CLAMPED( 250 ), 768: CLAMPED( 250 ), 375: CLAMPED( 150 ) } } );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopCardMinWidth' === w.attr )?.after, { desktop: '250px', mobile: '150px' } );
} );

test( 'a fixed-count draft writes the count and no card minimum', () => {
	const r = run( { grids: DRAFT, declared: { 1440: 'repeat(3, 1fr)', 768: 'repeat(2, 1fr)', 375: 'repeat(1, 1fr)' } } );
	assert.deepEqual( r.writes.find( ( w ) => 'sgsShopGridColumns' === w.attr )?.after, { desktop: 3, tablet: 2, mobile: 1 } );
	assert.equal( r.writes.find( ( w ) => 'sgsShopCardMinWidth' === w.attr ), undefined );
} );

test( 'negative controls: a block with no extension row on its root, a block of another namespace and a node with no draftRef get no write', () => {
	assert.equal( calFor( 'woocommerce/cart' ), null, 'every cart row names a part of its own: nothing to place on a root' );
	assert.equal( calFor( 'core/group' ), null );
	assert.deepEqual( run( { grids: DRAFT, ref: null } ).writes.filter( ( w ) => /^sgsShop/.test( w.attr ) ), [] );
} );

test( 'MUST FAIL: the derived record is for every Woo host block with a root row, never a shop-only list and never a block of another namespace', () => {
	const cal = calFor( 'woocommerce/mini-cart' );
	assert.equal( cal?.source, 'derived-from-attributes', 'another Woo block gets its own derived record' );
	assert.deepEqual( Object.keys( cal.settings ), [ 'sgsPlantedGap' ] );
	assert.equal( calFor( 'core/group' ), null, 'a core block with the same kind of row keeps no derived record' );
} );

test( 'MUST FAIL: only a derived record offers its rows as candidates, a proved record never', () => {
	const derived = calFor( LIST );
	assert.deepEqual( derivedCandidates( db, derived, LIST, 'grid-template-columns' ).map( ( r ) => r.attr_name ).sort(), [ 'sgsShopCardMinWidth', 'sgsShopGridColumns' ] );
	assert.deepEqual( derivedCandidates( db, { ...derived, source: 'record' }, LIST, 'grid-template-columns' ), [] );
	assert.deepEqual( derivedCandidates( db, derived, LIST, 'color' ), [] );
} );
