// The skeleton reads a block's look as the node draws it (lib/skeleton-context.mjs::calSettingsFor and calPartsFor with a node):
// a text tile grid with no variant draws the card style, so its title is paired with the card's body part and its settings name
// the paths drawn there, where the default overlay look names the overlay caption's (Eye Care's brands panel, 2026-12-20).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';
import { writeRecordFixture } from '../lib/setting-record.mjs';

const ITEM = '.sgs-card-grid__item:nth-of-type(1)';
const OVERLAY_TITLE = `${ ITEM } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__title`;
const BODY_TITLE = `${ ITEM } > .sgs-card-grid__body > .sgs-card-grid__title`;
const w = ( v ) => ( { 375: v, 768: v, 1440: v } );
const record = {
	block: 'sgs/card-grid',
	elements: { '': w( {} ), [ ITEM ]: w( {} ), [ OVERLAY_TITLE ]: w( {} ) },
	settings: { titleColour: { slot: OVERLAY_TITLE, slots: [ OVERLAY_TITLE, BODY_TITLE ] } },
	text: {},
	paintStates: { card: { when: { lacks: [ 'variant' ] }, replaces: true, elements: { '': w( {} ), [ ITEM ]: w( {} ), [ BODY_TITLE ]: w( {} ) } } },
};
const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sgs-ctx-' ) );
writeRecordFixture( dir, 'sgs/card-grid', record, 'c' );
const node = ( attributes ) => ( { name: 'sgs/card-grid', attributes, innerBlocks: [] } );

test( 'MUST FAIL: a node with no variant gets the card style\'s parts and slots, a node of the overlay style and a call with no node the default look', () => {
	assert.deepEqual( Object.keys( calPartsFor( 'c', dir )( 'sgs/card-grid', node( {} ) ).elements ).sort(), [ '', ITEM, BODY_TITLE ].sort() );
	assert.deepEqual( calSettingsFor( 'c', dir )( 'sgs/card-grid', node( {} ) ).titleColour.slots, [ BODY_TITLE ] );
	assert.ok( OVERLAY_TITLE in calPartsFor( 'c', dir )( 'sgs/card-grid', node( { variant: 'overlay' } ) ).elements );
	assert.deepEqual( calSettingsFor( 'c', dir )( 'sgs/card-grid', node( { variant: 'overlay' } ) ).titleColour.slots, [ OVERLAY_TITLE ] );
	assert.ok( OVERLAY_TITLE in calPartsFor( 'c', dir )( 'sgs/card-grid' ).elements, 'no node: the default look' );
	assert.deepEqual( calSettingsFor( 'c', dir )( 'sgs/card-grid' ).titleColour.slots, [ OVERLAY_TITLE, BODY_TITLE ] );
} );
