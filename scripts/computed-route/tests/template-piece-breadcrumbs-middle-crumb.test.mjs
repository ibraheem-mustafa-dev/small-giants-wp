// The product page's breadcrumb says the draft's second crumb (lib/template-piece-breadcrumbs.mjs::trailSettings). Mama's product
// draft draws Home / Shop / {{ p.name }}: the block's archive crumb can only say the post type's own label ("Products"), so the
// piece writes the draft crumb's words as middleCrumbLabel, its resolved site address as middleCrumbUrl, and turns the archive
// crumb off. Inputs: each client's real product draft nav (tests/fixtures/breadcrumbs-trail/, trimmed from the clones' skeleton
// inventories) and general trails built from the same shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { place as placeTrail } from '../lib/template-piece-breadcrumbs.mjs';
import { linkContext } from '../lib/draft-link.mjs';

const read = ( f ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/breadcrumbs-trail/${ f }`, import.meta.url ), 'utf8' ) ).elements;
const MAMAS = read( 'mamas-product-inventory.json' );
const EYE_CARE = read( 'eye-care-product-inventory.json' );
const MAMAS_SOURCE = `<x-dc><div></div></x-dc>
<script type="text/x-dc" data-dc-script>
class Product {
  renderVals() {
    const M = window.MM;
    const p = M ? M.product( 'zookies' ) : { name: '', gallery: [] };
    return { p };
  }
}
</script>`;
const EYE_SOURCE = MAMAS_SOURCE.replace( /const M = [\s\S]*?: \{ name: '', gallery: \[\] \};\n {4}return \{ p \};/, 'const p = window.EC.product( \'aviator\' );\n    const cur = { ...p };\n    return { cur };' );
const FIELDS = { name: [ 'name' ], price: [ 'price' ], description: [], image: [], brand: [ 'brand' ], code: [], rating: [] };
const TRAIL = { id: 'breadcrumbs', block: 'sgs/breadcrumbs', required: false, kind: 'breadcrumbs' };
const ROWS = [
	{ id: 1, route: 'Home.dc.html', slug: 'home', postType: 'page', template: 'front-page', parent: null },
	{ id: 2, route: 'Shop.dc.html', slug: 'shop', postType: 'shop', template: 'archive-product', parent: null },
];

const navOf = ( els ) => els.find( ( e ) => 'nav' === e.tag );
// The draft tree the trail replaces: the nav as one container over one node per child, each read at its draft key.
const treeOf = ( els ) => {
	const nav = navOf( els );
	const n = ( e, innerBlocks = [] ) => ( { name: 'sgs/container', attributes: {}, innerBlocks, draftRef: { tpl: e.key } } );
	return [ n( nav, els.filter( ( e ) => e.parentKey === nav.key ).map( ( e ) => n( e ) ) ) ];
};
const ctx = ( els, source, over = {} ) => ( { key: 'single-product', tree: treeOf( els ), inventory: { elements: els }, draftSource: source, productFields: FIELDS, draftLinks: linkContext( { rows: ROWS } ), rootComponent: 'Product', ...over } );
const attrsOf = ( got ) => got.tree?.[ 0 ]?.attributes;
// The same nav with its middle link's words and href changed.
const withMiddle = ( els, words, href ) => els.map( ( e ) => ( 'Shop' === e.words && 'a' === e.tag ? { ...e, srcOwnText: words, words, attrs: { ...e.attrs, href } } : e ) );

test( 'Mama\'s product trail Home / Shop / name writes the second crumb\'s words and address and turns the archive crumb off', () => {
	const got = placeTrail( ctx( MAMAS, MAMAS_SOURCE ), TRAIL );
	assert.deepEqual( attrsOf( got ), { homeLabel: 'Home', separator: '/', showArchiveCrumb: false, middleCrumbLabel: 'Shop', middleCrumbUrl: '/shop/' }, ( got.notes || [] ).join( '; ' ) );
	assert.equal( got.tree[ 0 ].name, 'sgs/breadcrumbs' );
	assert.deepEqual( got.placed[ 0 ].run, [ navOf( MAMAS ).key ] );
} );

test( 'a draft link that reaches no page writes the crumb\'s words and no address (no guessed link)', () => {
	const none = attrsOf( placeTrail( ctx( MAMAS, MAMAS_SOURCE, { draftLinks: null } ), TRAIL ) );
	assert.equal( none.middleCrumbLabel, 'Shop' );
	assert.equal( none.showArchiveCrumb, false );
	assert.ok( ! ( 'middleCrumbUrl' in none ), `a link no page-map row holds writes no address: ${ JSON.stringify( none ) }` );
} );

test( 'the rule is general: any fixed second crumb that is not the post type\'s label is written, with its own address', () => {
	const els = withMiddle( MAMAS, 'Our range', 'Shop.dc.html' );
	const a = attrsOf( placeTrail( ctx( els, MAMAS_SOURCE ), TRAIL ) );
	assert.deepEqual( [ a.middleCrumbLabel, a.middleCrumbUrl, a.showArchiveCrumb ], [ 'Our range', '/shop/', false ] );
	const external = attrsOf( placeTrail( ctx( withMiddle( MAMAS, 'Journal', 'https://example.org/blog' ), MAMAS_SOURCE ), TRAIL ) );
	assert.deepEqual( [ external.middleCrumbLabel, external.middleCrumbUrl, external.showArchiveCrumb ], [ 'Journal', 'https://example.org/blog', false ] );
} );

test( 'control: a second crumb that says the post type\'s own label keeps the archive crumb and writes no middle crumb', () => {
	for ( const words of [ 'Products', 'products' ] ) {
		const a = attrsOf( placeTrail( ctx( withMiddle( MAMAS, words, 'Shop.dc.html' ), MAMAS_SOURCE ), TRAIL ) );
		assert.equal( a.showArchiveCrumb, true, `${ words }: ${ JSON.stringify( a ) }` );
		assert.ok( ! ( 'middleCrumbLabel' in a ) && ! ( 'middleCrumbUrl' in a ), `${ words }: ${ JSON.stringify( a ) }` );
	}
} );

test( 'control: Eye Care\'s trail ends at the brand, so its fixed second crumb stays the archive crumb and no words are written for every product', () => {
	const got = placeTrail( ctx( EYE_CARE, EYE_SOURCE ), TRAIL );
	assert.deepEqual( attrsOf( got ), { homeLabel: 'Home', separator: '/', showArchiveCrumb: true, productPageCrumbs: 'brand', showCurrentCrumb: false }, ( got.notes || [] ).join( '; ' ) );
} );

test( 'control: a trail of home and the product name has no middle crumb and no archive crumb', () => {
	// Mama's nav without its Shop link and the separator before it.
	const els = MAMAS.filter( ( e ) => ! [ 'Shop', '/' ].includes( e.words ) || ( '/' === e.words && 'Root/13#0' === e.key ) );
	const a = attrsOf( placeTrail( ctx( els, MAMAS_SOURCE ), TRAIL ) );
	assert.deepEqual( a, { homeLabel: 'Home', separator: '/', showArchiveCrumb: false } );
} );
