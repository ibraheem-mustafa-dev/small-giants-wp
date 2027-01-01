// The basket draft's one-product offer (a box holding a picture, its words and one button that adds a product) becomes
// `sgs/basket-offer` in the Cart block's items column (lib/site-build-cart-content.mjs::basketOffer), read from its own draft
// elements in the state that shows it.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BASKET_OFFER, CART, catalogueProducts } from '../lib/site-build-cart-content.mjs';
import { readWooArtefacts } from '../lib/site-build-checkout-content.mjs';
import { wooContentNode } from '../lib/woo-content-tree.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const PRODUCTS = [ { id: 77, title: 'Taster Trio', type: 'simple', purchasable: true, path: '/product/taster-trio/' } ];
const artefacts = () => readWooArtefacts( { repo: REPO, client: 'mamas-munches-redesign', template: 'cart' } );
const nodesOf = ( n ) => [ n, ...( n.innerBlocks || [] ).flatMap( nodesOf ) ];
const build = ( { source = ( s ) => s, products = PRODUCTS } = {} ) => {
	const a = artefacts();
	const got = wooContentNode( { repo: REPO, role: 'cart', inventory: a.inventory, source: source( a.source ), file: a.file, products } );
	const all = nodesOf( got.node );
	return { got, all, offer: all.find( ( n ) => BASKET_OFFER === n.name ) };
};

test( 'MUST FAIL: the draft\'s offer is placed with its product, words and picture, and read from its own elements', () => {
	const { offer, all } = build();
	assert.ok( offer, 'the offer is placed' );
	assert.deepEqual( offer.attributes, { upsellProductId: 77, upsellTitle: 'know another new mum?', upsellText: 'Add a Taster Trio for her · {price}', upsellButtonLabel: 'Add', upsellShowImage: true } );
	assert.deepEqual( offer.draftRef, { tpl: 'Root/50#0' } );
	assert.deepEqual( offer.draftSlots, { '.sgs-basket-offer__image': { tpl: 'Root/51#0' }, '.sgs-basket-offer__text > .sgs-basket-offer__title': { tpl: 'Root/53#0' }, '.sgs-basket-offer__text > .sgs-basket-offer__body': { tpl: 'Root/54#0' }, '.sgs-basket-offer__add': { tpl: 'Root/55#0' } } );
	assert.deepEqual( offer.draftReveal, { component: 'Basket', keys: { showUpsell: true }, render: true } );
	const items = all.find( ( n ) => CART.items === n.name ).innerBlocks.map( ( n ) => n.name );
	assert.equal( items[ items.indexOf( BASKET_OFFER ) - 1 ], 'sgs/gift-order', 'after the gift switch, as the draft orders them' );
} );

test( 'negative control: a basket draft with no such box, or a box with a second button, places no offer', () => {
	assert.equal( build( { source: ( s ) => s.replace( /<sc-if value="\{\{ showUpsell \}\}"[\s\S]*?<\/sc-if>/, '' ) } ).offer, undefined );
	assert.equal( build( { source: ( s ) => s.replace( '>Add</button>', '>Add</button><button>No thanks</button>' ) } ).offer, undefined );
} );

test( 'an offer whose product the site does not hold is not placed, and says so', () => {
	for ( const products of [ [], null ] ) {
		const { offer, got } = build( { products } );
		assert.equal( offer, undefined );
		assert.ok( got.notes.some( ( n ) => /offer/.test( n ) ), JSON.stringify( got.notes ) );
	}
} );

test( 'MUST FAIL: with no site to read, the offer\'s product id is the one the catalogue records for the site the build is aimed at', () => {
	const catalogue = { products: [ { draftId: 'trial', name: 'Taster Trio', slug: 'taster-trio', type: 'simple' } ], sites: { 'local-x': { products: { trial: { id: 282 } } } } };
	assert.equal( catalogueProducts( catalogue, [ 'local-x' ] )[ 0 ].id, 282 );
	assert.equal( catalogueProducts( catalogue, [ 'local-y' ] )[ 0 ].id, null );
	assert.equal( catalogueProducts( catalogue )[ 0 ].id, null );
	assert.equal( build( { products: catalogueProducts( catalogue, [ 'local-x' ] ) } ).offer.attributes.upsellProductId, 282 );
	assert.equal( build( { products: catalogueProducts( catalogue ) } ).offer, undefined );
} );
