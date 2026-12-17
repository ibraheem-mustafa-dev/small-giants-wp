// The content of WooCommerce's Cart and Checkout blocks as nodes of the cart and checkout templates' trees (Spec 48 FR-48-87, R250;
// lib/template-piece-woo-content.mjs, lib/woo-content-tree.mjs). The block's inner blocks are skeleton nodes, so Fill writes their
// settings through the main reader and Solve's rebuild keeps and judges them. Mama's real committed inputs first, then planted cases.
// Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { piecesPass, placedLint } from '../lib/template-pieces-context.mjs';
import { place } from '../lib/template-piece-woo-content.mjs';
import { wooContentNode, defaultContent } from '../lib/woo-content-tree.mjs';
import { openDb } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const FIX = path.join( HERE, 'fixtures', 'template-shell' );
const MAMAS = 'mamas-munches-redesign';
const json = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const nodes = ( tree ) => ( tree || [] ).flatMap( ( n ) => [ n, ...nodes( n.innerBlocks ) ] );
const committed = ( surface ) => ( { tree: json( path.join( REPO, 'sites', MAMAS, 'build', 'skeleton', `${ surface }.skeleton.json` ) ), inventory: json( path.join( REPO, 'sites', MAMAS, 'build', 'skeleton', `${ surface }.inventory.json` ) ) } );
const passOf = ( surface ) => {
	const input = committed( surface );
	const entry = json( path.join( REPO, 'sites', MAMAS, 'build', 'surfaces.json' ) )[ surface ];
	return { input, got: piecesPass( { repo: REPO, client: MAMAS, entry, tree: input.tree, inventory: input.inventory, facts: json( path.join( FIX, 'mamas-facts.json' ) ) } ) };
};

test( 'MUST FAIL: Mama\'s checkout: the Checkout block holds WooCommerce\'s default inner blocks with the draft\'s titles, pay button words, terms and notes on them, and the skeleton lint is clean', () => {
	const { input, got } = passOf( 'template-checkout' );
	assert.deepEqual( got.problems, [] );
	assert.ok( got.notes.some( ( n ) => /woocommerce\/checkout holds WooCommerce's default composition with the draft's words on it/.test( n ) ), got.notes.join( '\n' ) );
	const all = nodes( got.tree );
	const block = all.find( ( n ) => 'woocommerce/checkout' === n.name );
	const by = ( name ) => nodes( block.innerBlocks ).filter( ( n ) => name === n.name );
	assert.ok( by( 'woocommerce/checkout-fields-block' ).length && by( 'woocommerce/checkout-totals-block' ).length, 'the default composition' );
	assert.equal( by( 'woocommerce/checkout-contact-information-block' )[ 0 ].attributes.title, '1 · Your details' );
	assert.equal( by( 'woocommerce/checkout-payment-block' )[ 0 ].attributes.title, '4 · Payment' );
	assert.equal( by( 'woocommerce/checkout-actions-block' )[ 0 ].attributes.placeOrderButtonLabel, 'Pay' );
	assert.match( by( 'woocommerce/checkout-terms-block' )[ 0 ].attributes.text, /By placing your order you agree to our <a href="\/help\/#legal">terms<\/a>/ );
	assert.equal( by( 'sgs/gift-order' ).length, 1 );
	// A note carries the draft line it was read from, so Fill reads its text look by the main reader; its link look travels as `decided`.
	const notes = by( 'sgs/commerce-note' );
	assert.equal( notes.length, 2 );
	for ( const n of notes ) {
		assert.match( n.draftRef?.tpl, /^Root\/\d+#0$/ );
		assert.ok( n.draftFingerprint, 'the fingerprint of the element Fill reads' );
		assert.deepEqual( Object.keys( n.attributes ).filter( ( k ) => ! [ 'text', 'linkLabel', 'linkUrl' ].includes( k ) ), [], 'words and link only: the look is Fill\'s' );
	}
	assert.deepEqual( notes[ 0 ].decided, { commerceNoteLinkMinHeight: { desktop: '17px' } } );
	assert.deepEqual( placedLint( input.tree, got.tree, openDb() ), [] );
} );

test( 'MUST FAIL: Mama\'s basket: the Cart block holds the gift block and the draft\'s empty basket in place of the theme\'s, and the settings that paint travel in `decided`', () => {
	const { got } = passOf( 'template-cart' );
	assert.deepEqual( got.problems, [] );
	const block = nodes( got.tree ).find( ( n ) => 'woocommerce/cart' === n.name );
	const inner = nodes( block.innerBlocks );
	assert.equal( inner.filter( ( n ) => 'sgs/gift-order' === n.name ).length, 1 );
	const empty = inner.find( ( n ) => 'woocommerce/empty-cart-block' === n.name );
	const heading = nodes( empty.innerBlocks ).find( ( n ) => 'sgs/heading' === n.name );
	assert.equal( heading.attributes.content, 'Nothing in here yet' );
	assert.deepEqual( heading.decided, { textAlign: { desktop: 'center' } } );
	assert.equal( inner.filter( ( n ) => /^core\/(heading|paragraph)$/.test( n.name ) ).length, 0, 'WooCommerce\'s own empty-cart words are replaced' );
	// The default composition's own painting settings (the cross-sells heading's colour and margin) are `decided`, never attributes.
	const sells = inner.find( ( n ) => 'sgs/heading' === n.name && /interested/.test( n.attributes.content || '' ) );
	assert.deepEqual( Object.keys( sells.attributes ).sort(), [ 'content', 'level' ] );
	assert.equal( sells.decided.textColour, 'text' );
	assert.deepEqual( sells.decided.margin, { desktop: { bottom: 'var:preset|spacing|30' } } );
} );

test( 'a tree with no inventory, or whose region block is missing, is left as it is with a note saying why', () => {
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [] } ];
	const ctx = { key: 'checkout', tree, commerce: { role: 'checkout' }, repo: REPO, client: MAMAS };
	assert.equal( place( ctx, { id: 'content' } ).tree, tree );
	assert.match( place( ctx, { id: 'content' } ).notes[ 0 ], /holds no woocommerce\/checkout placed at the commerce region/ );
	const bare = [ { name: 'woocommerce/checkout', attributes: {}, innerBlocks: [] } ];
	assert.match( place( { ...ctx, tree: bare }, { id: 'content' } ).notes[ 0 ], /no skeleton inventory was read/ );
	assert.match( place( { ...ctx, tree: bare, commerce: { role: 'shop' } }, { id: 'content' } ).notes[ 0 ], /neither the basket nor the checkout/ );
} );

test( 'with no draft, the node is WooCommerce\'s default composition as nodes, one per block of the theme\'s content part', () => {
	for ( const role of [ 'cart', 'checkout' ] ) {
		const got = wooContentNode( { repo: REPO, role, inventory: null } );
		const part = defaultContent( role, REPO );
		// The part also holds blocks around the block (the title, the store notices): only the block's own subtree is the node.
		const own = part.slice( part.indexOf( `<!-- wp:${ got.node.name } -->` ) );
		const names = [ ...own.matchAll( /<!-- wp:([a-z0-9/-]+)/g ) ].map( ( m ) => ( m[ 1 ].includes( '/' ) ? m[ 1 ] : `core/${ m[ 1 ] }` ) );
		const have = nodes( [ got.node ] ).map( ( n ) => n.name );
		for ( const name of names ) {
			assert.ok( have.includes( name ), `${ role }: ${ name } is a node` );
		}
		assert.ok( have.length >= names.length, `${ role }: every block of the part is a node` );
	}
} );
