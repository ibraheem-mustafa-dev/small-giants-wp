// An inherited value that equals the draft on the element it is read on is asked of the next slot that differs (lib/fill-prop.mjs::resolveOne).
// That slot can belong to a setting of a part the draft element is no part of: a menu link's weight 400 against the default of the burger's
// label (a weight the burger setting paints), which the pairing rule refuses, so the link's own weight setting was never asked and the weight
// fell to a Custom CSS rule on the bar. lib/fill-part-pairing.mjs::slotsWithoutRefused leaves the refused parts out of the slots, so the read
// is asked again of the rest (Eye Care's header, 2026-12-20).
import test from 'node:test';
import assert from 'node:assert/strict';
import { slotsWithoutRefused } from '../lib/fill-part-pairing.mjs';

const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__link';
const LINK3 = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(3) > .sgs-nav-bar-menu__link';
const BURGER_TEXT = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-text';
const cal = { settings: { burgerFontWeight: { slot: BURGER_TEXT, slots: [ BURGER_TEXT ] }, itemFontWeight: { slot: LINK, slots: [ LINK, LINK3 ] } } };
const slots = [ LINK, BURGER_TEXT, LINK3 ];
const write = ( attr ) => ( { attr } );
const burgerRefused = ( w ) => 'burgerFontWeight' === w.attr;
const ask = ( extra = {} ) => slotsWithoutRefused( { slots, writes: [ write( 'burgerFontWeight' ) ], cal, refuses: burgerRefused, ...extra } );

test( 'MUST FAIL: the burger label\'s slot is left out when the only setting asked for is the burger\'s, and the read is asked again', () => {
	assert.deepEqual( ask(), [ LINK, LINK3 ] );
} );

test( 'negative controls: nothing refused, a write that is not wholly refused, or no slot left to ask changes nothing', () => {
	assert.equal( ask( { refuses: () => false } ), null, 'every write is paired' );
	assert.equal( ask( { writes: [ write( 'burgerFontWeight' ), write( 'itemFontWeight' ) ] } ), null, 'one of two writes is paired: the pairing rule handles the rest' );
	assert.equal( ask( { writes: [] } ), null, 'no write' );
	assert.equal( ask( { slots: [ LINK, BURGER_TEXT ] } ), null, 'no slot is left once the refused part is gone' );
	assert.equal( ask( { slots: [ BURGER_TEXT, LINK, LINK3 ] } ), null, 'the first slot is the element\'s own and is never left out' );
	assert.deepEqual( ask( { cal: { settings: { burgerFontWeight: { slot: BURGER_TEXT } } } } ), [ LINK, LINK3 ], 'a setting with one slot and no list' );
	assert.equal( ask( { cal: { settings: {} } } ), null, 'a setting calibration does not know names no part to leave out' );
} );
