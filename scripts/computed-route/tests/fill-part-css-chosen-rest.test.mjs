// A rest rule written as Custom CSS stands above the block's own chosen look, so it leaves out the chosen item of a set where a saved
// setting paints that property on it.
// Run: node tools/run-tests.mjs tests/fill-part-css-chosen-rest.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { outsideChosen } from '../lib/fill-part-css.mjs';

const dbOf = ( rows ) => ( { prepare: () => ( { all: ( block, cls ) => rows.filter( ( r ) => r.part === cls ) } ) } );
const row = ( part, selector, state = 'checked', props = [ 'box-shadow' ], setting = 'tileSelectedShadow' ) => ( { part, selector, state, props: JSON.stringify( props ), setting } );
const ask = ( rows, attributes, property = 'box-shadow' ) => outsideChosen( { db: dbOf( rows ), block: 'sgs/x', cls: 'x__tile', sel: '.x__tile', property, attributes } );
const MODIFIER = row( 'x__tile', '.sgs-x.sgs-x .x__tile.x__tile--selected' );

test( 'MUST FAIL: the rest rule leaves out the chosen tile where a saved setting paints it', () => {
	assert.equal( ask( [ MODIFIER ], { tileSelectedShadow: '4px 4px 0 0' } ), '.x__tile:not(.x__tile--selected)' );
} );
test( 'a pressed item is marked by its attribute, a checked input by the input before it', () => {
	assert.equal( ask( [ row( 'x__tile', '.sgs-x .x__tile[aria-pressed="true"]', '[aria-pressed="true"]' ) ], { tileSelectedShadow: 'a' } ), '.x__tile:not([aria-pressed="true"])' );
	assert.equal( ask( [ row( 'x__tile', '.sgs-x input[type="radio"]:checked ~ .x__tile' ) ], { tileSelectedShadow: 'a' } ), '.x__tile:not(input[type="radio"]:checked ~ *)' );
} );
test( 'negative control: with no chosen setting saved, or another property, the rule covers every item', () => {
	assert.equal( ask( [ MODIFIER ], {} ), '.x__tile' );
	assert.equal( ask( [ MODIFIER ], { tileSelectedShadow: 'a' }, 'min-height' ), '.x__tile' );
	assert.equal( ask( [ row( 'x__tile', '.sgs-x .x__tile:hover', 'hover' ) ], { tileSelectedShadow: 'a' } ), '.x__tile' );
} );
test( 'a modifier class recorded alone marks the chosen item too', () => {
	assert.equal( ask( [ row( 'x__tile', '.sgs-x .x__tile--selected' ) ], { tileSelectedShadow: 'a' } ), '.x__tile:not(.x__tile--selected)' );
} );
