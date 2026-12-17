// The shop's grid settings through the main road (R251, R250, Spec 48 FR-48-61 "Host blocks", FR-48-119): the product list's columns
// and gap are SGS extension settings on WooCommerce's `woocommerce/product-template`. Since R257 that block has a proved setting
// record (wc-product-template.json, the DB's `setting_placements`), so Fill reads it like any block's: the record places each
// setting on the list's element in the client's site look, and Fill reads the draft's grid at the node the skeleton gives a
// draftRef and writes the settings through the resolver. The site look is a fixture here (the builder's output for the list: the
// root element and the value forms of the two grid settings). The derived record of lib/setting-record-host.mjs answers only for a
// host block with no proved record, so its tests use a planted host block, `woocommerce/planted-grid`, that no record names.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, openDb } from '../lib/db.mjs';
import { loadRecord } from '../lib/setting-record.mjs';
import { modifierCandidates } from '../lib/setting-record-host.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const LIST = 'woocommerce/product-template';
const PLANTED = 'woocommerce/planted-grid';
const THREE = [ 375, 768, 1440 ];
const BASE = { display: 'block', direction: 'ltr', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'background-color': 'rgba(0, 0, 0, 0)' };
const GRID = ( cols, gap ) => ( { ...BASE, display: 'grid', 'grid-template-columns': Array( cols ).fill( '200px' ).join( ' ' ), 'row-gap': gap, 'column-gap': gap } );
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 700, h: 400 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid' } );

let work;
let db;
let lookDir;
before( () => {
	work = fs.mkdtempSync( path.join( os.tmpdir(), 'host-record-' ) );
	const copy = path.join( work, 'framework.db' );
	fs.copyFileSync( DB_PATH, copy );
	// What the reseed writes once settings.json names the shop grid's properties (the generator copies them to the roster).
	const rw = new DatabaseSync( copy );
	// Planted rows no real block has: extension rows on Woo blocks that no record names (a block with root rows, a block whose only
	// row names a part) and on a block of another namespace.
	rw.exec( 'PRAGMA foreign_keys = OFF' );
	const plant = rw.prepare( "INSERT INTO block_attributes ( block_slug, attr_name, attr_type, source, css_property, css_element ) VALUES ( ?, ?, 'string', 'sgs-ext', ?, ? )" );
	plant.run( 'woocommerce/mini-cart', 'sgsPlantedGap', 'row-gap', null );
	plant.run( 'core/group', 'sgsPlantedGap', 'row-gap', null );
	plant.run( PLANTED, 'sgsShopGridColumns', 'grid-template-columns:count', null );
	plant.run( PLANTED, 'sgsShopCardMinWidth', 'grid-template-columns:min', null );
	plant.run( PLANTED, 'sgsShopGridGap', 'gap', null );
	plant.run( 'woocommerce/planted-part', 'sgsPlantedBar', 'background-color', 'bar' );
	rw.close();
	db = openDb( copy );
	// The site look of the list: its root draws the grid; the settings' value forms are a count and a minimum width.
	const box = { display: 'grid', 'grid-template-columns': '200px 200px', 'column-gap': '16px', 'row-gap': '16px' };
	lookDir = path.join( work, 'look' );
	fs.mkdirSync( path.join( lookDir, 'c' ), { recursive: true } );
	fs.writeFileSync( path.join( lookDir, 'c', 'wc-product-template.json' ), JSON.stringify( {
		block: LIST, format: 1, elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, box ] ) ) },
		pathClasses: { '': [ 'wc-block-product-template', 'sgs-shop-set', 'sgs-wc-product-template', 'wp-block-woocommerce-product-template' ] },
		pathAttrs: {}, settingFacts: { sgsShopGridColumns: { forms: [ 'count' ] }, sgsShopCardMinWidth: { forms: [ 'min' ] } },
		conditionalParts: {}, discovered: [], text: [], presence: {}, link: [], themeLoaded: {}, outside: [], site: 'c',
	} ) );
} );
after( () => {
	db?.close();
	fs.rmSync( work, { recursive: true, force: true } );
} );

const calFor = ( block ) => loadRecord( block, LIST === block ? 'c' : null, { db, dir: lookDir, build: false } );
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

test( 'MUST FAIL: a Woo block with a proved record is read from the record, never derived from its rows', () => {
	const cal = calFor( LIST );
	assert.equal( cal.source, 'setting-record' );
	assert.equal( cal.derived, undefined );
	for ( const name of [ 'sgsShopGridColumns', 'sgsShopCardMinWidth', 'sgsShopGridGap' ] ) {
		assert.equal( cal.settings[ name ]?.slot, '', `${ name } is placed on the list's root by the record` );
		assert.ok( ! cal.settings[ name ].derived, `${ name } is a proved placement` );
	}
	assert.deepEqual( [ cal.settings.sgsShopGridColumns.forms, cal.settings.sgsShopCardMinWidth.forms ], [ [ 'count' ], [ 'min' ] ] );
} );

test( 'MUST FAIL: a Woo block no record names, with root-placed extension rows, has a derived record, marked derived and placing each setting on the root', () => {
	const cal = calFor( PLANTED );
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
	assert.equal( calFor( 'woocommerce/planted-part' ), null, 'every row names a part of its own: nothing to place on a root' );
	assert.equal( calFor( 'core/group' ), null );
	assert.deepEqual( run( { grids: DRAFT, ref: null } ).writes.filter( ( w ) => /^sgsShop/.test( w.attr ) ), [] );
} );

test( 'MUST FAIL: the derived record is for every Woo host block with a root row, never a shop-only list and never a block of another namespace', () => {
	const cal = calFor( 'woocommerce/mini-cart' );
	assert.equal( cal?.source, 'derived-from-attributes', 'another Woo block gets its own derived record' );
	assert.deepEqual( Object.keys( cal.settings ), [ 'sgsPlantedGap' ] );
	assert.equal( calFor( 'core/group' ), null, 'a core block with the same kind of row keeps no derived record' );
} );

test( 'MUST FAIL: a record offers the modifier rows of its settings as candidates: a derived record every row, a proved record only the rows that name a modifier, a block of no host namespace none', () => {
	const derived = calFor( PLANTED );
	assert.deepEqual( modifierCandidates( db, derived, PLANTED, 'grid-template-columns' ).map( ( r ) => r.attr_name ).sort(), [ 'sgsShopCardMinWidth', 'sgsShopGridColumns' ] );
	assert.deepEqual( modifierCandidates( db, derived, PLANTED, 'color' ), [] );
	const proved = calFor( LIST );
	assert.deepEqual( modifierCandidates( db, proved, LIST, 'grid-template-columns' ).map( ( r ) => r.attr_name ).sort(), [ 'sgsShopCardMinWidth', 'sgsShopGridColumns' ], 'the proved list record offers its two track rows' );
	assert.deepEqual( modifierCandidates( db, proved, LIST, 'gap' ), [], 'a plain `gap` row is candidates() own' );
	assert.deepEqual( modifierCandidates( db, proved, 'sgs/container', 'grid-template-columns' ), [], 'a block of no host namespace gets none' );
} );
