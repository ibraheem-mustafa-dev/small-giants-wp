// A setting the seeder keys `input:<name>` (a mode or switch its block's element map names, with no CSS property of its own:
// sgs/product-card sourceMode, sgs/buybox buyboxLayout and stackBelow) paints nothing, so a skeleton carries it as an attribute and
// the skeleton lint accepts it (lib/db.mjs::paintsCss, NO_PAINT_SQL). Before R258 (81d4a1901) mapped these settings their
// css_property was empty; once mapped the skeleton treated each as a painted look, moved it to `decided` and the lint refused it.
// Tests marked MUST FAIL fail with the old test (`css_property` truthy).
// Mutation lists: tests/skeleton-input-key-settings.mutations.json (this file) and tests/skeleton-propose-input-keys.mutations.json (run against tests/skeleton-product-tile.test.mjs).
// Run: SGS_NO_SITE=1 node --test tests/skeleton-input-key-settings.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, attrRow, paintsCss, NO_PAINT_SQL } from '../lib/db.mjs';
import { lintSkeleton } from '../lint.mjs';

const db = openDb();

test( 'MUST FAIL: paintsCss is false for an input: key and an empty property, true for a CSS property', () => {
	assert.equal( paintsCss( { css_property: 'input:source-mode' } ), false );
	assert.equal( paintsCss( { css_property: null } ), false );
	assert.equal( paintsCss( null ), false );
	assert.equal( paintsCss( { css_property: 'border-radius' } ), true );
	assert.equal( paintsCss( { css_property: 'border-color-gradient' } ), true );
} );

test( 'MUST FAIL: the real rows of the three settings are input: keys and the lint accepts them in a skeleton', () => {
	assert.match( attrRow( db, 'sgs/product-card', 'sourceMode' ).css_property, /^input:/ );
	const tree = [ { name: 'sgs/product-card', attributes: { sourceMode: 'wc-product' }, innerBlocks: [] }, { name: 'sgs/buybox', attributes: { buyboxLayout: 'configurator', stackBelow: 'tablet' }, innerBlocks: [] } ];
	assert.deepEqual( lintSkeleton( tree, db ), [] );
} );

test( 'negative control: a setting that paints a CSS property is still refused in a skeleton', () => {
	const p = lintSkeleton( [ { name: 'sgs/product-card', attributes: { borderRadius: '8px' }, innerBlocks: [] } ], db );
	assert.equal( p.length, 1 );
	assert.match( p[ 0 ], /carries style value borderRadius/ );
} );

test( 'MUST FAIL: NO_PAINT_SQL selects an input: row and a row with no property, and not a painted one', () => {
	const names = ( slug ) => db.prepare( `SELECT attr_name FROM block_attributes WHERE block_slug = ? AND ${ NO_PAINT_SQL }` ).all( slug ).map( ( r ) => r.attr_name );
	assert.ok( names( 'sgs/product-card' ).includes( 'sourceMode' ) );
	assert.ok( ! names( 'sgs/product-card' ).includes( 'borderRadius' ) );
} );
