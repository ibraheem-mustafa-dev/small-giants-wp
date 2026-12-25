// A draft counter drawn inside its box gives the textarea field its counter place, size and colour (lib/fill-form.mjs::formFieldWrites).
import test from 'node:test';
import assert from 'node:assert/strict';
import { formFieldWrites } from '../lib/fill-form.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const writesFor = ( el ) => Object.fromEntries( formFieldWrites( { db, block: 'sgs/form-field-textarea', el } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
const el = { type: 'textarea', maxlength: null, counterMax: 800, counterLook: { size: 14, colour: 'rgb(135, 147, 160)', inside: true, overlaps: true } };

test( 'a counter lying over the box padding goes inside, with no room kept', () => {
	const got = writesFor( el );
	assert.equal( got.counterPlacement, 'inside' );
	assert.equal( got.counterReserve, false );
	assert.deepEqual( got.counterFontSize, { desktop: 14 } );
	assert.equal( got.counterColour, '#8793A0' );
} );

test( 'a counter drawn below the box keeps the default place', () => {
	const got = writesFor( { ...el, counterLook: { ...el.counterLook, inside: false, overlaps: false } } );
	assert.equal( got.counterPlacement, undefined );
	assert.equal( got.counterReserve, undefined );
} );
