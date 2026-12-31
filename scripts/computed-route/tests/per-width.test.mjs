// lib/per-width.mjs and the two writers that read where an element is shown.
import test from 'node:test';
import assert from 'node:assert';
import { shownWidth, widestRead } from '../lib/per-width.mjs';
import { copyTurns } from '../lib/fill-rest-rotate.mjs';

test( 'an element is read at the widest width it is shown at', () => {
	assert.strictEqual( shownWidth( { visible: { 1440: true, 768: true, 375: true } } ), 1440 );
	assert.strictEqual( shownWidth( { visible: { 1440: false, 768: false, 375: true } } ), 375 );
	assert.strictEqual( shownWidth( { visible: { 1440: false, 768: false, 375: false } } ), null );
	assert.strictEqual( widestRead( { 768: 'center', 375: 'normal' } ), 'center' );
	assert.strictEqual( widestRead( {} ), undefined );
} );

test( 'copy turns: a list never shown anywhere gives no turns', () => {
	assert.ok( copyTurns( { elements: [] }, 'x' ).why );
} );
