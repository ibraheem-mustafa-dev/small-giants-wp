import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { drawnOnStep, formFieldWrites } from '../lib/fill-form.mjs';

// A field the skeleton built from the schema is drawn only on a later step: its label place, placeholder and select options come
// from that drawn control.
test( 'MUST FAIL: a later step\'s control gives a built field its label place, placeholder and options', () => {
	assert.deepEqual( drawnOnStep( { tag: 'input', labelInside: false, placeholder: 'e.g. 8 digits', options: null } ), { labelInside: false, placeholder: 'e.g. 8 digits' } );
	const options = [ { value: 'a', label: 'A' } ];
	assert.deepEqual( drawnOnStep( { tag: 'select', labelInside: false, placeholder: 'Please select', options } ), { labelInside: false, placeholder: 'Please select', options } );
} );

test( 'negative control: nothing drawn, nothing taken', () => {
	assert.deepEqual( drawnOnStep( null ), {} );
	assert.deepEqual( drawnOnStep( { tag: 'input', labelInside: null, placeholder: null, options: [ { value: 'a', label: 'A' } ] } ), {} );
} );

test( 'MUST FAIL: a later step\'s drop area gives the file field its prompt, hint, row layout and icon', () => {
	const el = { upload: { lines: [ 'Choose a file or drag it here', 'PDF or JPG, up to 10MB' ], row: true, icon: true } };
	const got = Object.fromEntries( formFieldWrites( { db: openDb(), block: 'sgs/form-field-file', el } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( got.uploadText, 'Choose a file or drag it here' );
	assert.equal( got.hintText, 'PDF or JPG, up to 10MB' );
	assert.equal( got.zoneLayout, 'row' );
	assert.equal( got.zoneIcon, 'upload' );
} );
