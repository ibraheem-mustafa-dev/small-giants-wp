// A part the block's defaults leave out is drawn in the setting record by the fixture's display switch for it
// (sgs/nav-drawer-menu: the fixture sets itemOrnament { desktop: 'index' }, so each row's number is drawn and its colour, size
// and font are measured there). A setting Fill writes from the draft element paired to that part paints nothing on a node
// without the switch, so it carries the fixture's value (lib/fill-fixture.mjs::partSwitchFor, written by
// lib/fill-resolve-element.mjs::apply). Real case: the Indus drawer, 2026-12-09: Fill wrote the number's font, size, weight
// and colour (ornamentTextFontFamily geist-mono, itemOrnamentSize 14px) and no itemOrnament, so no row showed its number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { recordFixtures } from '../lib/setting-record.mjs';
import { blockSchema } from '../lib/resolve.mjs';
import { partSwitchFor } from '../lib/fill-fixture.mjs';
import { apply } from '../lib/fill-resolve-element.mjs';

const db = openDb();
const FIXTURES = recordFixtures();
const MENU = 'sgs/nav-drawer-menu';
const SLOT = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link > .sgs-nav-drawer-menu__ornament';
const st = ( o = {} ) => ( { db, fixtures: FIXTURES, fixtureViews: new Map(), flat: [ { name: MENU, attributes: { ...o.attributes } } ], out: { writes: [], settled: [] }, calFor: () => ( { settings: {}, elements: {} } ), ...o.st } );
const switchOf = ( attr, attributes = {}, fixtures = FIXTURES ) => partSwitchFor( { db, fixtures }, MENU, blockSchema( MENU ), attr, attributes );

test( 'MUST FAIL: a setting written on the row number carries the switch that draws the number', () => {
	const s = st();
	const changed = apply( s, { index: 0, name: MENU }, 'cr-ref-x-0', { slot: SLOT }, 'font-family', { writes: [ { attr: 'ornamentTextFontFamily', value: 'geist-mono' } ], included: { 768: 'geist-mono' }, how: 'single' }, SLOT );
	assert.equal( changed, 2 );
	assert.deepEqual( s.flat[ 0 ].attributes.itemOrnament, { desktop: 'index' } );
	assert.ok( s.out.writes.some( ( w ) => 'itemOrnament' === w.attr && 'fixture-part-switch' === w.how ), 'the switch is a recorded write' );
	for ( const attr of [ 'itemOrnamentSize', 'itemOrnamentColour', 'ornamentTextFontWeight' ] ) {
		assert.deepEqual( switchOf( attr ), { itemOrnament: { desktop: 'index' } }, attr );
	}
} );

test( 'negative controls: a setting of another part, the switch itself, a switch the node holds, a wrapper setting and no fixtures carry nothing', () => {
	assert.equal( switchOf( 'itemFontFamily' ), null, 'the row label is drawn by default' );
	assert.equal( switchOf( 'itemOrnament' ), null, 'the switch does not carry itself' );
	assert.equal( switchOf( 'ornamentTextFontFamily', { itemOrnament: { desktop: 'icon' } } ), null, 'a switch the node holds is left as it is' );
	assert.equal( switchOf( 'navColour' ), null, 'a setting of the block itself' );
	assert.equal( switchOf( 'ornamentTextFontFamily', {}, null ), null, 'no fixtures read' );
	const bare = JSON.parse( JSON.stringify( FIXTURES ) );
	delete bare[ MENU ].attributes.itemOrnament;
	assert.equal( switchOf( 'ornamentTextFontFamily', {}, bare ), null, 'a fixture that draws no number gives no switch' );
	const coloured = JSON.parse( JSON.stringify( FIXTURES ) );
	coloured[ MENU ].attributes.itemOrnamentColour = '#ff0000';
	assert.deepEqual( switchOf( 'ornamentTextFontFamily', {}, coloured ), { itemOrnament: { desktop: 'index' } }, 'a styling precondition of the part is no switch' );
	assert.equal( partSwitchFor( { db, fixtures: { [ MENU ]: { attributes: { itemOrnament: { desktop: 'index' } } } } }, MENU, blockSchema( MENU ), 'noSuchSetting', {} ), null, 'a setting the DB places on no part' );
	const s = st( { attributes: { itemOrnament: { desktop: 'icon' } } } );
	apply( s, { index: 0, name: MENU }, 'cr-ref-x-0', { slot: SLOT }, 'font-family', { writes: [ { attr: 'ornamentTextFontFamily', value: 'geist-mono' } ], included: { 768: 'geist-mono' }, how: 'single' }, SLOT );
	assert.deepEqual( s.flat[ 0 ].attributes.itemOrnament, { desktop: 'icon' } );
} );
