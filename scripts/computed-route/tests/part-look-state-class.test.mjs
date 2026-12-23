// A setting the record places under a class is a resting setting where the block's default look carries that class on the
// painted element or on an element holding it (WooCommerce marks a wide basket's layout `.is-large`, not its side column);
// a class only inside the element, or one the look does not carry, stays a state (lib/part-look-resolve.mjs::atRest).
import test from 'node:test';
import assert from 'node:assert/strict';
// The pairing loads first: the resolver and it import each other, and only this order initialises both.
import '../lib/fill-part-look.mjs';
import { resolveRow } from '../lib/part-look-resolve.mjs';

const SLOT = 'div > div:nth-of-type(2)';
const stateAsked = ( state, pathClasses ) => {
	let asked;
	const resolver = {
		cal: { pathClasses, settings: { aWidth: { slot: SLOT, slots: [ SLOT ], state, property: 'width' } } },
		snapshot: null,
		log: [],
		placement: () => ( { slots: [ SLOT ] } ),
		resolve: ( { calibration } ) => {
			asked = calibration.settings.aWidth.state;
			return { status: 'equal', writes: [] };
		},
	};
	const styles = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { width: '480px' } ] ) );
	resolveRow( { resolver, row: { attr_name: 'aWidth', css_property: 'width' }, family: 'length', plainAt: { 1440: 480, 768: null, 375: null }, stylesAt: styles } );
	return asked;
};

test( 'MUST FAIL: the class on the element holding the painted one makes the setting a resting one', () => {
	assert.equal( stateAsked( '.is-large', { div: [ 'layout', 'is-large' ], [ SLOT ]: [ 'side' ] } ), null );
} );

test( 'the class on the painted element itself makes the setting a resting one', () => {
	assert.equal( stateAsked( '.is-large', { div: [ 'layout' ], [ SLOT ]: [ 'side', 'is-large' ] } ), null );
} );

test( 'negative control: a class the default look carries nowhere on the way to the element stays a state', () => {
	assert.equal( stateAsked( '.is-active', { div: [ 'layout', 'is-large' ], [ SLOT ]: [ 'side' ] } ), '.is-active' );
} );

test( 'negative control: a class only on an element inside the painted one stays a state', () => {
	assert.equal( stateAsked( '.is-wide', { div: [ 'layout' ], [ SLOT ]: [ 'side' ], [ `${ SLOT } > p` ]: [ 'is-wide' ] } ), '.is-wide' );
} );

test( 'negative control: a state that is no single class is left as it is', () => {
	assert.equal( stateAsked( 'hover', { div: [ 'hover' ], [ SLOT ]: [] } ), 'hover' );
} );
