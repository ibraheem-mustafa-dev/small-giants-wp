// Spec 48 FR-48-92 (placeholder): a product carrying the photo-to-come image makes the catalogue step set WooCommerce's
// placeholder image option to that attachment, because the product card reads an image as no photo only when it is that option
// (includes/product-card-no-photo.php::sgs_product_card_has_real_image); without it the picture's baked-in words print where the
// draft prints live text (lib/site-build-catalogue-php.mjs::catalogueApplyPhp, lib/site-build-catalogue.mjs::runCatalogue).
// Tests marked MUST FAIL fail on the catalogue step before the option is set. Needs `php` on PATH.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { catalogueImages, PHOTO_TO_COME, readCatalogueState } from '../lib/site-build-catalogue.mjs';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';

const bareOf = ( catalogue ) => ( { ...catalogue, products: [ { ...catalogue.products[ 0 ], image: null, gallery: [] } ] } );
const writeCatalogue = ( repo, cat ) => fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( cat, null, 2 ) }\n` );
// A store whose product already carries the photo-to-come attachment (file present), the option unset.
const carrying = ( repo, cat ) => {
	const imgs = catalogueImages( repo, cat );
	const st = seed( { extra: { thumb: 70, gallery: [], meta: { _sgs_draft_product: 'jar', _sgs_rrp: '', _sgs_photo_to_come: '1' } } } );
	st.posts[ 70 ] = { type: 'attachment', parent: 0, status: 'inherit', name: 'att70', slug: 'att70', sku: '', price: '', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta: { _sgs_draft_asset: imgs[ PHOTO_TO_COME ].sha, _wp_attached_file: '2026/10/photo-to-come.png' } };
	return st;
};

test( 'MUST FAIL: a product made with the photo-to-come image sets the placeholder image option to that attachment, and a fresh read says the card shows no photo', () => {
	const { repo, catalogue } = setup();
	const bare = bareOf( catalogue );
	writeCatalogue( repo, bare );
	const s = shop( seed( { extra: { thumb: 0, gallery: [] } } ) );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	const after = s.state();
	const thumb = after.posts[ 50 ].thumb;
	assert.ok( thumb > 0 );
	assert.equal( after.options.woocommerce_placeholder_image, thumb, 'the option is the photo-to-come attachment' );
	assert.ok( done.out.some( ( l ) => /WooCommerce placeholder image set to the photo-to-come attachment/.test( l ) ), done.out.join( '\n' ) );
	assert.equal( readCatalogueState( s.runPhp, bare, catalogueImages( repo, bare ) ).photoToComeShows, false );
} );

test( 'MUST FAIL: a run over a product that already carries the photo-to-come image sets the option too, then writes nothing the next time', () => {
	const { repo, catalogue } = setup();
	const bare = bareOf( catalogue );
	writeCatalogue( repo, bare );
	const s = shop( carrying( repo, bare ) );
	assert.equal( readCatalogueState( s.runPhp, bare, catalogueImages( repo, bare ) ).photoToComeShows, true, 'before: the card would show the picture' );
	const first = run( repo, s.runPhp, true );
	assert.equal( first.code, 0, first.out.join( '\n' ) );
	assert.equal( s.state().options.woocommerce_placeholder_image, 70 );
	const second = run( repo, s.runPhp, true );
	assert.equal( second.code, 0, second.out.join( '\n' ) );
	assert.ok( ! second.out.some( ( l ) => /WooCommerce placeholder image set/.test( l ) ), 'already set: no second write' );
} );

test( 'MUST FAIL: a product that needs no step but carries the photo-to-come image on a site whose option was reset gets the option back', () => {
	const { repo, catalogue } = setup();
	const bare = bareOf( catalogue );
	writeCatalogue( repo, bare );
	const made = shop( seed( { extra: { thumb: 0, gallery: [] } } ) );
	assert.equal( run( repo, made.runPhp, true ).code, 0 );
	const st = made.state();
	delete st.options.woocommerce_placeholder_image;
	const s = shop( st );
	const again = run( repo, s.runPhp, true );
	assert.equal( again.code, 0, again.out.join( '\n' ) );
	assert.ok( ! again.out.some( ( l ) => /^ {2}(create|complete) / .test( l ) ), 'no product step ran' );
	assert.equal( s.state().options.woocommerce_placeholder_image, st.posts[ 50 ].thumb );
} );

test( 'negative control: a product with its own photo leaves the placeholder image option unset, though the site holds the photo-to-come attachment', () => {
	const { repo, catalogue } = setup();
	const st = seed();
	st.posts[ 71 ] = { type: 'attachment', parent: 0, status: 'inherit', name: 'att71', slug: 'att71', sku: '', price: '', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta: { _sgs_draft_asset: catalogueImages( repo, catalogue )[ PHOTO_TO_COME ].sha, _wp_attached_file: '2026/10/photo-to-come.png' } };
	const s = shop( st );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( ( s.state().options || {} ).woocommerce_placeholder_image, undefined );
	assert.ok( ! done.out.some( ( l ) => /WooCommerce placeholder image set/.test( l ) ) );
} );

test( 'a dry run (no apply) writes no option', () => {
	const { repo, catalogue } = setup();
	const bare = bareOf( catalogue );
	writeCatalogue( repo, bare );
	const s = shop( carrying( repo, bare ) );
	run( repo, s.runPhp, false );
	assert.equal( ( s.state().options || {} ).woocommerce_placeholder_image, undefined );
} );

test( 'MUST FAIL: when the option cannot be written the step fails, saying the card still shows the picture as a photo', () => {
	const { repo, catalogue } = setup();
	const bare = bareOf( catalogue );
	writeCatalogue( repo, bare );
	const st = carrying( repo, bare );
	st.lock_options = true;
	const s = shop( st );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 1, done.out.join( '\n' ) );
	assert.ok( done.out.some( ( l ) => /FAILED: the product card still shows the photo-to-come image as a photo/.test( l ) ), done.out.join( '\n' ) );
} );
