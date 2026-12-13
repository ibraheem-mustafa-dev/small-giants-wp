// R214 follow-up (Bean, 13 December): the empty basket's button that adds a product through the draft's script ("Add a Taster Trio")
// is linked to the product it names, found among the site's WooCommerce products by exact title, then by a case-insensitive match
// (lib/site-build-cart-content.mjs::emptyBasket). The name comes from the handler's product (`name: 'Taster Trio'` in the call that
// adds it) before the button's words. A simple, purchasable product gets the add-to-basket address (`?add-to-cart=<id>`, what the draft
// does); any other type gets its product page; no match, or two, leaves the button without a link and says so in the plan's gaps.
// Planted drafts and product lists, and Mama's real basket draft; no site.
// Run: node tools/run-tests.mjs tests/site-build-cart-empty-product.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cartDraft, cartPlanFor, planCartContent, runCartContent } from '../lib/site-build-cart-content.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';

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
const product = ( id, title, type = 'simple', purchasable = true ) => ( { id, title, type, purchasable, path: `/product/${ title.toLowerCase().replace( /\W+/g, '-' ) }/` } );
const urlOf = ( d ) => d.empty.buttons[ 0 ].url;

test( 'a simple, purchasable product the handler names by exact title gives the add-to-basket address', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio' ), product( 7, 'Zookie Box' ) ] );
	assert.equal( urlOf( d ), '?add-to-cart=41' );
	assert.deepEqual( d.gaps, [] );
	const block = planCartContent( d ).replaces[ 0 ].blocks[ 0 ].children.find( ( c ) => 'sgs/button' === c.name );
	assert.equal( block.attrs.url, '?add-to-cart=41', 'the placed button carries the address' );
} );

test( 'a variable product (any type that is not simple) gives its product page', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio', 'variable' ) ] );
	assert.equal( urlOf( d ), '/product/taster-trio/' );
	assert.deepEqual( d.gaps, [] );
} );

test( 'a simple product that cannot be bought (out of stock, unpublished) gets its page, not an add-to-basket address', () => {
	assert.equal( urlOf( draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio', 'simple', false ) ] ) ), '/product/taster-trio/' );
} );

test( 'no product matches: no link, and the gap names the product and the button', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 7, 'Zookie Box' ) ] );
	assert.equal( urlOf( d ), null );
	assert.equal( d.gaps.length, 1 );
	assert.match( d.gaps[ 0 ], /"Add a Taster Trio · £5"/ );
	assert.match( d.gaps[ 0 ], /no product titled "Taster Trio"/ );
} );

test( 'an exact title wins over a case-insensitive one, and a case-insensitive match is taken when there is no exact one', () => {
	assert.equal( urlOf( draftOf( TRIO, logic( ADD ), [ product( 9, 'taster trio' ), product( 41, 'Taster Trio' ) ] ) ), '?add-to-cart=41' );
	assert.equal( urlOf( draftOf( TRIO, logic( ADD ), [ product( 9, 'TASTER TRIO' ) ] ) ), '?add-to-cart=9' );
} );

test( 'two products with the same title are no match: the button stays unlinked and the gap says so (never a guess)', () => {
	const d = draftOf( TRIO, logic( ADD ), [ product( 41, 'Taster Trio' ), product( 42, 'Taster Trio' ) ] );
	assert.equal( urlOf( d ), null );
	assert.match( d.gaps[ 0 ], /2 products titled "Taster Trio"/ );
} );

test( 'a handler that adds a product without naming it takes the name from the button\'s words (the verb and price dropped)', () => {
	const d = draftOf( TRIO, logic( 'addTrial: () => M.cart.add( PRODUCTS.trial )' ), [ product( 41, 'Taster Trio' ) ] );
	assert.equal( urlOf( d ), '?add-to-cart=41' );
	assert.equal( urlOf( draftOf( TRIO, logic( 'addTrial: () => M.cart.add( PRODUCTS.trial )' ), [ product( 7, 'Zookie Box' ) ] ) ), null );
} );

test( 'the handler\'s product wins over the button\'s words', () => {
	const d = draftOf( '<button onClick="{{ addTrial }}">Add the little box</button>', logic( ADD ), [ product( 41, 'Taster Trio' ), product( 7, 'Little Box' ) ] );
	assert.equal( urlOf( d ), '?add-to-cart=41' );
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

test( 'Mama\'s real basket draft: the Taster Trio button is linked to a simple product of that name, and left unlinked with a gap where the site has none', () => {
	const linked = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign', products: [ product( 88, 'Taster Trio' ) ] } );
	assert.equal( linked.draft.empty.buttons.find( ( b ) => /Taster Trio/.test( b.label ) ).url, '?add-to-cart=88' );
	assert.ok( ! linked.draft.gaps.some( ( g ) => /Taster Trio/.test( g ) ), linked.draft.gaps.join( '; ' ) );
	const missing = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign', products: [] } );
	assert.equal( missing.draft.empty.buttons.find( ( b ) => /Taster Trio/.test( b.label ) ).url, null );
	assert.ok( missing.draft.gaps.some( ( g ) => /no product titled "Taster Trio"/.test( g ) ) );
} );

test( 'a run on a site reads its products first, then writes the basket page with the product\'s address', () => {
	let page = fs.readFileSync( path.join( REPO, 'scripts', 'computed-route', 'tests', 'fixtures', 'cart-content', 'wc-default-cart.html' ), 'utf8' );
	const lines = [];
	const runPhp = ( php ) => {
		if ( /post_title/.test( php ) ) {
			return JSON.stringify( { products: [ product( 88, 'Taster Trio' ) ] } );
		}
		const written = /base64_decode\( '([^']+)' \)/.exec( php );
		if ( written ) {
			page = Buffer.from( written[ 1 ], 'base64' ).toString( 'utf8' );
			return JSON.stringify( { ok: true, error: '' } );
		}
		return JSON.stringify( { id: 12, content: Buffer.from( page ).toString( 'base64' ), marker: '', options: {} } );
	};
	const code = runCartContent( { repo: REPO, client: 'mamas-munches-redesign', runPhp, apply: true, log: ( l ) => lines.push( l ), error: ( l ) => lines.push( l ) } );
	assert.equal( code, 0, lines.join( '\n' ) );
	assert.match( page, /"url":"\?add-to-cart=88"/ );
	assert.ok( ! lines.some( ( l ) => /Taster Trio/.test( l ) && /^note:/.test( l ) ), 'no gap is reported for the linked button' );
} );

test( 'the product list is read once, and only for a draft with a button that adds a product', () => {
	let reads = 0;
	const lazy = () => { reads++; return [ product( 41, 'Taster Trio' ) ]; };
	draftOf( '<a href="Shop.dc.html">Shop</a>', logic( ADD ), lazy, () => '/shop/' );
	assert.equal( reads, 0 );
	draftOf( `${ TRIO }<button onClick="{{ addTrial }}">Add a Taster Trio again</button>`, logic( ADD ), lazy );
	assert.equal( reads, 1 );
} );
