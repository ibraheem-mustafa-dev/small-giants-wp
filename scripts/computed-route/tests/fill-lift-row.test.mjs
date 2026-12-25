// A lift setting on a part no built-in button declares (a commerce button) is read hovered and written from the draft.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBuiltinButtons } from '../lib/fill-builtin-button.mjs';
import { hoverPartsOf } from '../lib/part-look-hover.mjs';

const rows = [ { attr_name: 'shopHoverLiftDistance', attr_type: 'string', css_property: 'transform', css_element: 'pay', css_state: 'hover' } ];
const run = ( hovered ) => {
	const build = { writes: [], settings: {} };
	const instance = { styles: { transform: 'none' }, ...( hovered ? { hover: { transform: hovered } } : {} ) };
	applyBuiltinButtons( { block: 'any/block', build, rows, names: new Set(), db: null, reads: { pay: { 1440: [ instance ] } }, presets: null, snapshot: null, buttons: [] } );
	return build.writes.map( ( w ) => [ w.attr, w.value ] );
};

test( 'the part is read hovered', () => assert.deepEqual( hoverPartsOf( rows ), [ 'pay' ] ) );
test( 'a button that stays still writes 0px', () => assert.deepEqual( run( 'none' ), [ [ 'shopHoverLiftDistance', '0px' ] ] ) );
test( 'a button that lifts writes its distance', () => assert.deepEqual( run( 'matrix(1, 0, 0, 1, 0, -2)' ), [ [ 'shopHoverLiftDistance', '2px' ] ] ) );
test( 'a scaling hover and an unread one write nothing', () => {
	assert.deepEqual( run( 'matrix(1.05, 0, 0, 1.05, 0, 0)' ), [] );
	assert.deepEqual( run( null ), [] );
} );
