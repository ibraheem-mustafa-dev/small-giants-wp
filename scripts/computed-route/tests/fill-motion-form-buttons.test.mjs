// The form's three buttons are motion parts whose class is a modifier (`.sgs-form__button--submit`) and whose settings calibration
// keys by the part's target name, so their slot (`.sgs-form__button:nth-of-type(3)`) is homed by that name; and a button's straight-up
// hover move is written to the block's own lift setting, which prints it as the button's translate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { partForSlot } from '../lib/fill-motion.mjs';
import { hoverLiftMove } from '../lib/fill-hover-cover.mjs';
import { exactHome } from '../lib/fill-part-pairing.mjs';
import { motionDb } from '../lib/motion-db.mjs';

const db = openDb();
const targets = motionDb( db ).targetsOf( 'sgs/form' );
const button = ( n ) => `.sgs-form__inner > .sgs-form__actions > .sgs-form__button:nth-of-type(${ n })`;
const cal = { settings: { prevBorderRadius: { slot: button( 1 ) }, nextBorderRadius: { slot: button( 2 ) }, submitBorderRadius: { slot: button( 3 ) } } };
const home = ( element ) => exactHome( db, 'sgs/form', cal, element );

test( 'MUST FAIL: each form button slot is its own motion part', () => {
	assert.equal( partForSlot( 'sgs/form', button( 1 ), targets, home ), 'prev-button' );
	assert.equal( partForSlot( 'sgs/form', button( 2 ), targets, home ), 'next-button' );
	assert.equal( partForSlot( 'sgs/form', button( 3 ), targets, home ), 'submit-button' );
} );

test( 'negative control: a slot whose last compound lacks the part\'s class is no part by name, and an uncalibrated button is none', () => {
	const other = '.sgs-form__inner > .sgs-form__actions > .sgs-form__link:nth-of-type(3)';
	assert.equal( partForSlot( 'sgs/form', other, targets, ( el ) => ( 'submit-button' === el ? other : null ) ), null );
	assert.equal( partForSlot( 'sgs/form', button( 4 ), targets, home ), null );
} );

test( 'MUST FAIL: a straight-up hover move of a button is its lift setting', () => {
	assert.deepEqual( hoverLiftMove( db, 'sgs/form', 'submit-button', { values: { translateY: -2.08, scale: 1.04 } } ), { attr: 'submitLiftHover', px: 2 } );
	assert.deepEqual( hoverLiftMove( db, 'sgs/form', 'next-button', { values: { translateY: '-token:distance.sm' } }, { 'distance.sm': '3px' } ), { attr: 'nextLiftHover', px: 3 } );
} );

test( 'negative control: a sideways, downward or per-width move, and a part with no lift setting, stay on the motion layer', () => {
	assert.equal( hoverLiftMove( db, 'sgs/form', 'submit-button', { values: { translateY: -2, translateX: -2 } } ), null );
	assert.equal( hoverLiftMove( db, 'sgs/form', 'submit-button', { values: { translateY: 2 } } ), null );
	assert.equal( hoverLiftMove( db, 'sgs/form', 'submit-button', { values: { translateY: -2 }, devices: { mobile: { translateY: -1 } } } ), null );
	assert.equal( hoverLiftMove( db, 'sgs/form', 'submit-button', { values: { scale: 1.04 } } ), null );
	assert.equal( hoverLiftMove( db, 'sgs/trustpilot-reviews', 'button', { values: { translateY: -2 } } ), null );
} );
