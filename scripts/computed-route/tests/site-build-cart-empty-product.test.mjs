// R214 follow-up (Bean, 13 December): the empty basket's button that adds a product through the draft's script ("Add a Taster Trio")
// adds the product it names, found among the site's WooCommerce products by exact title, then by a case-insensitive match
// (lib/site-build-cart-content.mjs::emptyBasket). The name comes from the handler's product (`name: 'Taster Trio'` in the call that
// adds it) before the button's words. Where one press can add that product the button saves sgs/button's own add-to-basket setting,
// its price written as the live `{price}` word; otherwise it gets the product's page and a gap says so; no match, or two, leaves the
// button without a link and says so.
// Planted drafts and product lists, Mama's real basket draft and catalogue; no site.
// Run: node tools/run-tests.mjs tests/site-build-cart-empty-product.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cartDraft, catalogueProducts, planCartContent, productFor } from '../lib/site-build-cart-content.mjs';
import { catalogueStatePhp } from '../lib/site-build-catalogue-php.mjs';
import { recordSite } from '../lib/site-build-catalogue.mjs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { parseTemplate } from '../lib/shop-parts-read.mjs';
import { cartPlanFor } from './woo-content-text-helper.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const filled = '<sc-if value="{{ hasItems }}"><div><sc-for list="{{ items }}" as="it"><div>{{ it.name }}</div></sc-for></div></sc-if>';
const logic = ( add ) => `<script type="text/x-dc" data-dc-script>class Component extends DCLogic { data() { return { ${ add }, other: () => go() }; } }</script>`;

function draftOf( button, script, products, link = () => null ) {
	const body = `${ filled }<sc-if value="{{ empty }}"><div><p>Nothing here</p>${ button }</div></sc-if>`;
	const source = `<html><body><x-dc>${ body }</x-dc>${ script }</body></html>`;
	const elements = [];
	const go = ( n ) => ( n.children || [] ).forEach( ( c ) => {
		if ( c.tag ) {
			null !== c.tpl && elements.push( { key: `Root/${ c.tpl }#0`, tag: c.tag, template: 'Root', tpl: c.tpl, visible: { 1440: true } } );
			go( c );
		}
	} );
	go( parseTemplate( source ) );
	return cartDraft( { inventory: { elements }, source, link, products } );
}
const TRIO = '<button onClick="{{ addTrial }}">Add a Taster Trio · £5</button>';
const ADD = "addTrial: () => M && M.cart.add({ key: 'trial', name: 'Taster Trio', price: 5 })";
const product = ( id, title, type = 'simple', adds = true ) => ( { id, title, type, purchasable: true, path: `/product/${ title.toLowerCase().replace( /\W+/g, '-' ) }/`, adds } );
const urlOf = ( d ) => d.empty.buttons[ 0 ].url;
const addsOf = ( d ) => d.empty.buttons[ 0 ].addProductId ?? null;
const placed = ( d ) => planCartContent( d ).replaces[ 0 ].blocks[ 0 ].children.find( ( c ) => 'sgs/button' === c.name ).attrs;

test( 'a product one press can add gives the button\'s add-to-basket setting, with the price as the live word and no address', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio' ), product( 7, 'Zookie Box' ) ] );
	assert.deepEqual( d.empty.buttons, [ { label: 'Add a Taster Trio · {price}', url: null, addProductId: 41 } ] );
	assert.deepEqual( d.gaps, [] );
	const attrs = placed( d );
	assert.deepEqual( [ attrs.linkSource, attrs.addProductId, attrs.label, attrs.url ], [ 'add-to-basket', 41, 'Add a Taster Trio · {price}', undefined ] );
} );

test( 'a product with choices is added where its defaults let one press add it (the product type decides nothing)', () => {
	assert.equal( addsOf( draftOf( TRIO, logic( ADD ), [ product( 282, 'Taster Trio', 'variable' ) ] ) ), 282 );
} );

test( 'a product one press cannot add (no default choice, not for sale) gets its page, its words unchanged, and the result says so', () => {
	for ( const type of [ 'simple', 'variable', 'gift-card' ] ) {
		const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio', type, false ) ] );
		assert.deepEqual( d.empty.buttons, [ { label: 'Add a Taster Trio · £5', url: '/product/taster-trio/' } ], type );
		assert.equal( d.gaps.length, 1 );
		assert.match( d.gaps[ 0 ], /no one-press add.*links to the product's page \(\/product\/taster-trio\/\)/ );
		assert.equal( placed( d ).linkSource, undefined );
	}
} );

// The list readProducts wrote from a local clone of a real catalogue (ids, names, types and the resolver's own answers; paths left out).
const READ = JSON.parse( fs.readFileSync( path.join( REPO, 'scripts/computed-route/tests/fixtures/cart-content/products-read.json' ), 'utf8' ) );

test( 'a real site read: a variable product with a default is added, one with none (a gift card) is not', () => {
	assert.deepEqual( [ productFor( READ, 'Taster Trio' ).adds, productFor( READ, 'Taster Trio' ).id ], [ true, 282 ] );
	assert.equal( productFor( READ, 'Baby Shower Gift Card' ).adds, false );
} );

test( 'invented: other words, another order, a deeper box and a foreign price still save the setting, and the neighbour that opens a page keeps its address', () => {
	const link = ( href ) => ( 'Boxes.dc.html' === href ? '/boxes/' : null );
	const body = '<div><div><a href="Boxes.dc.html">Fill your own hamper</a></div><div><button onClick="{{ pop }}">Pop the Sampler — €12.50 in my bag</button></div></div>';
	const d = draftOf( body, logic( "pop: () => M.cart.add({ key: 's', name: 'the sampler' })" ), [ product( 7, 'Zookie Box' ), product( 93, 'The Sampler', 'variable' ) ], link );
	assert.deepEqual( d.empty.buttons.map( ( b ) => [ b.label, b.url, b.addProductId ?? null ] ), [ [ 'Fill your own hamper', '/boxes/', null ], [ 'Pop the Sampler — {price} in my bag', null, 93 ] ] );
	assert.deepEqual( d.gaps, [] );
} );

test( 'a run with no site to read takes the id and the one-press answer from the catalogue step\'s record of the site', () => {
	const catalogue = { products: [ { draftId: 'trial', slug: 'taster-trio', name: 'Taster Trio' }, { draftId: 'card', slug: 'card', name: 'Card' } ],
		sites: { 'local-x': { products: { trial: { id: 282, permalink: '', adds: true }, card: { id: 9, permalink: '' } } } } };
	const got = catalogueProducts( catalogue, [ 'local-x' ] );
	assert.deepEqual( got.map( ( p ) => [ p.id, p.adds ] ), [ [ 282, true ], [ 9, false ] ] );
	assert.deepEqual( catalogueProducts( catalogue, [ 'local-y' ] ).map( ( p ) => [ p.id, p.adds ] ), [ [ null, false ], [ null, false ] ] );
	assert.equal( addsOf( draftOf( TRIO, logic( ADD ), got ) ), 282 );
} );

test( 'the catalogue step reads the one-press answer from the plugin\'s resolver and records it for the site', () => {
	const read = catalogueStatePhp( [], {} );
	assert.match( read, /sgs_cart_empty_product\( \$product \)\['add_id'\] > 0/ );
	assert.match( read, /'adds' => \$sgs_adds\( \$wc \)/ );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'adds-' ) );
	const file = path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' );
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	const real = JSON.parse( fs.readFileSync( path.join( REPO, 'sites/mamas-munches-redesign/build/catalogue.json' ), 'utf8' ) );
	fs.writeFileSync( file, JSON.stringify( real ) );
	const row = ( draftId, id, adds ) => ( { draftId, id, fixture: false, permalink: `http://x.test/product/${ draftId }/`, variations: [], adds } );
	const [ one, two ] = real.products;
	recordSite( repo, 'demo', 'local-x', { products: [ row( one.draftId, 5, true ), row( two.draftId, 6, false ) ] }, real );
	const made = JSON.parse( fs.readFileSync( file, 'utf8' ) ).sites[ 'local-x' ].products;
	assert.deepEqual( [ made[ one.draftId ].adds, 'adds' in made[ two.draftId ] ], [ true, false ] );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'no product matches: no link, and the gap names the product and the button', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 7, 'Zookie Box' ) ] );
	assert.equal( urlOf( d ), null );
	assert.equal( d.gaps.length, 1 );
	assert.match( d.gaps[ 0 ], /"Add a Taster Trio · £5"/ );
	assert.match( d.gaps[ 0 ], /no product titled "Taster Trio"/ );
} );

test( 'an exact title wins over a case-insensitive one, and a case-insensitive match is taken when there is no exact one', () => {
	assert.equal( addsOf( draftOf( TRIO, logic( ADD ), [ product( 9, 'taster trio' ), product( 41, 'Taster Trio' ) ] ) ), 41 );
	assert.equal( addsOf( draftOf( TRIO, logic( ADD ), [ product( 9, 'TASTER TRIO' ) ] ) ), 9 );
} );

test( 'two products with the same title are no match: the button stays unlinked and the gap says so (never a guess)', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio' ), product( 42, 'Taster Trio' ) ] );
	assert.equal( urlOf( d ), null );
	assert.match( d.gaps[ 0 ], /2 products titled "Taster Trio"/ );
} );

test( 'a handler that adds a product without naming it takes the name from the button\'s words (the verb and price dropped)', () => {
	const d = draftOf( TRIO, logic( 'addTrial: () => M.cart.add( PRODUCTS.trial )' ), [ product( 41, 'Taster Trio' ) ] );
	assert.equal( addsOf( d ), 41 );
	assert.equal( urlOf( draftOf( TRIO, logic( 'addTrial: () => M.cart.add( PRODUCTS.trial )' ), [ product( 7, 'Zookie Box' ) ] ) ), null );
} );

test( 'the handler\'s product wins over the button\'s words', () => {
	const d = draftOf( '<button onClick="{{ addTrial }}">Add the little box</button>', logic( ADD ), [ product( 41, 'Taster Trio' ), product( 7, 'Little Box' ) ] );
	assert.equal( addsOf( d ), 41 );
} );

test( 'control: with no product list (the site was not read) or a button that adds nothing, the button keeps the script gap and no link', () => {
	const none = draftOf( TRIO, logic( ADD ), null );
	assert.equal( urlOf( none ), null );
	assert.match( none.gaps[ 0 ], /runs a script in the draft \(no link\)/ );
	const nav = draftOf( '<button onClick="{{ other }}">Go</button>', logic( ADD ), [ product( 41, 'Taster Trio' ) ] );
	assert.equal( urlOf( nav ), null );
	assert.match( nav.gaps[ 0 ], /runs a script in the draft \(no link\)/ );
} );

test( 'control: a link to a page of the site keeps its address, and one to no page is still the old gap, whatever the product list holds', () => {
	const link = ( href ) => ( 'Shop.dc.html' === href ? '/shop/' : null );
	const shop = draftOf( '<a href="Shop.dc.html">Build your box</a>', logic( ADD ), [ product( 41, 'Taster Trio' ) ], link );
	assert.equal( urlOf( shop ), '/shop/' );
	assert.deepEqual( shop.gaps, [] );
	const both = draftOf( '<a href="Shop.dc.html" onClick="{{ addTrial }}">Add a Taster Trio</a>', logic( ADD ), [ product( 41, 'Taster Trio' ) ], link );
	assert.equal( urlOf( both ), '/shop/', 'a control with an address is not looked up as a product' );
	const lost = draftOf( '<a href="Other.dc.html">Go</a>', logic( ADD ), [ product( 41, 'Taster Trio' ) ], link );
	assert.equal( urlOf( lost ), null );
	assert.match( lost.gaps[ 0 ], /links to "Other.dc.html"/ );
} );

test( 'Mama\'s real basket draft: the Taster Trio button adds the site\'s product of that name, and is left unlinked with a gap where the site has none', () => {
	const linked = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign', products: [ product( 88, 'Taster Trio' ) ] } );
	const trio = linked.draft.empty.buttons.find( ( b ) => /Taster Trio/.test( b.label ) );
	assert.deepEqual( [ trio.addProductId, trio.url, /\{price\}$/.test( trio.label ) ], [ 88, null, true ] );
	assert.ok( ! linked.draft.gaps.some( ( g ) => /Taster Trio/.test( g ) ), linked.draft.gaps.join( '; ' ) );
	const missing = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign', products: [] } );
	assert.equal( missing.draft.empty.buttons.find( ( b ) => /Taster Trio/.test( b.label ) ).url, null );
	assert.ok( missing.draft.gaps.some( ( g ) => /no product titled "Taster Trio"/.test( g ) ) );
} );

test( 'the product list is read once, and only for a draft with a button that adds a product', () => {
	let reads = 0;
	const lazy = () => { reads++; return [ product( 41, 'Taster Trio' ) ]; };
	draftOf( '<a href="Shop.dc.html">Shop</a>', logic( ADD ), lazy, () => '/shop/' );
	assert.equal( reads, 0 );
	draftOf( `${ TRIO }<button onClick="{{ addTrial }}">Add a Taster Trio again</button>`, logic( ADD ), lazy );
	assert.equal( reads, 1 );
} );
