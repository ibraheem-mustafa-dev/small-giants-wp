// Spec 48 FR-48-92: the catalogue step makes every brand the draft lists a `product_brand` term, with or without a product,
// records each one's link, and takes the retired calibration's records off the site (lib/site-build-catalogue-brands.mjs,
// lib/site-build-catalogue-leftovers.mjs). The step's own read and write PHP runs under php against the stand-in WooCommerce
// (tests/fixtures/catalogue/wc-stub.php), through lib/site-build-catalogue.mjs::runCatalogue. Needs `php` on PATH.
// Run: SGS_NO_SITE=1 node --test tests/site-build-catalogue-brands-php.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { run, seed, setup, shop, term } from './fixtures/catalogue/php-shop.mjs';

const BRANDS = [ { name: 'Tin & Oak', words: 'Turned and finished by hand.' }, { name: 'Quiet Co', words: 'Fired slowly.' }, { name: 'Northfold', logo: { asset: 'sites/demo/handoff/assets/box.svg' } } ];

// The jar's catalogue with the draft's brands listed; the site holds "QUIET CO" already, with words of its own.
function branded( { brands = BRANDS, edit = ( s ) => s } = {} ) {
	const { repo, catalogue } = setup();
	const file = path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' );
	fs.writeFileSync( file, JSON.stringify( { ...catalogue, ...( brands ? { brands } : {} ) } ) );
	const state = seed();
	state.brandTaxonomy = true;
	const [ id, row ] = term( 40, 'product_brand', 'QUIET CO', 'quiet-co' );
	state.terms[ id ] = { ...row, description: 'Our own words.' };
	return { repo, file, s: shop( edit( state ) ) };
}
const brandsIn = ( state ) => Object.values( state.terms ).filter( ( t ) => 'product_brand' === t.tax ).map( ( t ) => [ t.name, t.description || '' ] ).sort();

test( 'MUST FAIL: every listed brand with no product is made; one that exists keeps its name and words; a second run plans nothing', () => {
	const { repo, file, s } = branded();
	const dry = run( repo, s.runPhp, false );
	assert.deepEqual( dry.out.filter( ( l ) => /^ {2}(create|complete) brand/.test( l ) ), [ '  create brand Tin & Oak with its words', '  create brand Northfold with its logo' ] );
	assert.deepEqual( brandsIn( s.state() ), [ [ 'QUIET CO', 'Our own words.' ] ], 'a dry run writes nothing' );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.deepEqual( brandsIn( s.state() ), [ [ 'Northfold', '' ], [ 'QUIET CO', 'Our own words.' ], [ 'Tin & Oak', 'Turned and finished by hand.' ] ] );
	const north = Object.values( s.state().terms ).find( ( t ) => 'Northfold' === t.name );
	assert.equal( s.state().posts[ north.meta.thumbnail_id ]?.type, 'attachment', 'the draft\'s logo is the term\'s thumbnail' );
	const recorded = JSON.parse( fs.readFileSync( file, 'utf8' ) ).sites.local.brands;
	assert.deepEqual( recorded[ 'Tin & Oak' ].link, '/brand/tin-oak/' );
	assert.deepEqual( recorded[ 'Quiet Co' ], { id: 40, link: '/brand/quiet-co/' } );
	const again = run( repo, s.runPhp, true );
	assert.equal( again.code, 0, again.out.join( '\n' ) );
	assert.ok( ! again.out.some( ( l ) => /brand /.test( l ) ), again.out.join( '\n' ) );
	assert.equal( brandsIn( s.state() ).length, 3 );
} );

test( 'the opposite case: a catalogue with no brands makes none', () => {
	const { repo, s } = branded( { brands: null } );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.deepEqual( brandsIn( s.state() ), [ [ 'QUIET CO', 'Our own words.' ] ] );
} );

// The retired calibration's records beside a real product and another tool's fixture.
const leftovers = ( state ) => {
	const product = ( name, meta, extra = {} ) => ( { type: 'simple', parent: 0, status: 'publish', name, slug: name, sku: name, price: '1', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta, ...extra } );
	state.posts[ 39 ] = product( 'test-product', { _sgs_cr_fixture: '1' } );
	state.posts[ 82 ] = product( 'sgs-fixture-one', { _sgs_fixture: '1' } );
	Object.assign( state.terms, Object.fromEntries( [ term( 60, 'product_brand', 'Test brand', 'cr-calibration-brand' ), term( 61, 'product_brand', 'Test brand two', 'cr-calibration-brand-two' ), term( 62, 'pa_cr-colour', 'Red', 'red' ) ] ) );
	state.attrs[ 'pa_cr-colour' ] = { id: 9, name: 'CR colour' };
	state.objterms[ 39 ] = { product_brand: [ 60, 61 ], 'pa_cr-colour': [ 62 ] };
	// A real product carries the second brand, so it stays.
	state.objterms[ 50 ] = { ...state.objterms[ 50 ], product_brand: [ 61 ] };
	return state;
};

test( 'MUST FAIL: the retired calibration\'s product is binned and its unused brand and attribute deleted; what a product uses, and other fixtures, stay', () => {
	const { repo, s } = branded( { edit: leftovers } );
	const dry = run( repo, s.runPhp, false );
	assert.deepEqual( dry.out.filter( ( l ) => l.includes( 'retired calibration' ) ), [
		'  retired calibration: 1 test product(s) to the bin (39)', '  retired calibration: 1 test brand(s) deleted (60)', '  retired calibration: 1 test attribute(s) deleted (9)' ] );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	const st = s.state();
	assert.equal( st.posts[ 39 ].status, 'trash' );
	assert.equal( st.posts[ 82 ].status, 'publish' );
	assert.equal( st.terms[ 60 ], undefined );
	assert.ok( st.terms[ 61 ] );
	assert.equal( st.attrs[ 'pa_cr-colour' ], undefined );
	const again = run( repo, s.runPhp, false );
	assert.ok( ! again.out.some( ( l ) => l.includes( 'retired calibration' ) ), again.out.join( '\n' ) );
} );
