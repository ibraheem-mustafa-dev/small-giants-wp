// A WooCommerce host block (Spec 48 FR-48-119) goes by the short name `wc-<name>` in the setting record's files, as the site-look
// builder and the record's file name (plugins/sgs-blocks/scripts/setting-record/host_block.py::short_of) name it; an `sgs/*`
// block keeps its folder name.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { siteLookFile, recordFixtureFile } from '../lib/setting-record.mjs';

test( 'MUST FAIL: a host block\'s site look is read from wc-<name>.json, an sgs block\'s from <name>.json', () => {
	assert.equal( siteLookFile( 'c', 'woocommerce/cart', '/d' ), path.join( '/d', 'c', 'wc-cart.json' ) );
	assert.equal( siteLookFile( 'c', 'woocommerce/product-filter-chips', '/d' ), path.join( '/d', 'c', 'wc-product-filter-chips.json' ) );
	assert.equal( siteLookFile( 'c', 'sgs/button', '/d' ), path.join( '/d', 'c', 'button.json' ) );
} );

test( 'MUST FAIL: a host block\'s record fixture is named wc-<name>.record.json, so it never collides with the sgs block of the same last word', () => {
	assert.equal( path.basename( recordFixtureFile( '/d', 'woocommerce/cart' ) ), 'wc-cart.record.json' );
	assert.equal( path.basename( recordFixtureFile( '/d', 'sgs/cart' ) ), 'cart.record.json' );
} );
