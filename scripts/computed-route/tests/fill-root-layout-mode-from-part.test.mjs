// A layout mode (display) read from an element below a block's root is never written to a setting calibrated at the root
// (lib/fill-part-pairing.mjs::unpairedPart). Eye Care's Google reviews block took `layout: flex` from the display:flex read on a
// reviewer avatar inside a review card, so the block root became a flex row and the header row (score, stars, buttons) shrank to
// its content (619px where the draft's is 1282px, EC-076); Mama's trust bar took `layout` from its badge icon svg (MM-170).
// Real inputs: Eye Care's checked-in google-reviews record (tests/fixtures/records/eye-care-ward-end), the avatar slots in it;
// Mama's trust-bar slot and value from its Home fill report (no record of that block is checked in, so its calibration is the
// recorded test's shape: `layout` painting display at the root); Indus's nav-bar-menu record as the control for a setting
// calibrated at a part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const reviews = loadCalibration( FIXTURE_RECORDS, 'sgs/google-reviews', 'eye-care-ward-end' );
const navbar = loadCalibration( FIXTURE_RECORDS, 'sgs/nav-bar-menu', 'indus-foods' );
assert.ok( reviews?.elements, 'the checked-in google-reviews record for eye-care-ward-end is missing: node tools/record-fixtures.mjs --client eye-care-ward-end --blocks sgs/google-reviews' );
assert.ok( navbar?.elements, 'the checked-in nav-bar-menu record for indus-foods is missing' );

const ask = ( { block, cal, attr, readSlot, prop = 'display', value = 'flex' } ) => unpairedPart( { db, block, cal, attr, readSlot, prop, value } );
const AVATAR = Object.keys( reviews.elements ).find( ( s ) => /__avatar$/.test( s ) );
const paint = ( display ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display } ] ) );

test( 'MUST FAIL: the root layout setting is not written from the display read on a reviewer avatar (the real Eye Care record)', () => {
	assert.equal( '', reviews.settings.layout.slot, 'the record calibrates layout at the block root' );
	assert.match( String( ask( { block: 'sgs/google-reviews', cal: reviews, attr: 'layout', readSlot: AVATAR } ) ), /^unpaired-part: layout paints the root of sgs\/google-reviews, but display flex was read from ".*__avatar"/ );
} );

test( 'every element below the root that the Eye Care record measures is refused for the root layout, and the root itself is written', () => {
	const below = Object.keys( reviews.elements ).filter( ( s ) => '' !== s && ! s.startsWith( '::' ) );
	assert.ok( below.length > 10, `${ below.length } elements below the root` );
	for ( const slot of below ) {
		assert.match( String( ask( { block: 'sgs/google-reviews', cal: reviews, attr: 'layout', readSlot: slot, value: 'grid' } ) ), /^unpaired-part/, slot );
	}
	assert.equal( ask( { block: 'sgs/google-reviews', cal: reviews, attr: 'layout', readSlot: '' } ), null );
} );

test( 'MUST FAIL: Mama\'s trust bar `layout` is not written from the badge icon svg (the Home fill report row, cr-ref-home-30)', () => {
	const SVG = '.sgs-trust-bar__badge:nth-of-type(1) > .sgs-trust-bar__icon > svg';
	const cal = {
		block: 'sgs/trust-bar',
		elements: { '': paint( 'grid' ), [ SVG ]: paint( 'flex' ) },
		settings: { layout: { slot: '', slots: [ '' ], property: 'display', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } },
		discovered: {},
	};
	assert.match( String( ask( { block: 'sgs/trust-bar', cal, attr: 'layout', readSlot: SVG, value: 'inline-flex' } ) ), /^unpaired-part: layout paints the root of sgs\/trust-bar/ );
	assert.equal( ask( { block: 'sgs/trust-bar', cal, attr: 'layout', readSlot: '', value: 'inline-flex' } ), null, 'the root\'s own display is still written' );
} );

test( 'control: a layout setting calibration measured painting that element is written from it', () => {
	const own = { ...reviews, settings: { ...reviews.settings, layout: { ...reviews.settings.layout, slots: [ '', AVATAR ], property: 'display' } } };
	assert.equal( ask( { block: 'sgs/google-reviews', cal: own, attr: 'layout', readSlot: AVATAR } ), null );
} );

test( 'control: a property that is not a layout mode read below the root is not this rule\'s', () => {
	assert.equal( ask( { block: 'sgs/google-reviews', cal: reviews, attr: 'layout', readSlot: AVATAR, prop: 'gap', value: '8px' } ), null );
} );

test( 'control (Indus nav bar): a setting calibrated at a part (splitSide, at the menu items) keeps the answer it had: this rule does not reach it', () => {
	const slot = navbar.settings.splitSide.slot;
	assert.notEqual( '', slot, 'the record calibrates splitSide at a part' );
	const caret = Object.keys( navbar.elements ).find( ( s ) => /__caret > svg$/.test( s ) );
	assert.ok( caret );
	const answer = ask( { block: 'sgs/nav-bar-menu', cal: navbar, attr: 'splitSide', readSlot: caret, value: 'flex' } );
	assert.ok( null === answer || ! /paints the root of/.test( answer ), String( answer ) );
} );

// Indus's "How should we reply" pills: the record's first row for `layout` is the full-height switch on the root, while the look's
// render of its values changed `display` on the box that holds the tiles.
const TILES = '.sgs-form-field__group > .sgs-container';
const tiles = ( slots ) => ( { block: 'sgs/form-field-tiles', elements: { '': paint( 'block' ), [ TILES ]: paint( 'grid' ) }, settings: { layout: { slot: '', slots: [ '' ], property: 'min-height', state: null, forms: [], transform: null, reachedAt: THREE, effects: [] } }, discovered: { layout: { display: { slots, values: {} } } } } );
const askTiles = ( slots, readSlot ) => ask( { block: 'sgs/form-field-tiles', cal: tiles( slots ), attr: 'layout', readSlot } );

test( 'a layout setting whose values were measured changing the display of a part, and not of the root, is written from that part', () => {
	assert.equal( askTiles( [ TILES ], TILES ), null );
} );

test( 'a part whose display changed with the root, or with a box around it, is not the setting\'s part', () => {
	assert.match( String( askTiles( [ '', TILES ], TILES ) ), /^unpaired-part/ );
	assert.match( String( askTiles( [ TILES, `${ TILES } > .sgs-form-tile` ], `${ TILES } > .sgs-form-tile` ) ), /^unpaired-part/ );
} );
