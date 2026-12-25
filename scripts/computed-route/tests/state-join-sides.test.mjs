import test from 'node:test';
import assert from 'node:assert/strict';
import { joinSides } from '../lib/fill-state.mjs';

test( 'sides read one property at a time are one box', () => {
	assert.deepEqual( joinSides( { desktop: { top: 'gold' } }, { desktop: { bottom: 'gold' } } ), { desktop: { top: 'gold', bottom: 'gold' } } );
	assert.deepEqual( joinSides( { top: 'gold' }, { left: 'navy' } ), { top: 'gold', left: 'navy' } );
} );

test( 'one side set two ways is a conflict', () => {
	assert.equal( joinSides( { desktop: { top: 'gold' } }, { desktop: { top: 'navy' } } ), null );
	assert.equal( joinSides( 'gold', 'navy' ), null );
} );

test( 'two devices from two writes are not sides', () => {
	assert.equal( joinSides( { desktop: 'gold' }, { mobile: 'navy' } ), null );
} );
