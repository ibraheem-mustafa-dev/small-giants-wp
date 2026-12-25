// A shape setting that names its corners (buybox pickerDotShape: round or square) is written from the draft's radius: a
// radius at least half the dot is round, none is square, and one in between names nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSetting } from '../lib/fill-part-look.mjs';

const row = { attr_name: 'pickerDotShape', attr_type: 'string', css_property: 'border-radius', enum_values: '["", "round", "square"]' };
const radius = ( px, layout ) => toSetting( row, { topLeft: px, topRight: px, bottomRight: px, bottomLeft: px }, { names: new Set(), layout } );
const dot = { width: '20px', height: '20px' };

test( 'MUST FAIL: a 99px radius on a 20px dot is round, and none is square', () => {
	assert.deepEqual( radius( 99, dot ), { value: 'round' } );
	assert.deepEqual( radius( 10, dot ), { value: 'round' } );
	assert.deepEqual( radius( 0, dot ), { value: 'square' } );
} );

test( 'a rounded corner short of a circle names nothing, and with no size only a pill radius is round', () => {
	assert.match( radius( 4, dot ).why, /takes named values/ );
	assert.match( radius( 12, undefined ).why, /takes named values/ );
	assert.deepEqual( radius( 999, undefined ), { value: 'round' } );
} );
