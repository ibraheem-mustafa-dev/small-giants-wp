// A child block's own fill is written only where it differs from the one its host already writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { hostFillWrites } from '../lib/fill-ancestor.mjs';

const db = openDb();

// The skeleton node holds no setting a writer makes: what is written sits on the tree node, `st.flat`.
const skeleton = ( name, parent, index ) => ( { index, name, parent, node: { attributes: {} } } );

// A form holding `form` as its field fill, with one text field holding `field`.
function run( form, field, extra = {} ) {
	const nodes = [ skeleton( 'sgs/form', null, 0 ), skeleton( 'sgs/form-field-text', 0, 1 ) ];
	const flat = [ { attributes: { fieldBackground: form } }, { attributes: { ...field, ...extra } } ];
	const writes = [ { index: 0, block: 'sgs/form', attr: 'fieldBackground', after: form }, ...Object.entries( field ).map( ( [ attr, after ] ) => ( { index: 1, block: 'sgs/form-field-text', attr, after } ) ) ];
	const st = { db, nodes, flat, out: { writes } };
	const taken = hostFillWrites( st );
	return { taken, field: flat[ 1 ].attributes, writes: writes.map( ( w ) => `${ w.index }:${ w.attr }` ) };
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

test( 'a field drawn in its own fill keeps a hover hold of the form\'s value', () => {
	const r = run( 'surface-white', { fieldBackground: 'surface-cool', fieldBackgroundHover: 'surface-white' } );
	assert.equal( r.taken, 0 );
} );

test( 'a hover hold written after the resting fill was taken back goes too', () => {
	const r = run( 'surface-white', { fieldBackgroundHover: 'surface-white' } );
	assert.equal( r.taken, 1 );
	assert.deepEqual( r.field, {} );
} );

test( 'a field with no form above keeps its fill', () => {
	const nodes = [ skeleton( 'sgs/form-field-text', null, 0 ) ];
	const st = { db, nodes, flat: [ { attributes: { fieldBackground: 'white' } } ], out: { writes: [ { index: 0, block: 'sgs/form-field-text', attr: 'fieldBackground', after: 'white' } ] } };
	assert.equal( hostFillWrites( st ), 0 );
} );
