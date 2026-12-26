import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromeWrites } from '../lib/fill-form-buttons.mjs';

const DEFAULTS = { stretchButtonsNarrow: true, nextButtonFill: {}, submitLabel: 'Submit' };
const def = ( attr ) => ( attr in DEFAULTS ? { default: DEFAULTS[ attr ] } : null );
const made = ( chrome ) => Object.fromEntries( chromeWrites( { chrome, total: 0, def } ).writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'a button that keeps its own width on a phone turns the full-width stacking off', () => {
	assert.deepEqual( made( { submitNarrow: 'left' } ), { stretchButtonsNarrow: false } );
	assert.deepEqual( made( { nextNarrow: 'right', submitNarrow: 'right' } ), { stretchButtonsNarrow: false } );
} );

test( 'a button that fills its parent on a phone, or was not read, keeps the stacking', () => {
	assert.deepEqual( made( { submitNarrow: 'full' } ), {} );
	assert.deepEqual( made( {} ), {} );
} );

test( 'Back and Next sharing a row on a phone turn the stacking off, and a growing Next fills the row', () => {
	assert.deepEqual( made( { nextNarrow: 'full', navRow: { sideBySide: true, nextFills: true } } ), { stretchButtonsNarrow: false, nextButtonFill: { mobile: true } } );
	assert.deepEqual( made( { nextNarrow: 'full', navRow: { sideBySide: true, nextFills: false } } ), { stretchButtonsNarrow: false } );
} );

test( 'Back stacked above or below Next keeps the stacking', () => {
	assert.deepEqual( made( { nextNarrow: 'full', navRow: { sideBySide: false, nextFills: true } } ), {} );
} );
