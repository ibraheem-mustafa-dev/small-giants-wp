// wp-build-page.js refuses a {desktop:...} value on a setting the framework database marks not per-device. A built-in button's
// padding and corner rounding are boxes the database labels flat (box_only, is_responsive 0) but the button kit stores per device
// (registry value_shape device_sides / device_corners), so the refusal must not reach them: scripts/lib/kit-device-attrs.js names them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire( import.meta.url );
const { kitDeviceAttrs, kitDeviceAttrsOf, flatSettingsOf } = require( '../../lib/kit-device-attrs.js' );

const REGISTRY = { groups: { box: [
	{ base: 'BorderWidth', type: 'object', tier_shape: 'box_only', value_shape: 'sides' },
	{ base: 'BorderRadius', type: 'object', tier_shape: 'box_only', value_shape: 'device_corners' },
	{ base: 'Padding', type: 'object', tier_shape: 'box_only', value_shape: 'device_sides' },
	{ base: 'MinHeight', type: 'object', tier_shape: 'tier_object' },
] } };

test( 'a declared button\'s per-device boxes are named, on every prefix the block declares', () => {
	const json = { name: 'sgs/x', supports: { sgs: { builtinButtons: [ { prefix: 'go' }, { prefix: 'back' } ] } }, attributes: { goPadding: {}, goBorderRadius: {}, backPadding: {}, goBorderWidth: {}, goMinHeight: {} } };
	assert.deepEqual( [ ...kitDeviceAttrsOf( [ json ], REGISTRY ) ].sort(), [ 'sgs/x|backPadding', 'sgs/x|goBorderRadius', 'sgs/x|goPadding' ] );
} );

test( 'MUST FAIL: a flat box (sides), a tier object, an undeclared attribute and a block with no button are not named', () => {
	const json = { name: 'sgs/x', supports: { sgs: { builtinButtons: { prefix: 'go' } } }, attributes: { goBorderWidth: {}, goMinHeight: {} } };
	const plain = { name: 'sgs/y', attributes: { goPadding: {}, padding: {} } };
	assert.deepEqual( [ ...kitDeviceAttrsOf( [ json, plain ], REGISTRY ) ], [] );
} );

test( 'the real blocks: the account sign-in and buy box add-to-basket buttons take per-device padding and corners, not width', () => {
	const got = kitDeviceAttrs();
	for ( const k of [ 'sgs/account|loginButtonPadding', 'sgs/account|loginButtonBorderRadius', 'sgs/buybox|addToCartPadding', 'sgs/buybox|addToCartBorderRadius' ] ) {
		assert.ok( got.has( k ), k );
	}
	assert.ok( ! got.has( 'sgs/account|loginButtonBorderWidth' ) );
	assert.ok( ! got.has( 'sgs/account|loginButtonMinHeight' ) );
} );

test( 'a button declared as one object (not a list) is read too', () => {
	const json = { name: 'sgs/x', supports: { sgs: { builtinButtons: { prefix: 'go' } } }, attributes: { goPadding: {} } };
	assert.deepEqual( [ ...kitDeviceAttrsOf( [ json ], REGISTRY ) ], [ 'sgs/x|goPadding' ] );
} );

test( 'MUST FAIL: the page builder\'s refusal list keeps every flat setting and drops only the per-device button boxes', () => {
	const got = flatSettingsOf( [ 'sgs/account|loginButtonPadding', 'sgs/account|loginButtonBorderWidth', 'sgs/container|borderWidth' ] );
	assert.deepEqual( got, { 'sgs/account|loginButtonBorderWidth': true, 'sgs/container|borderWidth': true } );
} );
