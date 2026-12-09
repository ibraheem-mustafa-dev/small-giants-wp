// A discovered setting's value answers a row only where the layout mode it switches on agrees with the draft
// (lib/resolve.mjs::resolveDiscovered). sgs/mega-panel's `style` was calibrated painting the content band's flex-wrap nowrap
// under both `cards` (which also makes the band a grid) and `minimal` (which also turns it into a column), so a draft panel
// whose band is a flex row that does not wrap was given `minimal`, and the links stacked over the aside (Indus About and
// Trade panels 919 and 815px tall against 528 and 446, 2026-12-09). A value whose recorded display, flex-direction or grid
// tracks differ from what the draft draws on an element it was read at (its own read, its unstated initial value, or another
// element of the node) is no answer; a mode another setting of the element paints at the draft's value is no contradiction;
// a value's other keyword effects (a wrap) stay evidence for the tie rules. The calibration has the shape of the Indus run's
// site look (scripts/computed-route/site-look/indus-foods/mega-panel.json, `discovered.style`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDiscovered } from '../lib/resolve.mjs';

const BAND = '.sgs-mega-panel__content';
const GROUP = '.sgs-mega-panel__content > .sgs-mega-group';
const at = ( v ) => ( { 1440: v } );
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const cal = ( settings = {} ) => ( {
	elements: { [ BAND ]: every( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap' } ), [ GROUP ]: every( { position: 'static' } ) },
	settings,
	discovered: { style: {
		display: { slots: [ BAND ], values: { cards: every( 'grid' ) } },
		'flex-wrap': { slots: [ BAND ], values: { cards: every( 'nowrap' ), minimal: every( 'nowrap' ) } },
		'flex-direction': { slots: [ BAND ], values: { minimal: at( 'column' ) } },
		position: { slots: [ GROUP ], values: { cards: every( 'relative' ) } },
	} },
} );
const pick = ( input, c = cal() ) => resolveDiscovered( { block: 'sgs/mega-panel', slot: BAND, prop: 'flex-wrap', perWidth: at( 'nowrap' ), ...input }, c );
const write = ( value ) => ( { writes: [ { attr: 'style', value, merge: 'replace' } ] } );

test( 'MUST FAIL: a flex row band that does not wrap takes no panel style that makes it a grid or a column', () => {
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } } ), null );
} );

test( 'MUST FAIL: the draft\'s unstated initial direction is what the band draws, so it contradicts a column', () => {
	// Only the initial row tells minimal apart: the band is drawn as flex, which cards' grid contradicts on its own.
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } } ), null );
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ) } } ), write( 'minimal' ), 'with no direction read, minimal contradicts nothing' );
} );

test( 'negative control: a column band takes minimal and a grid band takes cards', () => {
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ), 'flex-direction': at( 'column' ) } } ), write( 'minimal' ) );
	assert.deepEqual( pick( { siblings: { display: at( 'grid' ) }, initials: { 'flex-direction': at( 'row' ) } } ), write( 'cards' ) );
} );

test( 'MUST FAIL: a mode read on another element of the node contradicts a value that records it there', () => {
	const c = cal();
	c.discovered.style[ 'flex-direction' ] = { slots: [ GROUP ], values: { minimal: at( 'column' ) } };
	const drawnAt = ( s, p, w ) => ( s === GROUP && 'flex-direction' === p && 1440 === w ? 'row' : undefined );
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ) } }, c ), write( 'minimal' ), 'the other element unread: no contradiction' );
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, drawnAt }, c ), null );
	// A setting of the band that paints a row there holds the band's direction, not the group's.
	const direction = { slot: BAND, slots: [ BAND ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } };
	c.settings = { direction };
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, drawnAt }, c ), null );
} );

test( 'MUST FAIL: a mode another setting of the band paints at the draft\'s value is no contradiction', () => {
	const direction = { slot: BAND, slots: [ BAND ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } };
	assert.deepEqual( pick( { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } }, cal( { direction } ) ), write( 'minimal' ) );
	// A setting on another element, or measured at another value, holds nothing on the band.
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } }, cal( { direction: { ...direction, slot: GROUP, slots: [ GROUP ] } } ) ), null );
	assert.equal( pick( { siblings: { display: at( 'flex' ) }, initials: { 'flex-direction': at( 'row' ) } }, cal( { direction: { ...direction, enumReads: { column: { 'flex-direction': every( 'column' ) } } } } ) ), null );
} );

test( 'MUST FAIL: an effect that switches no mode stays evidence and never excludes a value', () => {
	// cards' group position differs from the draft's static group, but position is no layout mode: a grid band still takes cards.
	const drawnAt = ( s, p ) => ( s === GROUP && 'position' === p ? 'static' : undefined );
	assert.deepEqual( pick( { siblings: { display: at( 'grid' ) }, initials: { 'flex-direction': at( 'row' ) }, drawnAt } ), write( 'cards' ) );
} );

test( 'MUST FAIL: the row\'s own property on its own element is the row, never a contradiction', () => {
	// The row states the value being answered (a wrapper's display read as the flex box it lays out); the element's own read of
	// the same property never overrules it.
	const c = cal();
	c.discovered.style.display.values.minimal = every( 'flex' );
	assert.deepEqual( pick( { prop: 'display', perWidth: at( 'flex' ), siblings: { display: at( 'block' ), 'flex-direction': at( 'column' ) } }, c ), write( 'minimal' ) );
} );
