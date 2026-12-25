// An offset setting pair (`…OffsetX` for translate, its partner translate-y) takes one axis each of how the draft moves an element
// at rest, whether it moves it by `translate` or by a transform that only moves it.
//
//   node --test scripts/computed-route/tests/part-look-offset.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { primitive, toSetting } from '../lib/fill-part-look.mjs';

const X = { css_property: 'translate', attr_name: 'sgsChipSelectedOffsetX', attr_type: 'string' };
const Y = { css_property: 'translate-y', attr_name: 'sgsChipSelectedOffsetY', attr_type: 'string' };
const read = ( row, styles ) => primitive( row.css_property, styles, row );

test( 'a moving transform is read as one offset per axis and written as a length', () => {
	const styles = { transform: 'matrix(1, 0, 0, 1, -2, -4)', translate: 'none' };
	assert.equal( read( X, styles ), '-2px' );
	assert.equal( read( Y, styles ), '-4px' );
	assert.deepEqual( toSetting( X, '-2px', { names: new Set(), log: [] } ), { value: '-2px' } );
} );

test( 'the translate property is split the same way', () => {
	assert.equal( read( X, { translate: '3px' } ), '3px' );
	assert.equal( read( Y, { translate: '3px' } ), null );
	assert.equal( read( Y, { translate: '0px 5px' } ), '5px' );
} );

test( 'an element that is not moved gives nothing to set, and one that is turned or resized is not read', () => {
	assert.equal( read( X, { transform: 'none', translate: 'none' } ), null );
	assert.equal( read( X, { transform: 'matrix(1.1, 0, 0, 1.1, 0, 0)' } ), undefined );
} );

test( 'the resting chip of the live block leaves out the chosen chip and the current "All" chip', () => {
	const live = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) );
	const chip = Object.values( live ).find( ( v ) => v?.[ 'woocommerce/product-filter-chips' ] )[ 'woocommerce/product-filter-chips' ].chip;
	assert.match( chip, /:not\(\[aria-checked="true"\]\)/ );
	assert.match( chip, /:not\(\[aria-current="true"\]\)/ );
} );
