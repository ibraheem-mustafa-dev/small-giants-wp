// A block that draws a button of its own is offered what a button block is offered, so the cloning tool can write it on
// that button's part (lib/motion-effects.mjs::placeEffect, the shipped offer data).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEffectOffers, placeEffect } from '../lib/motion-effects.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const given = { schema: loadMotionSchema(), offers: loadEffectOffers() };

// Each block whose only claim on these effects is its own button, with the part that button is.
const BUTTONS = [
	[ 'sgs/form', 'submit-button' ],
	[ 'sgs/cart', 'trigger' ],
	[ 'sgs/choice-flow', 'back' ],
	[ 'sgs/nav-bar-menu', 'burger' ],
	[ 'sgs/nav-drawer', 'close' ],
	[ 'sgs/notice-banner', 'arrows' ],
	[ 'sgs/store-selector', 'trigger' ],
	[ 'sgs/tabs', 'tab' ],
	[ 'sgs/testimonial-slider', 'arrow' ],
	[ 'sgs/theme-toggle', 'root' ],
];

test( 'MUST FAIL: each such button takes the shine, pull and ripple a button block takes', () => {
	for ( const [ block, target ] of BUTTONS ) {
		for ( const effect of [ 'sheen', 'magnet', 'ripple' ] ) {
			assert.deepEqual( placeEffect( { block, target, effect }, given ), { target }, `${ block } ${ target } ${ effect }` );
		}
	}
} );

test( 'negative control: an effect of written words is still refused on those buttons', () => {
	for ( const [ block, target ] of BUTTONS ) {
		assert.ok( placeEffect( { block, target, effect: 'scramble' }, given ).refused, block );
	}
} );

test( 'negative control: a button alone brings no background effect', () => {
	for ( const [ block ] of BUTTONS.filter( ( [ b ] ) => [ 'sgs/form', 'sgs/cart', 'sgs/nav-drawer' ].includes( b ) ) ) {
		assert.ok( placeEffect( { block, target: 'root', effect: 'grid-dots' }, given ).refused, block );
	}
} );
