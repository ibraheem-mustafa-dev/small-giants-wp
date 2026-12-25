// The checkout summary's discount box names its field ("Discount code"); those words are the coupon panel's title
// (`sgsCheckoutStrings.couponTitle`, MM-190), not WooCommerce's "Add coupons". A draft with no discount box writes none.
// Turns red under tests/checkout-content-coupon-title.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/checkout-content-coupon-title.mutations.json tests/checkout-content-coupon-title.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutCouponTitle, checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { planCartContent } from '../lib/site-build-cart-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const draftOf = ( client ) => {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	return checkoutDraft( { inventory: a.inventory, source: a.source, link: () => null } );
};

test( 'MUST FAIL: Mama\'s discount box names the coupon panel "Discount code"; Eye Care\'s draft has none, so it writes no coupon title', () => {
	assert.equal( draftOf( 'mamas-munches-redesign' ).strings.couponTitle, 'Discount code' );
	assert.equal( 'couponTitle' in draftOf( 'eye-care-ward-end' ).strings, false );
} );

test( 'MUST FAIL: the basket\'s coupon panel takes the checkout draft\'s words where the basket draft names none, and keeps its own where it does', () => {
	const strings = ( draft, couponTitle ) => JSON.stringify( planCartContent( draft, { couponTitle } ) );
	const bare = { gifts: [], notes: [], gaps: [], placed: [], summary: { strings: { total: 'Total' } } };
	assert.equal( checkoutCouponTitle( { repo: REPO, client: 'mamas-munches-redesign' } ), 'Discount code' );
	assert.equal( checkoutCouponTitle( { repo: REPO, client: 'eye-care-ward-end' } ), null, 'a checkout with no discount box names nothing' );
	assert.equal( checkoutCouponTitle( { repo: REPO, client: 'indus-foods' } ), null, 'a client with no checkout draft names nothing' );
	assert.match( strings( bare, 'Discount code' ), /"couponTitle":"Discount code"/ );
	assert.doesNotMatch( strings( bare, null ), /couponTitle/ );
	const own = strings( { ...bare, summary: { strings: { couponTitle: 'Promo' } } }, 'Discount code' );
	assert.match( own, /"couponTitle":"Promo"/ );
	assert.doesNotMatch( own, /Discount code/ );
} );

test( 'MUST FAIL: a code box named by its placeholder alone takes those words inside the box; a checkout with no code box writes none', () => {
	assert.equal( draftOf( 'mamas-munches-redesign' ).strings.couponPlaceholder, 'Discount code' );
	assert.equal( 'couponPlaceholder' in draftOf( 'eye-care-ward-end' ).strings, false );
} );
