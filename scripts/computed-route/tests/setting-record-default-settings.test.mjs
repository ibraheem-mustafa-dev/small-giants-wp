// A block with a paint state that replaces the default's parts lists each setting at every path any way of drawing gives its part
// (lib/setting-record.mjs::partPaths). The same path can carry the part's class in one way of drawing and another class in the
// next (a toggle row's summary carries the row link's class where the split row's summary is only its caret host), so a node that
// draws the default look alone reads `defaultSettings`, the settings as that look alone gives them, and a node a replacing state
// matches reads the union narrowed to the paths it draws (lib/paint-state.mjs::calibrationForNode). An in-memory database and a
// hand-written look.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadRecord } from '../lib/setting-record.mjs';
import { calibrationForNode } from '../lib/paint-state.mjs';

const BLOCK = 'sgs/demo';
const CLIENT = 'demo-client';
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
const LINK = '.sgs-demo__bar > .sgs-demo__item:nth-of-type(1) > .sgs-demo__link';
const ROW_LINK = '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2) > .sgs-demo__row > .sgs-demo__link';
const SUM = '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2) > .sgs-demo__row > .sgs-demo__sum';
const common = { '': at( { _tag: 'div' } ), '.sgs-demo__bar': at( { _tag: 'div' } ), '.sgs-demo__bar > .sgs-demo__item:nth-of-type(1)': at( { _tag: 'div' } ), '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2)': at( { _tag: 'div' } ), '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2) > .sgs-demo__row': at( { _tag: 'div' } ) };
const classes = { '': [ 'sgs-demo' ], '.sgs-demo__bar': [ 'sgs-demo__bar' ], '.sgs-demo__bar > .sgs-demo__item:nth-of-type(1)': [ 'sgs-demo__item' ], '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2)': [ 'sgs-demo__item' ], '.sgs-demo__bar > .sgs-demo__item:nth-of-type(2) > .sgs-demo__row': [ 'sgs-demo__row' ] };

// The default look draws a plain link and a split row (its link and a caret host); the toggle state draws the row as one summary
// carrying the link class.
const BADGE = '.sgs-demo__bar > .sgs-demo__item:nth-of-type(1) > .sgs-demo__badge';
const look = ( replaces = true ) => ( {
	key: 'k',
	elements: { ...common, [ LINK ]: at( { _tag: 'a' } ), [ ROW_LINK ]: at( { _tag: 'a' } ), [ SUM ]: at( { _tag: 'summary' } ) },
	pathClasses: { ...classes, [ LINK ]: [ 'sgs-demo__link' ], [ ROW_LINK ]: [ 'sgs-demo__link' ], [ SUM ]: [ 'sgs-demo__sum' ] },
	paintStates: { toggle: { when: { equals: { action: 'toggle' } }, ...( replaces ? { replaces: true } : {} ), elements: { ...common, [ LINK ]: at( { _tag: 'a' } ), [ SUM ]: at( { _tag: 'summary' } ) }, pathClasses: { ...classes, [ LINK ]: [ 'sgs-demo__link' ], [ SUM ]: [ 'sgs-demo__sum', 'sgs-demo__link' ] } },
		// A state that only lays a part over the default (a badge only a partner setting draws) stays in the default look's record.
		badge: { when: { equals: { badged: true } }, elements: { [ BADGE ]: at( { _tag: 'span' } ) }, pathClasses: { [ BADGE ]: [ 'sgs-demo__badge' ] } } },
} );

const SETTINGS = [ [ 'linkBg', 'sgs-demo__link' ], [ 'badgeBg', 'sgs-demo__badge' ] ];
function db() {
	const d = new DatabaseSync( ':memory:' );
	d.exec( `CREATE TABLE setting_placements ( block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT, tiers TEXT, kind TEXT, unproved TEXT, accepted TEXT, selector TEXT, setting_values TEXT, symbolic TEXT );
		CREATE TABLE setting_record_blocks ( block_slug TEXT, tested_no_paint TEXT, replaces_block TEXT, unvalued TEXT );
		CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, default_value TEXT, enum_values TEXT, is_responsive INT, css_property TEXT, css_element TEXT, css_state TEXT, css_tier TEXT, tier_shape TEXT, box_family TEXT, source TEXT, role TEXT, canonical_slot TEXT );` );
	for ( const [ name, part ] of SETTINGS ) {
		d.prepare( 'INSERT INTO setting_placements VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )' ).run( BLOCK, name, part, JSON.stringify( [ 'background-color' ] ), '', '[]', 'value', null, null, '', null, null );
	}
	d.prepare( 'INSERT INTO setting_record_blocks VALUES ( ?, ?, ?, ? )' ).run( BLOCK, '[]', '[]', '[]' );
	return d;
}

function record( l ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-default-settings-' ) );
	fs.mkdirSync( path.join( dir, CLIENT ), { recursive: true } );
	fs.writeFileSync( path.join( dir, CLIENT, 'demo.json' ), JSON.stringify( l ) );
	return loadRecord( BLOCK, CLIENT, { db: db(), dir, build: false } );
}
const node = ( attributes = {} ) => ( { name: BLOCK, attributes, innerBlocks: [] } );

test( 'MUST FAIL: the settings list a part at every path a way of drawing gives it, and `defaultSettings` only the default look\'s', () => {
	const r = record( look() );
	assert.deepEqual( r.settings.linkBg.slots.sort(), [ LINK, ROW_LINK, SUM ].sort(), 'the union: the toggle row\'s summary carries the link class' );
	assert.deepEqual( r.defaultSettings.linkBg.slots.sort(), [ LINK, ROW_LINK ].sort(), 'the default look alone: its summary is a caret host' );
} );

test( 'MUST FAIL: a node that matches no state reads the default look\'s settings; a node a replacing state matches reads its own paths', () => {
	const r = record( look() );
	assert.deepEqual( calibrationForNode( r, node() ).settings.linkBg.slots.sort(), [ LINK, ROW_LINK ].sort() );
	const toggled = calibrationForNode( r, node( { action: 'toggle' } ) );
	assert.equal( toggled.paintState, 'toggle' );
	assert.deepEqual( toggled.settings.linkBg.slots.sort(), [ LINK, SUM ].sort() );
} );

test( 'negative controls: a look whose state does not replace has no `defaultSettings` and keeps its settings', () => {
	const r = record( look( false ) );
	assert.equal( r.defaultSettings, undefined );
	assert.deepEqual( r.settings.linkBg.slots.sort(), [ LINK, ROW_LINK ].sort() );
} );

test( 'MUST FAIL: a state that does not replace stays in the default settings (a part only it draws is still placed)', () => {
	const r = record( look() );
	assert.deepEqual( r.settings.badgeBg.slots, [ BADGE ] );
	assert.deepEqual( r.defaultSettings.badgeBg?.slots, [ BADGE ] );
} );

test( 'negative control: with no `defaultSettings` the narrowing to drawn paths still names the summary the default look draws (the leak the default settings close)', () => {
	const { defaultSettings, ...bare } = record( look() );
	assert.ok( defaultSettings );
	assert.deepEqual( calibrationForNode( bare, node() ).settings.linkBg.slots.sort(), [ LINK, ROW_LINK, SUM ].sort() );
} );
