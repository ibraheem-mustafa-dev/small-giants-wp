// R215 (EC-241 follow-up), on R212's locator pass: the commerce-look table row `coupon_apply` (the coupon and gift card Apply buttons'
// fill, text colour, border, corners, padding and text) is a part of the part-look pass under the name the table gives it,
// `coupon-apply` (part-look.mjs: a row id with its underscores as hyphens), and the wc locator of that name finds the draft's coupon
// Apply button beside its field in the order summary (tests/part-look-coupon-open.test.mjs reads it on a planted summary). The gift
// card panel's Apply button is the same row's second selector, so the one draft button feeds both. Clone side (the Apply buttons
// painting the read look) unverified.
// Run: node tools/run-tests.mjs tests/part-locators-coupon-apply.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { tableSelector } from '../lib/fill-part-look.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const TABLE = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks', 'includes', 'woocommerce', 'commerce-look', 'selectors.json' ), 'utf8' ) );

test( 'the table row for the coupon and gift card Apply buttons is the part the wc locators name, with both buttons\' selectors on cart and checkout', () => {
	const part = 'coupon_apply'.replace( /_/g, '-' );
	assert.ok( G.parts[ part ], 'the wc group has a locator for the part the table names' );
	for ( const block of [ 'cart', 'checkout' ] ) {
		assert.match( tableSelector( TABLE, part, block ), /coupon__button/, `${ block }: the coupon Apply button` );
		assert.match( TABLE.rows.coupon_apply.also[ block ], /sgs-gift-card-panel__apply/, `${ block }: the gift card Apply button is the same row` );
	}
	assert.ok( ( TABLE.rows.coupon_apply.columns || [] ).length, 'the row paints a look, so it is a part with settings' );
} );
