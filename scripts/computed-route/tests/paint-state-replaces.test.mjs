// A paint state with `replaces: true` is a way of drawing whose parts are not the default's (a card grid's card style draws a body
// under each item where its default overlay style draws an image wrap with a caption). A node that matches it draws only the
// state's elements, and each setting's slots narrow to the paths that way draws (lib/paint-state.mjs::calibrationForNode).
// lib/setting-record.mjs::partPaths names a part at its paths in every way the block draws it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrationForNode } from '../lib/paint-state.mjs';
import { partPaths } from '../lib/setting-record.mjs';

const ITEM = '.sgs-card-grid__item:nth-of-type(1)';
const OVERLAY_TITLE = `${ ITEM } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__title`;
const BODY_TITLE = `${ ITEM } > .sgs-card-grid__body > .sgs-card-grid__title`;
const BODY = `${ ITEM } > .sgs-card-grid__body`;
const w = ( v ) => ( { 375: v, 768: v, 1440: v } );
const raw = ( replaces = true ) => ( {
	block: 'sgs/card-grid',
	elements: { '': w( { display: 'grid' } ), [ ITEM ]: w( { display: 'flex' } ), [ OVERLAY_TITLE ]: w( { 'font-size': '20px' } ) },
	settings: {
		titleColour: { slot: OVERLAY_TITLE, slots: [ OVERLAY_TITLE, BODY_TITLE ] },
		cardPadding: { slot: BODY, slots: [ BODY ] },
		noImageLabel: { slot: `${ ITEM } > .x`, slots: [ `${ ITEM } > .x` ] },
		both: { slot: ITEM, slots: [ ITEM, `${ ITEM } > .y` ] },
	},
	paintStates: { card: { when: { lacks: [ 'variant' ] }, ...( replaces ? { replaces: true } : {} ), elements: { '': w( { display: 'grid' } ), [ ITEM ]: w( { display: 'flex' } ), [ BODY ]: w( { padding: '8px' } ), [ BODY_TITLE ]: w( { 'font-size': '17px' } ) } } },
} );
const node = ( attributes = {} ) => ( { attributes, innerBlocks: [] } );

test( 'MUST FAIL: a node matching a replacing state draws only the state\'s elements and its settings keep the slots drawn there', () => {
	const v = calibrationForNode( raw(), node() );
	assert.equal( v.paintState, 'card' );
	assert.deepEqual( Object.keys( v.elements ).sort(), [ '', ITEM, BODY, BODY_TITLE ].sort() );
	assert.deepEqual( v.settings.titleColour.slots, [ BODY_TITLE ] );
	assert.equal( v.settings.titleColour.slot, BODY_TITLE );
} );

test( 'MUST FAIL: a node matching no state keeps the default elements and its settings narrow to the paths drawn there', () => {
	const v = calibrationForNode( raw(), node( { variant: 'overlay' } ) );
	assert.equal( v.paintState, undefined );
	assert.ok( OVERLAY_TITLE in v.elements && ! ( BODY_TITLE in v.elements ) );
	assert.deepEqual( v.settings.titleColour.slots, [ OVERLAY_TITLE ] );
} );

test( 'negative controls: a setting with no drawn slot keeps them all, a state that does not replace lays over the default, a block with no replacing state is untouched', () => {
	const v = calibrationForNode( raw(), node() );
	assert.deepEqual( v.settings.noImageLabel.slots, [ `${ ITEM } > .x` ], 'no slot drawn: all kept' );
	const laid = calibrationForNode( raw( false ), node() );
	assert.ok( OVERLAY_TITLE in laid.elements && BODY_TITLE in laid.elements, 'laid over the default' );
	assert.deepEqual( laid.settings.titleColour.slots, [ OVERLAY_TITLE, BODY_TITLE ], 'settings untouched' );
	assert.deepEqual( laid.settings.both.slots, [ ITEM, `${ ITEM } > .y` ], 'a block with no replacing state keeps an undrawn slot' );
} );

const look = ( replaces ) => ( {
	elements: { '': w( {} ), [ OVERLAY_TITLE ]: w( {} ) },
	pathClasses: { [ OVERLAY_TITLE ]: [ 'sgs-card-grid__title' ] },
	paintStates: { card: { ...( replaces ? { replaces: true } : {} ), elements: { [ BODY_TITLE ]: w( {} ) }, pathClasses: { [ BODY_TITLE ]: [ 'sgs-card-grid__title' ] } } },
} );

test( 'MUST FAIL: a part the default look draws is also named at the paths a replacing state draws it', () => {
	assert.deepEqual( partPaths( 'sgs-card-grid__title', look( true ) ).sort(), [ BODY_TITLE, OVERLAY_TITLE ].sort() );
	assert.deepEqual( partPaths( 'sgs-card-grid__title', look( false ) ), [ OVERLAY_TITLE ], 'a state that does not replace never names a part the default draws' );
} );
