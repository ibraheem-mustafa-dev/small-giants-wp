// A discovered setting's value answers a row only where the layout mode it switches on agrees with the draft
// (lib/resolve.mjs::resolveDiscovered, `reshapes`). sgs/mega-panel's `style` was calibrated painting the content band's
// flex-wrap nowrap under both `cards` (which makes the band a grid, where flex-wrap paints nothing) and `minimal` (which turns
// it into a column), so a draft panel whose band is a flex row that does not wrap was given `minimal` and the links stacked over
// the aside (Indus About and Trade panels 919 and 815px tall against 528 and 446, 2026-12-09), or `cards`. A value is no
// answer where it places an element's children on another axis than the draft (childAxis), or, on the row's own element, where
// its display is another kind than the draft's and the row's property paints nothing in it. A row on an axis property is judged
// by the axis alone: sgs/form-field-tiles' `inline-start` lays a tile out as an `auto 1fr` grid, which answers a tile the draft
// draws as a flex row (Indus's trade application form). The calibrations have the shape of the Indus run's site look
// (scripts/computed-route/site-look/indus-foods/mega-panel.json and form-field-tiles.json, `discovered`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDiscovered, childAxis, columnTracks } from '../lib/resolve.mjs';

const BAND = '.sgs-mega-panel__content';
const GROUP = '.sgs-mega-panel__content > .sgs-mega-group';
const at = ( v ) => ( { 1440: v } );
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const cal = ( settings = {} ) => ( {
	elements: {
		[ BAND ]: every( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'grid-template-columns': 'none' } ),
		[ GROUP ]: every( { display: 'block', 'flex-direction': 'row', position: 'static' } ),
	},
	settings,
	discovered: { style: {
		display: { slots: [ BAND ], values: { cards: every( 'grid' ) } },
		'grid-template-columns': { slots: [ BAND ], values: { cards: at( '1fr 1fr' ) } },
		'flex-wrap': { slots: [ BAND ], values: { cards: every( 'nowrap' ), minimal: every( 'nowrap' ) } },
		'flex-direction': { slots: [ BAND ], values: { minimal: at( 'column' ) } },
		position: { slots: [ GROUP ], values: { cards: every( 'relative' ) } },
	} },
} );
const pick = ( input, c = cal() ) => resolveDiscovered( { block: 'sgs/mega-panel', slot: BAND, prop: 'flex-wrap', perWidth: at( 'nowrap' ), ...input }, c );
const write = ( attr, value ) => ( { writes: [ { attr, value, merge: 'replace' } ] } );
const ROW = { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } };

test( 'MUST FAIL: a flex row band that does not wrap takes no panel style that makes it a column or a grid', () => {
	assert.equal( pick( ROW ), null );
} );

test( 'MUST FAIL: the draft\'s unstated initial direction is drawn, and an element whose direction is unread is not judged', () => {
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ) } } ), write( 'style', 'minimal' ), 'no direction read: minimal is not judged' );
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ), 'flex-direction': at( 'column' ) } } ), write( 'style', 'minimal' ), 'a column band takes minimal' );
} );

test( 'MUST FAIL: a value whose display makes the row\'s property paint nothing is no answer, on the row\'s own element only', () => {
	// Without minimal, cards alone fits flex-wrap nowrap: its grid lays the two children in a row as the draft does, but
	// flex-wrap applies to flex containers only.
	const c = cal();
	delete c.discovered.style[ 'flex-direction' ];
	c.discovered.style[ 'flex-wrap' ].values = { cards: every( 'nowrap' ) };
	assert.equal( pick( ROW, c ), null );
	// The same grid answers a display row: display applies to every box, and the grid's two columns are the draft grid's row.
	assert.deepEqual( pick( { prop: 'display', perWidth: at( 'grid' ), siblings: { 'grid-template-columns': at( '600px 300px' ) } }, c ), write( 'style', 'cards' ) );
	// A property that paints in a grid as in a flex box is answered by the grid that keeps the draft's row.
	c.discovered.style[ 'align-items' ] = { slots: [ BAND ], values: { cards: every( 'center' ) } };
	assert.deepEqual( pick( { ...ROW, prop: 'align-items', perWidth: at( 'center' ) }, c ), write( 'style', 'cards' ) );
} );

test( 'MUST FAIL: a mode another setting of the band paints at the draft\'s value is the draft\'s', () => {
	const direction = { slot: BAND, slots: [ BAND ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } };
	const onlyMinimal = ( settings ) => {
		const c = cal( settings );
		delete c.discovered.style.display;
		delete c.discovered.style[ 'grid-template-columns' ];
		c.discovered.style[ 'flex-wrap' ].values = { minimal: every( 'nowrap' ) };
		return c;
	};
	assert.deepEqual( pick( ROW, onlyMinimal( { direction } ) ), write( 'style', 'minimal' ) );
	// A setting on another element, or measured at another value, holds nothing on the band.
	assert.equal( pick( ROW, onlyMinimal( { direction: { ...direction, slot: GROUP, slots: [ GROUP ] } } ) ), null );
	assert.equal( pick( ROW, onlyMinimal( { direction: { ...direction, enumReads: { column: { 'flex-direction': every( 'column' ) } } } } ) ), null );
} );

test( 'MUST FAIL: a mode read on another element of the node is compared there', () => {
	const c = cal();
	c.discovered.style[ 'flex-direction' ] = { slots: [ GROUP ], values: { minimal: at( 'column' ) } };
	c.elements[ GROUP ] = every( { display: 'flex', 'flex-direction': 'row' } );
	delete c.discovered.style.display;
	delete c.discovered.style[ 'grid-template-columns' ];
	c.discovered.style[ 'flex-wrap' ].values = { minimal: every( 'nowrap' ) };
	const drawnAt = ( s, p, w ) => ( s === GROUP && 1440 === w ? { display: 'flex', 'flex-direction': 'row' }[ p ] : undefined );
	assert.equal( pick( { ...ROW, drawnAt }, c ), null );
	assert.deepEqual( pick( ROW, c ), write( 'style', 'minimal' ), 'the group unread: not judged' );
	// A setting of the band that paints a row direction holds the band's direction, not the group's.
	c.settings = { direction: { slot: BAND, slots: [ BAND ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } } };
	assert.equal( pick( { ...ROW, drawnAt }, c ), null );
	// Another element's display of another kind, on the draft's axis, is not judged by the row's property.
	const grid = cal();
	grid.discovered.style = {
		'flex-wrap': { slots: [ BAND ], values: { tiles: every( 'nowrap' ) } },
		display: { slots: [ GROUP ], values: { tiles: every( 'grid' ) } },
		'grid-template-columns': { slots: [ GROUP ], values: { tiles: every( '1fr 1fr' ) } },
	};
	assert.deepEqual( pick( { ...ROW, drawnAt }, grid ), write( 'style', 'tiles' ) );
} );

test( 'MUST FAIL: a tile drawn as a flex row takes the value that lays it out as a two-column grid', () => {
	const TILE = '.sgs-form-field__group > .sgs-container > .sgs-form-tile:nth-of-type(1)';
	const tiles = {
		elements: { [ TILE ]: every( { display: 'flex', 'flex-direction': 'column', 'grid-template-columns': 'none' } ) },
		settings: {},
		discovered: { selectedCheckPosition: {
			display: { slots: [ TILE ], values: { 'inline-start': every( 'grid' ) } },
			'grid-template-columns': { slots: [ TILE ], values: { 'inline-start': every( 'auto 1fr' ) } },
			'flex-direction': { slots: [ TILE ], values: { 'inline-start': every( 'row' ) } },
		} },
	};
	const row = resolveDiscovered( { block: 'sgs/form-field-tiles', slot: TILE, prop: 'flex-direction', perWidth: at( 'row' ), siblings: { display: at( 'inline-flex' ) } }, tiles );
	assert.deepEqual( row, write( 'selectedCheckPosition', 'inline-start' ) );
	// A one-column grid stacks the tile's children, which a flex row does not.
	tiles.discovered.selectedCheckPosition[ 'grid-template-columns' ].values[ 'inline-start' ] = every( '1fr' );
	assert.equal( resolveDiscovered( { block: 'sgs/form-field-tiles', slot: TILE, prop: 'flex-direction', perWidth: at( 'row' ), siblings: { display: at( 'inline-flex' ) } }, tiles ), null );
} );

test( 'MUST FAIL: a value whose recorded effects switch no mode is never judged here', () => {
	const c = cal();
	c.discovered.style = { 'flex-wrap': { slots: [ BAND ], values: { cards: every( 'nowrap' ) } }, position: { slots: [ GROUP ], values: { cards: every( 'relative' ) } } };
	// The group is drawn as a flex row where the block paints it as a block: the value does not change that, so it is not judged.
	const drawnAt = ( s, p ) => ( s === GROUP ? { display: 'flex', 'flex-direction': 'row', position: 'static' }[ p ] : undefined );
	assert.deepEqual( pick( { ...ROW, drawnAt }, c ), write( 'style', 'cards' ) );
} );

test( 'childAxis and columnTracks: where a box places its children', () => {
	assert.equal( childAxis( 'inline-flex', 'row' ), 'row' );
	assert.equal( childAxis( 'flex', 'column-reverse' ), 'column' );
	assert.equal( childAxis( 'grid', null, 'auto 1fr' ), 'row' );
	assert.equal( childAxis( 'grid', null, '1fr' ), 'column' );
	assert.equal( childAxis( 'grid', null, 'none' ), 'column' );
	assert.equal( childAxis( 'block' ), 'column' );
	assert.equal( childAxis( 'flex' ), null );
	assert.equal( childAxis( 'grid' ), null );
	assert.equal( childAxis( undefined, 'row' ), null );
	assert.equal( childAxis( 'none', 'row' ), null );
	assert.equal( childAxis( 'contents', 'row' ), null );
	assert.deepEqual( [ '1fr 1fr', '778px 300px', 'none', '', '1fr', 'repeat(3, 1fr)', 'repeat(auto-fill, minmax(200px, 1fr))', '[a] 1fr [b] 2fr', 'repeat(2, 1fr 2fr)', 'minmax(0, 1fr) 300px' ].map( columnTracks ), [ 2, 2, 0, 0, 1, 3, 2, 2, 4, 2 ] );
} );
