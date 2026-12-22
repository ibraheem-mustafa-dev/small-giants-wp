// R125 (EC-195): a field the draft sizes with `min-height:48px` alone (no height) sits at 48px; the height setting of a block that fixes its
// own height (WooCommerce draws its fields 50px tall) takes the draft's 48px (lib/fill-part-look.mjs::statedSize). Planted rows and
// readings: no site, no draft. Clone side (the field at 48px on the site) unverified.
// Run: node tools/run-tests.mjs tests/part-look-height-from-min-height.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const all = ( styles ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'k', tag: 'input', text: 'x', styles: { ...BASE, ...styles } } ] ] ) );
const row = ( attr, property, part ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null } );
const run = ( rows, reads ) => buildLook( { block: 'woocommerce/checkout', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: Object.fromEntries( rows.map( ( r ) => [ r.css_element, { from: 'page', match: {} } ] ) ) }, reads } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );
const HEIGHT = [ row( 'aFieldHeight', 'height', 'field' ) ];

test( 'a height setting takes the draft\'s min-height where the draft states no height and the box sits at that minimum', () => {
	const out = run( HEIGHT, { field: all( { height: '48px', 'min-height': '48px', 'decl:min-height': '48px' } ) } );
	assert.deepEqual( writeOf( out, 'aFieldHeight' )?.value, { desktop: '48px' }, JSON.stringify( out.settings.aFieldHeight ) );
} );

test( 'control: a field that grew past its minimum, a declared height, a minimum in another unit, a max-width setting and a field with neither are as before', () => {
	const grew = run( HEIGHT, { field: all( { height: '72px', 'min-height': '48px', 'decl:min-height': '48px' } ) } );
	assert.equal( writeOf( grew, 'aFieldHeight' ), undefined, 'a height beyond the minimum is a layout result' );
	const own = run( HEIGHT, { field: all( { height: '56px', 'decl:height': '56px', 'min-height': '48px', 'decl:min-height': '48px' } ) } );
	assert.deepEqual( writeOf( own, 'aFieldHeight' )?.value, { desktop: '56px' }, 'a declared height is read as before' );
	const em = run( HEIGHT, { field: all( { height: '48px', 'min-height': '48px', 'decl:min-height': '3em' } ) } );
	assert.equal( writeOf( em, 'aFieldHeight' ), undefined );
	const wide = run( [ row( 'aFieldMaxWidth', 'max-width', 'field' ) ], { field: all( { height: '48px', 'min-height': '48px', 'decl:min-height': '48px' } ) } );
	assert.equal( writeOf( wide, 'aFieldMaxWidth' ), undefined, 'a minimum height is no max-width' );
	const none = run( HEIGHT, { field: all( { height: '48px' } ) } );
	assert.equal( none.settings.aFieldHeight.code, 'undeclared' );
} );

test( 'control: a min-height setting still reads the draft\'s own min-height', () => {
	const out = run( [ row( 'aFieldMinHeight', 'min-height', 'field' ) ], { field: all( { height: '48px', 'min-height': '48px', 'decl:min-height': '48px' } ) } );
	assert.deepEqual( writeOf( out, 'aFieldMinHeight' )?.value, { desktop: '48px' } );
} );

test( 'MUST FAIL: a width setting takes the draft\'s min-width where the draft states no width and the box sits at it', () => {
	const WIDTH = [ row( 'aNumberWidth', 'width', 'number' ) ];
	const sits = run( WIDTH, { number: all( { width: '22px', 'min-width': '22px', 'decl:min-width': '22px' } ) } );
	assert.deepEqual( writeOf( sits, 'aNumberWidth' )?.value, { desktop: '22px' }, JSON.stringify( sits.settings.aNumberWidth ) );
	const grew = run( WIDTH, { number: all( { width: '40px', 'min-width': '22px', 'decl:min-width': '22px' } ) } );
	assert.equal( writeOf( grew, 'aNumberWidth' ), undefined, 'a width beyond the minimum is a layout result' );
	const reset = run( WIDTH, { number: all( { width: '0px', 'min-width': '0px', 'decl:min-width': '0px' } ) } );
	assert.equal( writeOf( reset, 'aNumberWidth' ), undefined, 'a flex reset is no size' );
} );
