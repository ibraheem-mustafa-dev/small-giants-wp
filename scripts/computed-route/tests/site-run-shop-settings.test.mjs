// A run sets the shop settings its drafts call for (lib/site-run-shop-settings.mjs): one step per surface the run builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShopSettings } from '../lib/site-run-shop-settings.mjs';

const step = ( stage, key, run ) => ( { stage, read: () => ( key ? { key } : null ), run } );
const args = { repo: 'r', client: 'c', runPhp: () => '' };

test( 'MUST FAIL: a run that builds the checkout writes the checkout options, and records what it wrote', () => {
	const asked = [];
	const steps = [ step( 'shop-options', 'shop', () => 0 ), step( 'checkout-options', 'template-checkout', ( o ) => {
		asked.push( o.apply );
		o.log( 'checkout options: option phone: "optional" -> hidden (the draft draws none)' );
		o.log( '  3 decided' );
		return 0;
	} ) ];
	assert.deepEqual( applyShopSettings( { ...args, keys: [ 'home', 'template-checkout' ], steps } ), [
		{ stage: 'checkout-options', ok: true, detail: 'checkout options: option phone: "optional" -> hidden (the draft draws none)' },
	] );
	assert.deepEqual( asked, [ true ], 'written, not a dry run' );
} );

test( 'a step that fails is a failed stage carrying its message', () => {
	const steps = [ step( 'shop-options', 'shop', ( o ) => {
		o.error( 'FAILED: not set after the write' );
		return 1;
	} ) ];
	assert.deepEqual( applyShopSettings( { ...args, keys: [ 'shop' ], steps } ), [ { stage: 'shop-options', ok: false, detail: 'FAILED: not set after the write' } ] );
} );

test( 'negative control: a run without the surface, or a client with no shop, writes nothing', () => {
	const never = () => assert.fail( 'not run' );
	assert.deepEqual( applyShopSettings( { ...args, keys: [ 'home' ], steps: [ step( 'shop-options', 'shop', never ), step( 'checkout-options', null, never ) ] } ), [] );
} );
