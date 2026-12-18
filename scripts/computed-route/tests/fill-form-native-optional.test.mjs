// Fix cards R057 (the file field) and R126 (the Optional tag): a draft form control that shows the browser's own file control, or
// prints an "Optional" tag beside the label, gets the field block's matching setting (Indus Careers CV field IN-158, Apply Home postcode
// IN-184). lib/fill-read-collect.mjs reads `nativeFile` and `optionalMark` into the control's `snap.form`; lib/fill-form.mjs::formFieldWrites writes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { openDb } from '../lib/db.mjs';
import { formFieldWrites, schemaControl } from '../lib/fill-form.mjs';

const attr = ( block_slug, attr_name, attr_type, more = {} ) => ( { block_slug, attr_name, attr_type, ...more } );
const dbFor = ( block ) => openDb( fixtureDb( {
	blocks: [ { slug: block, title: block, category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ attr( block, 'zoneStyle', 'string', { default_value: JSON.stringify( 'dashed' ), enum_values: JSON.stringify( [ 'dashed', 'panel', 'native' ] ) } ), attr( block, 'optionalTag', 'boolean', { default_value: 'false' } ), attr( block, 'width', 'string', { default_value: JSON.stringify( 'full' ) } ), attr( block, 'allowedTypes', 'array' ) ],
} ) );
const writes = ( block, el, attributes = {}, extra = {} ) => Object.fromEntries( formFieldWrites( { db: dbFor( block ), block, attributes, el, ...extra } ).writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: a visible native file control writes the file field\'s zoneStyle native', () => {
	assert.equal( writes( 'sgs/form-field-file', { tag: 'input', type: 'file', nativeFile: true } ).zoneStyle, 'native' );
} );

test( 'negative control: a file input hidden behind a drop zone of the draft\'s own keeps the block\'s dashed zone', () => {
	assert.equal( writes( 'sgs/form-field-file', { tag: 'input', type: 'file', nativeFile: false } ).zoneStyle, undefined );
	assert.equal( writes( 'sgs/form-field-file', { tag: 'input', type: 'file' } ).zoneStyle, undefined );
} );

test( 'negative control: a native file control the node already holds as native writes nothing again', () => {
	assert.equal( writes( 'sgs/form-field-file', { tag: 'input', type: 'file', nativeFile: true }, { zoneStyle: 'native' } ).zoneStyle, undefined );
} );

test( 'negative control: a text input never gets a zone style', () => {
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', nativeFile: true } ).zoneStyle, undefined );
} );

test( 'MUST FAIL: an Optional tag the draft prints beside the label of a field that is not required writes optionalTag true', () => {
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', optionalMark: true, required: false } ).optionalTag, true );
} );

test( 'negative control: no Optional tag in the draft, or a required field, writes no optionalTag', () => {
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', optionalMark: false } ).optionalTag, undefined );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', optionalMark: true, required: true } ).optionalTag, undefined );
} );

test( 'MUST FAIL: a field taking half of a row it shares with another is written width half, a third of it width third (IN-165)', () => {
	const grid = { inFormGrid: true };
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.484, rowMates: 1 }, {}, grid ).width, 'half' );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.31, rowMates: 2 }, {}, grid ).width, 'third' );
} );

test( 'negative control: a field alone on its row, a full row, a field the form grid does not place, or one already half writes no width', () => {
	const grid = { inFormGrid: true };
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.484, rowMates: 0 }, {}, grid ).width, undefined, 'no other field on the row' );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 1, rowMates: 1 }, {}, grid ).width, undefined, 'a full row' );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.484, rowMates: 1 } ).width, undefined, 'a wrapper of its own places the field' );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.484, rowMates: 1 }, { width: 'half' }, grid ).width, undefined, 'already half' );
	assert.equal( writes( 'sgs/form-field-text', { tag: 'input', type: 'text', rowShare: 0.7, rowMates: 1 }, {}, grid ).width, undefined, 'an uneven split is no half' );
} );

test( 'MUST FAIL: a field the draft\'s schema marks optional at rest, in a step the page never rendered, is written optionalTag true', () => {
	const db = dbFor( 'sgs/form-field-text' );
	const written = ( f ) => Object.fromEntries( formFieldWrites( { db, block: 'sgs/form-field-text', attributes: {}, el: schemaControl( db, 'sgs/form-field-text', f ) } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( written( { name: 'ownerPostcode', opt: true } ).optionalTag, true );
	assert.equal( written( { name: 'ownerPostcode', opt: false } ).optionalTag, undefined, 'a flag that is off at rest' );
	assert.equal( written( { name: 'ownerPostcode' } ).optionalTag, undefined, 'no flag' );
} );
