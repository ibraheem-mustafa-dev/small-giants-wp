// What shape a setting holds, read from the setting record and the block's code rather than a database column that has not
// caught up (Spec 48 FR-48-6): a column setting the record found painting nothing with a track list holds a count, on the root
// its manifest marks `isWrapper` (sgs/icon-list `listColumns`); a setting the record painted with a box of sides is a box
// (sgs/card-grid `margin`, whose box_family is empty); a setting of one padding axis takes one value for its two sides
// (`padding-block`); and a size beside an empty unit setting is held in px (sgs/nav-bar-menu `itemFontSize`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadRecord, keywordLeavesOf, numberLeavesOf, pointLeavesOf, sidesOf } from '../lib/setting-record.mjs';
import { resolve, isBoxRow } from '../lib/resolve.mjs';
import { candidates, openDb } from '../lib/db.mjs';
import { axisOf } from '../lib/css-families.mjs';

const BLOCK = 'sgs/demo';
const CLIENT = 'demo-client';
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
const THREE = [ 375, 768, 1440 ];

function demoDb( { rows = [], testedNoPaint = [], attrs = [] } ) {
	const db = new DatabaseSync( ':memory:' );
	db.exec( `CREATE TABLE setting_placements ( block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT, tiers TEXT, kind TEXT, unproved TEXT, accepted TEXT, selector TEXT, setting_values TEXT, symbolic TEXT );
		CREATE TABLE setting_record_blocks ( block_slug TEXT, tested_no_paint TEXT, replaces_block TEXT, unvalued TEXT );
		CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, default_value TEXT, enum_values TEXT, is_responsive INT, css_property TEXT, css_element TEXT, css_state TEXT, css_tier TEXT, tier_shape TEXT, box_family TEXT, source TEXT, role TEXT, canonical_slot TEXT );` );
	const put = db.prepare( 'INSERT INTO setting_placements VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )' );
	rows.forEach( ( r ) => put.run( BLOCK, r.setting, r.part, JSON.stringify( r.props ), '', '[]', 'value', null, null, '', JSON.stringify( r.values ), null ) );
	db.prepare( 'INSERT INTO setting_record_blocks VALUES ( ?, ?, ?, ? )' ).run( BLOCK, JSON.stringify( testedNoPaint ), '[]', '[]' );
	const attr = db.prepare( 'INSERT INTO block_attributes ( block_slug, attr_name, attr_type, css_property, css_element, tier_shape, source ) VALUES ( ?, ?, ?, ?, ?, ?, ? )' );
	attrs.forEach( ( a ) => attr.run( BLOCK, a.attr, a.type || 'object', a.property, a.element, a.shape ?? null, 'sgs' ) );
	return db;
}

function lookDir() {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-record-shapes-' ) );
	fs.mkdirSync( path.join( dir, CLIENT ), { recursive: true } );
	const look = { key: 'k1', elements: { '': at( { _tag: 'ul', display: 'block' } ), '.sgs-demo__item': at( { _tag: 'li', display: 'list-item' } ) }, pathClasses: { '': [ 'sgs-demo' ], '.sgs-demo__item': [ 'sgs-demo__item' ] } };
	fs.writeFileSync( path.join( dir, CLIENT, 'demo.json' ), JSON.stringify( look ) );
	return dir;
}

const columns = ( extra = {} ) => demoDb( { testedNoPaint: [ 'listColumns' ], attrs: [ { attr: 'listColumns', property: 'grid-template-columns', element: 'wrapper', shape: 'tier_object', ...extra } ] } );
const load = ( db, wrappers = [ 'wrapper' ] ) => loadRecord( BLOCK, CLIENT, { db, dir: lookDir(), build: false, elementsOf: () => ( {} ), wrappersOf: () => new Set( wrappers ) } );

test( 'MUST FAIL: a column setting no track list painted is placed on the root its manifest marks isWrapper, holding a count', () => {
	const r = load( columns() );
	assert.equal( r.settings.listColumns?.slot, '' );
	assert.deepEqual( r.settings.listColumns.forms, [ 'count' ] );
	assert.equal( r.unplaced.listColumns, undefined );
} );

test( 'negative controls: an element the manifest does not mark as the root stays unplaced, and another property or a flat setting is no count', () => {
	assert.match( load( columns(), [] ).unplaced.listColumns, /not drawn in the default look/ );
	assert.deepEqual( load( demoDb( { testedNoPaint: [ 'listGap' ], attrs: [ { attr: 'listGap', property: 'gap', element: 'wrapper', shape: 'tier_object' } ] } ) ).settings.listGap.forms, [] );
	assert.deepEqual( load( columns( { shape: null } ) ).settings.listColumns.forms, [] );
} );

test( 'MUST FAIL: a setting the record painted with a box of sides is a box in the shape it was painted, flat or per device', () => {
	const values = ( v ) => [ { setting: 'margin', part: 'ROOT', props: [ 'margin' ], values: v } ];
	const box = { top: '1px', right: '2px', bottom: '3px', left: '4px' };
	assert.deepEqual( sidesOf( [ { setting_values: JSON.stringify( [ { desktop: box, tablet: box } ] ) } ] ), [ 'device' ] );
	assert.deepEqual( sidesOf( [ { setting_values: JSON.stringify( [ box ] ) } ] ), [ 'flat' ] );
	assert.deepEqual( sidesOf( [ { setting_values: JSON.stringify( [ '37px', { desktop: '4px' }, { top: '1px' } ] ) } ] ), [], 'a length, a length per device and a partial box are no box' );
	const r = load( demoDb( { rows: values( [ { desktop: box } ] ), attrs: [ { attr: 'margin', property: 'margin', element: 'wrapper', shape: 'tier_object' } ] } ) );
	assert.deepEqual( r.settings.margin.sides, [ 'device' ] );
	assert.equal( isBoxRow( { tier_shape: 'tier_object' }, r.settings.margin ), true );
	assert.equal( isBoxRow( { tier_shape: null }, r.settings.margin ), false, 'a flat setting is a box only when a flat box painted' );
	assert.equal( isBoxRow( { tier_shape: 'tier_object' }, {} ), false );
	assert.equal( isBoxRow( { box_family: 'margin' }, {} ), true );
} );

const db = openDb();
const row = ( block, attr ) => db.prepare( 'SELECT box_family, tier_shape, css_property FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
const setting = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], ...extra } );
const paint = ( p ) => Object.fromEntries( THREE.map( ( w ) => [ w, p ] ) );
const ask = ( block, slot, prop, perWidth, settings, elements, siblings = {} ) => resolve( { block, slot, prop, perWidth, siblings }, { db, calibration: { block, settings, elements }, current: {}, log: [] } );

test( 'MUST FAIL: a margin the record paints as a box per device is written into each device\'s box, though its database row names no box', () => {
	assert.equal( row( 'sgs/card-grid', 'margin' ).box_family, null, 'the fact this test stands on: the database row names no box' );
	const r = ask( 'sgs/card-grid', '', 'margin-top', { 375: '20px', 768: '20px', 1440: '20px' }, { margin: setting( '', 'margin', { sides: [ 'device' ] } ) }, { '': paint( { 'margin-top': '0px' } ) } );
	assert.deepEqual( r.writes?.[ 0 ]?.value?.desktop, { top: '20px' } );
	const plain = ask( 'sgs/card-grid', '', 'margin-top', { 375: '20px', 768: '20px', 1440: '20px' }, { margin: setting( '', 'margin' ) }, { '': paint( { 'margin-top': '0px' } ) } );
	assert.notDeepEqual( plain.writes?.[ 0 ]?.value?.desktop, { top: '20px' }, 'negative control: without the record\'s box the side is not written as a box' );
} );

test( 'MUST FAIL: a padding side reaches the setting of its axis, which holds one value where the two sides agree', () => {
	assert.equal( axisOf( 'padding-top' ), 'padding-block' );
	assert.equal( axisOf( 'padding-left' ), 'padding-inline' );
	assert.equal( axisOf( 'margin-top' ), null, 'a margin pair holds a place, not two margins' );
	assert.equal( axisOf( 'gap' ), null );
	assert.equal( row( 'sgs/mega-panel', 'drawerLinkPaddingY' ).css_property, 'padding-block' );
	assert.ok( candidates( db, 'sgs/mega-panel', 'padding-top' ).some( ( r ) => 'drawerLinkPaddingY' === r.attr_name ) );
	assert.ok( ! candidates( db, 'sgs/mega-panel', 'padding-left' ).some( ( r ) => 'drawerLinkPaddingY' === r.attr_name ), 'the other axis does not reach it' );
	const S = '.sgs-mega-panel__drawer-links';
	const settings = { drawerLinkPaddingY: setting( S, 'padding' ) };
	const elements = { '': paint( {} ), [ S ]: paint( { 'padding-top': '0px', 'padding-bottom': '0px' } ) };
	const agree = ask( 'sgs/mega-panel', S, 'padding-top', paint( '7px' ), settings, elements, { 'padding-bottom': paint( '7px' ), 'padding-left': paint( '0px' ), 'padding-right': paint( '0px' ) } );
	assert.deepEqual( agree.writes?.map( ( w ) => [ w.attr, w.value ] ), [ [ 'drawerLinkPaddingY', '7px' ] ] );
	const differ = ask( 'sgs/mega-panel', S, 'padding-top', paint( '7px' ), settings, elements, { 'padding-bottom': paint( '9px' ), 'padding-left': paint( '0px' ), 'padding-right': paint( '0px' ) } );
	assert.equal( differ.gap, 'shape', 'two different sides are refused, never written as one' );
} );

test( 'MUST FAIL: a size beside a unit setting left empty is written in px; a line height beside one stays a multiplier', () => {
	const S = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item > .sgs-nav-bar-menu__link';
	const size = ask( 'sgs/nav-bar-menu', S, 'font-size', paint( '13.5px' ), { itemFontSize: setting( S, 'font-size' ) }, { '': paint( {} ), [ S ]: paint( { 'font-size': '16px' } ) } );
	assert.equal( size.writes?.[ 0 ]?.attr, 'itemFontSize' );
	assert.equal( size.writes[ 0 ].value.desktop, 13.5 );
	assert.ok( ! size.writes.some( ( w ) => 'itemFontSizeUnit' === w.attr && '' === w.value ) );
} );

test( 'MUST FAIL: a size the record painted only with a bare number per device is written as the px count', () => {
	const vals = ( v ) => [ { setting_values: JSON.stringify( v ) } ];
	assert.equal( numberLeavesOf( vals( [ { desktop: 37, tablet: 23, mobile: 7 } ] ) ), true );
	assert.equal( numberLeavesOf( vals( [ { desktop: '37px', tablet: '23px' } ] ) ), false, 'a length per device is no number' );
	assert.equal( numberLeavesOf( vals( [ { desktop: 37 }, { desktop: '37px' } ] ) ), false, 'a setting that also painted with a length keeps the length' );
	assert.equal( numberLeavesOf( [] ), false );
	const r = load( demoDb( { rows: [ { setting: 'ringSize', part: 'ROOT', props: [ 'width', 'height' ], values: [ { desktop: 37, tablet: 23, mobile: 7 } ] } ], attrs: [ { attr: 'ringSize', property: 'height,width', element: 'wrapper', shape: 'tier_object' } ] } ) );
	assert.equal( r.settings.ringSize.leaves, 'number' );
	// The accordion's ring: its record (data/setting-records/accordion.json) proves bare numbers, and its block.json types the
	// setting as an object, so only the record says each device holds a number.
	const S = '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header > .sgs-accordion-item__icons';
	const ring = ( extra ) => ask( 'sgs/accordion', S, 'width', paint( '36px' ), { iconCircleSize: setting( S, 'width', { properties: [ 'height', 'width' ], ...extra } ) }, { '': paint( {} ), [ S ]: paint( { width: '24px' } ) } );
	assert.equal( ring( { leaves: 'number' } ).writes?.[ 0 ]?.value?.desktop, 36 );
	assert.equal( ring( {} ).writes?.[ 0 ]?.value?.desktop, '36px', 'negative control: without the record numbers the length is written as text' );
} );

test( 'MUST FAIL: a setting the record painted with a CSS keyword per device, whose choices the database does not list, takes the draft\'s keyword', () => {
	const row = ( over ) => ( { kind: 'value', props: [ 'text-align' ], setting_values: JSON.stringify( [ { desktop: 'right', tablet: 'left' } ] ), ...over } );
	assert.equal( keywordLeavesOf( [ row() ], 'text-align' ), true );
	assert.equal( keywordLeavesOf( [ row( { kind: 'switched-on' } ) ], 'text-align' ), false, 'a switch that turns a look on holds its own word' );
	assert.equal( keywordLeavesOf( [ row(), row( { props: [ 'inset' ] } ) ], 'text-align' ), false, 'a setting that paints another property too is no plain keyword' );
	assert.equal( keywordLeavesOf( [ row( { setting_values: JSON.stringify( [ { desktop: '12px' } ] ) } ) ], 'text-align' ), false, 'a length is no keyword' );
	assert.equal( keywordLeavesOf( [ row( { setting_values: '[]' } ) ], 'text-align' ), false );
	assert.equal( keywordLeavesOf( [ row() ], undefined ), false );
	// The basket panel's empty message: its block.json types the alignment as an object and lists no choices.
	const S = '.sgs-cart__panel > .sgs-cart__panel-inner > template > .sgs-cart__panel-empty';
	const align = ( extra ) => ask( 'sgs/cart', S, 'text-align', paint( 'center' ), { panelEmptyTextAlign: setting( S, 'text-align', extra ) }, { '': paint( {} ), [ S ]: paint( { 'text-align': 'left' } ) } );
	assert.deepEqual( align( { leaves: 'keyword' } ).writes?.[ 0 ]?.value, { desktop: 'center', tablet: 'center', mobile: 'center' } );
	assert.equal( align( {} ).gap, 'shape', 'negative control: without the record\'s keywords nothing says the setting holds one' );
	const r = load( demoDb( { rows: [ { setting: 'noteAlign', part: 'ROOT', props: [ 'text-align' ], values: [ { desktop: 'center', tablet: 'right', mobile: 'left' } ] } ], attrs: [ { attr: 'noteAlign', property: 'text-align', element: 'wrapper', shape: 'tier_object' } ] } ) );
	assert.equal( r.settings.noteAlign.leaves, 'keyword' );
} );

test( 'MUST FAIL: a setting the record painted with an {x, y} focal point per device takes the draft\'s position as that pair of shares', () => {
	const row = ( over ) => ( { kind: 'switched-on', props: [ 'object-position' ], setting_values: JSON.stringify( [ { desktop: { x: 0.2, y: 0.3 }, tablet: { x: 0.6, y: 0.7 } } ] ), ...over } );
	assert.equal( pointLeavesOf( [ row() ], 'object-position' ), true );
	assert.equal( pointLeavesOf( [ row( { props: [ 'object-position', 'object-fit' ] } ) ], 'object-position' ), false, 'a setting that paints another property too is no plain point' );
	assert.equal( pointLeavesOf( [ row( { setting_values: JSON.stringify( [ { desktop: '20% 30%' } ] ) } ) ], 'object-position' ), false, 'a position string is no point' );
	assert.equal( pointLeavesOf( [ row( { props: [ 'width' ] } ) ], 'width' ), false, 'another property is no position' );
	assert.equal( pointLeavesOf( [ row( { setting_values: '[]' } ) ], 'object-position' ), false );
	const S = '.sgs-media-el';
	const focal = ( raw, extra ) => ask( 'sgs/decorative-image', S, 'object-position', paint( raw ), { layerFocal: setting( S, 'object-position', extra ) }, { '': paint( {} ), [ S ]: paint( { 'object-position': '50% 50%' } ) } );
	assert.deepEqual( focal( '50% 25%', { leaves: 'point' } ).writes?.[ 0 ]?.value, { desktop: { x: 0.5, y: 0.25 }, tablet: { x: 0.5, y: 0.25 }, mobile: { x: 0.5, y: 0.25 } } );
	assert.deepEqual( focal( 'left top', { leaves: 'point' } ).writes?.[ 0 ]?.value?.desktop, { x: 0, y: 0 } );
	assert.equal( focal( '10px 20px', { leaves: 'point' } ).gap, 'shape', 'a length offset is no share of the picture' );
	assert.notDeepEqual( focal( '50% 25%', {} ).writes?.[ 0 ]?.value?.desktop, { x: 0.5, y: 0.25 }, 'negative control: without the record\'s points the position stays the text it was' );
	const r = load( demoDb( { rows: [ { setting: 'noteFocal', part: 'ROOT', props: [ 'object-position' ], values: [ { desktop: { x: 0.2, y: 0.3 }, tablet: { x: 0.6, y: 0.7 } } ] } ], attrs: [ { attr: 'noteFocal', property: 'object-position', element: 'wrapper', shape: 'tier_object' } ] } ) );
	assert.equal( r.settings.noteFocal.leaves, 'point' );
} );
