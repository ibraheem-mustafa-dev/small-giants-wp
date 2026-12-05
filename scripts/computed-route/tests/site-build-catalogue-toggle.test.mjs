// Spec 48 FR-48-61: a true-or-false catalogue facet is the shop's on-off filter. The site build places it as an sgs/filter-switch block
// (tests/site-build-shop-blocks.test.mjs); the catalogue step (lib/site-build-catalogue-toggle.mjs) only reads the slug WooCommerce
// gave the facet's term and writes no theme mod. Against an in-memory site. The test marked MUST FAIL fails on the catalogue step
// before the toggle; tests/fixtures/catalogue/toggle-mutations.json breaks each mechanism.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { runCatalogue } from '../lib/site-build-catalogue.mjs';
import { repoWith } from './fixtures/catalogue/repo.mjs';
import { runToggle, toggleFacet, toggleStatePhp } from '../lib/site-build-catalogue-toggle.mjs';

const facet = ( slug, label, kind = 'value', extra = {} ) => ( { field: slug, key: slug, label, slug, kind, terms: [ { name: label, swatch: null } ], wildcard: null, toggleLabel: null, axis: false, files: [ 'Store.dc.html' ], ...extra } );
const CATALOGUE = ( ...extra ) => ( { facets: [ facet( 'kind', 'Kind' ), facet( 'polarised', 'Polarised', 'boolean' ), ...extra ] } );
const decode = ( php ) => JSON.parse( Buffer.from( /base64_decode\( '([^']+)' \)/.exec( php )[ 1 ], 'base64' ).toString() );

// An in-memory site: the term slug WooCommerce gave the facet's term (when the attribute exists). It refuses every write.
function siteWith( termSlug = 'polarised' ) {
	const reads = [];
	const runPhp = ( php ) => {
		assert.doesNotMatch( php, /set_theme_mod|update_option|wp_insert/, 'the on-off filter step writes nothing to the site' );
		reads.push( decode( php ) );
		return JSON.stringify( { termSlug } );
	};
	return { runPhp, reads };
}
const lines = () => {
	const out = [];
	return { out, log: ( l ) => out.push( l ), error: ( l ) => out.push( `E ${ l }` ) };
};

test( 'the boolean facet is read for its term and nothing is written: the switch is a block the site build places', () => {
	const s = siteWith();
	const l = lines();
	assert.equal( runToggle( { catalogue: CATALOGUE(), runPhp: s.runPhp, log: l.log } ), 0 );
	assert.deepEqual( s.reads, [ { tax: 'pa_polarised', term: 'Polarised' } ] );
	assert.ok( l.out.some( ( x ) => /on-off filter: pa_polarised term polarised becomes an sgs\/filter-switch block in the shop template/.test( x ) ) );
} );

test( 'a term not made yet is said so; the term slug is the one WooCommerce gave the term', () => {
	const l = lines();
	runToggle( { catalogue: CATALOGUE(), runPhp: siteWith( '' ).runPhp, log: l.log } );
	assert.ok( l.out.some( ( x ) => /term "Polarised" is not made yet.*once the term exists/.test( x ) ) );
	const catalogue = { facets: [ facet( 'polarised', 'Polarised', 'boolean', { toggleLabel: 'Polarised lenses only', terms: [ { name: 'Polarised lenses', swatch: null } ] } ) ] };
	assert.deepEqual( decode( toggleStatePhp( catalogue.facets[ 0 ] ) ), { tax: 'pa_polarised', term: 'Polarised lenses' } );
	const m = lines();
	runToggle( { catalogue, runPhp: siteWith( 'polarised-2' ).runPhp, log: m.log } );
	assert.ok( m.out.some( ( x ) => /term polarised-2/.test( x ) ) );
} );

test( 'no boolean facet, nothing to do; a second boolean facet is a note; an axis never counts', () => {
	assert.equal( toggleFacet( { facets: [ facet( 'kind', 'Kind' ), facet( 'lined', 'Lined', 'boolean', { axis: true } ) ] } ).facet, null );
	assert.equal( runToggle( { catalogue: { facets: [ facet( 'kind', 'Kind' ) ] }, runPhp: () => assert.fail( 'no read' ), log: () => {} } ), 0 );
	const two = toggleFacet( CATALOGUE( facet( 'lined', 'Lined', 'boolean' ) ) );
	assert.equal( two.facet.slug, 'polarised' );
	assert.deepEqual( two.notes, [ 'the boolean facet "Lined" has no switch: the shop template holds one on-off filter, given to "Polarised"' ] );
} );

test( 'MUST FAIL: the catalogue step plans the toggle in its dry run and sets it in its apply, after the products and facets', () => {
	const repo = repoWith( 'facets' );
	const { catalogue } = readCatalogue( { repo, client: 'demo', rows: [ { route: 'shop', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'product', slug: 'product', postType: 'product', collection: 'live' } ] } );
	fs.mkdirSync( path.join( repo, 'sites', 'demo', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( catalogue, null, 2 ) }\n` );
	const facets = Object.fromEntries( catalogue.facets.map( ( f, i ) => [ f.slug, { id: 10 + i, label: f.label, reserved: false, terms: Object.fromEntries( f.terms.map( ( t ) => [ t.name, t.swatch || '' ] ) ) } ] ) );
	const products = catalogue.products.map( ( p ) => ( { draftId: p.draftId, id: 40, how: 'sku', fixture: false, type: p.type, status: 'publish', sku: p.sku, price: String( p.price ), image: 7, gallery: p.gallery.length, categories: p.categories, brand: [], rrp: '', draftMeta: p.draftId, attributes: [ ...p.attributes.map( ( a ) => `pa_${ a.slug }` ), ...Object.keys( p.facets ).map( ( k ) => `pa_${ k }` ) ], facets: p.facets, variations: p.variations.map( ( v ) => v.sku ), permalink: `https://x.test/product/${ p.slug }/` } ) );
	const state = JSON.stringify( { woocommerce: true, products, images: {}, productBase: 'product', brandTaxonomy: true, plugins: [], facets } );
	const s = siteWith( 'lined' );
	const runPhp = ( php ) => ( /taxonomy_exists\( \$in\['tax'\] \)/.test( php ) ? s.runPhp( php ) : /\$steps =/.test( php ) ? JSON.stringify( { done: [], issues: [] } ) : state );
	const dry = lines();
	assert.equal( runCatalogue( { repo, client: 'demo', site: 'local', runPhp, apply: false, log: dry.log, error: dry.error } ), 0 );
	assert.ok( dry.out.some( ( x ) => /on-off filter: pa_lined term lined becomes an sgs\/filter-switch block/.test( x ) ) );
	const done = lines();
	assert.equal( runCatalogue( { repo, client: 'demo', site: 'local', runPhp, apply: true, log: done.log, error: done.error } ), 0 );
	assert.ok( done.out.some( ( x ) => /on-off filter: pa_lined term lined becomes an sgs\/filter-switch block/.test( x ) ), 'the apply reports it too' );
	assert.equal( s.reads.length, 2, 'read once in the dry run and once after the apply, never written' );
} );
