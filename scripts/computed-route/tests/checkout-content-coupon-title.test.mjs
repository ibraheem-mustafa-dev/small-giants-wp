// The checkout summary's discount box names its field ("Discount code"); those words are the coupon panel's title
// (`sgsCheckoutStrings.couponTitle`, MM-190), not WooCommerce's "Add coupons". A draft with no discount box writes none.
// Turns red under tests/checkout-content-coupon-title.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/checkout-content-coupon-title.mutations.json tests/checkout-content-coupon-title.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const draftOf = ( client ) => {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	return checkoutDraft( { inventory: a.inventory, source: a.source, link: () => null } );
};

test( 'MUST FAIL: Mama\'s discount box names the coupon panel "Discount code"; Eye Care\'s draft has none, so it writes no coupon title', () => {
	assert.equal( draftOf( 'mamas-munches-redesign' ).strings.couponTitle, 'Discount code' );
	assert.equal( 'couponTitle' in draftOf( 'eye-care-ward-end' ).strings, false );
} );
