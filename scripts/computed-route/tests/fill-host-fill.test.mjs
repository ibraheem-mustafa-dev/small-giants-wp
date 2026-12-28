// A child block's own fill is written only where it differs from the one its host already writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { hostFillWrites } from '../lib/fill-ancestor.mjs';

const db = openDb();

// A form holding `form` as its field fill, with one text field holding `field`.
function run( form, field, extra = {} ) {
	const nodes = [
		{ index: 0, name: 'sgs/form', parent: null, node: { attributes: { fieldBackground: form } } },
		{ index: 1, name: 'sgs/form-field-text', parent: 0, node: { attributes: { ...field, ...extra } } },
	];
	const writes = [ { index: 0, block: 'sgs/form', attr: 'fieldBackground', after: form }, ...Object.entries( field ).map( ( [ attr, after ] ) => ( { index: 1, block: 'sgs/form-field-text', attr, after } ) ) ];
	const st = { db, nodes, out: { writes } };
	const taken = hostFillWrites( st );
	return { taken, field: nodes[ 1 ].node.attributes, writes: writes.map( ( w ) => `${ w.index }:${ w.attr }` ) };
}

test( 'a field fill that repeats the form fill is not written, nor its hold on hover', () => {
	const r = run( 'surface-white', { fieldBackground: 'surface-white', fieldBackgroundHover: 'surface-white' } );
	assert.equal( r.taken, 2 );
	assert.deepEqual( r.field, {} );
	assert.deepEqual( r.writes, [ '0:fieldBackground' ] );
} );

test( 'a field drawn in its own fill keeps it', () => {
	const r = run( 'surface-white', { fieldBackground: 'surface-cool' } );
	assert.equal( r.taken, 0 );
	assert.deepEqual( r.field, { fieldBackground: 'surface-cool' } );
} );

test( 'a hover fill the draft draws differently stays; another setting is untouched', () => {
	const r = run( 'surface-white', { fieldBackground: 'surface-white', fieldBackgroundHover: 'accent' }, { placeholder: 'surface-white' } );
	assert.deepEqual( r.field, { fieldBackgroundHover: 'accent', placeholder: 'surface-white' } );
} );

test( 'a field with no form above keeps its fill', () => {
	const nodes = [ { index: 0, name: 'sgs/form-field-text', parent: null, node: { attributes: { fieldBackground: 'white' } } } ];
	const st = { db, nodes, out: { writes: [ { index: 0, block: 'sgs/form-field-text', attr: 'fieldBackground', after: 'white' } ] } };
	assert.equal( hostFillWrites( st ), 0 );
} );
