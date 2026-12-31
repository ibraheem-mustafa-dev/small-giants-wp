// The form block draws its own Submit button, so an effect the draft gives that button (its shine, pull and ripple) goes on the
// form's submit-button target (lib/motion-effects.mjs::placeEffect, the shipped offer data).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEffectOffers, placeEffect } from '../lib/motion-effects.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const given = { schema: loadMotionSchema(), offers: loadEffectOffers() };

test( 'MUST FAIL: the form\'s own Submit button takes the shine, pull and ripple a button block takes', () => {
	for ( const effect of [ 'sheen', 'magnet', 'ripple' ] ) {
		assert.deepEqual( placeEffect( { block: 'sgs/form', target: 'submit-button', effect }, given ), { target: 'submit-button' } );
	}
} );

test( 'negative control: an effect of written words is still refused on that button', () => {
	assert.ok( placeEffect( { block: 'sgs/form', target: 'submit-button', effect: 'scramble' }, given ).refused );
} );
