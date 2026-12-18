import test from 'node:test';
import assert from 'node:assert/strict';
import { formTileLookWrites } from '../lib/fill-form-tile-look.mjs';

// A form with a step holding two tile fields (nodes 2, 3) and a text field (4); `attrs` gives each tile field's attributes.
const run = ( a, b, formAttrs = {}, has = () => true ) => {
	const flat = [ { name: 'sgs/form', attributes: { ...formAttrs } }, { name: 'sgs/form-step', attributes: {} }, { name: 'sgs/form-field-tiles', attributes: { ...a } }, { name: 'sgs/form-field-tiles', attributes: { ...b } }, { name: 'sgs/form-field-text', attributes: { tileLabelFontSize: { desktop: 9 } } } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: 0 === index ? null : 1 === index ? 0 : 1, targets: [] } ) );
	const out = formTileLookWrites( { nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, has } );
	return { out, flat };
};
const LOOK = { tileLabelFontSize: { desktop: 16 }, tileLabelFontWeight: '700' };

test( 'MUST FAIL: a look every tile field of the form shares is the form\'s setting and leaves the fields', () => {
	const pad = { tilePadding: { desktop: { top: '9px' } } };
	const { out, flat } = run( { ...LOOK, ...pad }, { ...LOOK, ...pad } );
	assert.deepEqual( flat[ 0 ].attributes, LOOK, 'only the label look moves: a tile\'s padding is the field\'s' );
	assert.deepEqual( flat[ 2 ].attributes, pad );
	assert.deepEqual( flat[ 3 ].attributes, pad );
	assert.equal( out.writes.filter( ( w ) => 'form-tile-look' === w.how && 0 === w.index ).length, 2 );
	assert.equal( flat[ 4 ].attributes.tileLabelFontSize.desktop, 9, 'a field that is not a tile field is left alone' );
} );

test( 'only the settings the fields hold equally move; the one they differ on stays per field', () => {
	const { flat } = run( LOOK, { ...LOOK, tileLabelFontSize: { desktop: 15 } } );
	assert.equal( flat[ 0 ].attributes.tileLabelFontWeight, '700' );
	assert.equal( flat[ 0 ].attributes.tileLabelFontSize, undefined );
	assert.deepEqual( flat[ 2 ].attributes, { tileLabelFontSize: { desktop: 16 } } );
	assert.deepEqual( flat[ 3 ].attributes, { tileLabelFontSize: { desktop: 15 } } );
} );

test( 'negative control: a setting one tile field lacks stays per field, as does one the form holds otherwise or the block does not offer', () => {
	const lacking = run( LOOK, { tileLabelFontWeight: '700' } );
	assert.equal( lacking.flat[ 0 ].attributes.tileLabelFontSize, undefined );
	assert.deepEqual( lacking.flat[ 2 ].attributes, { tileLabelFontSize: { desktop: 16 } } );
	const held = run( LOOK, LOOK, { tileLabelFontWeight: '400' } );
	assert.equal( held.flat[ 0 ].attributes.tileLabelFontWeight, '400' );
	assert.equal( held.flat[ 2 ].attributes.tileLabelFontWeight, '700' );
	const none = run( LOOK, LOOK, {}, () => false );
	assert.deepEqual( none.flat[ 0 ].attributes, {} );
	assert.deepEqual( none.flat[ 2 ].attributes, LOOK );
} );
