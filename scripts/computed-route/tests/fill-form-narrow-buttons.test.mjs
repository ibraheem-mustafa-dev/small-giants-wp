import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromeWrites } from '../lib/fill-form-buttons.mjs';

const DEFAULTS = { stretchButtonsNarrow: true, nextButtonFill: {}, submitLabel: 'Submit', stepCompletedIcon: 'number', stepNumberCompletedBackground: '', stepNumberCompletedColour: '', stepLabelColourCompleted: '', stepLabelColourActive: '', stepCounterNameSuffix: '', stepCounterNameHidden: {} };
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

test( 'MUST FAIL: a ticked passed step and a phone counter naming its step are written', () => {
	const pills = { background: 'rgb(1, 2, 3)', colour: 'rgb(4, 5, 6)', completed: 'rgb(4, 5, 6)', active: 'rgb(4, 5, 6)' };
	const out = made( { pills, counter: { wide: 'Step 2 of 4', narrow: 'Step 2 of 4 · About you', name: 'About you' } } );
	assert.equal( out.stepCompletedIcon, 'tick' );
	assert.equal( out.stepNumberCompletedBackground, pills.background );
	assert.equal( out.stepCounterNameSuffix, ' · %3$s' );
	assert.deepEqual( out.stepCounterNameHidden, { desktop: true, mobile: false } );
} );

test( 'negative control: a counter that names no step writes no name, and one naming it at every width hides none', () => {
	assert.equal( made( { counter: { wide: 'Step 2 of 4', narrow: 'Step 2 of 4', name: 'About you' } } ).stepCounterNameSuffix, undefined );
	assert.equal( made( { counter: { wide: '2 of 4: About you', narrow: '2 of 4: About you', name: 'About you' } } ).stepCounterNameHidden, undefined );
} );
