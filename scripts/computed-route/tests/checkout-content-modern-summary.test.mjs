// The checkout content step saves the order summary in WooCommerce's modern format: the subtotal, fee, discount, shipping and taxes
// rows sit inside woocommerce/checkout-order-summary-totals-block. The flat format (the rows straight under the summary, which
// WooCommerce's own default page content for the installed version still writes) is migrated by WooCommerce's editor
// (checkout-order-summary-block/deprecated.tsx::isEligible), which replaces the summary's children with the three defaults and drops
// any extra child on load. Runs the real step (lib/site-build-checkout-content.mjs::checkoutPlanFor + applyCheckoutPlan) on the saved
// checkout drafts of Mama's and Eye Care against WooCommerce's default checkout content.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutPlanFor } from '../lib/site-build-checkout-content.mjs';
import { blocksOf, parseContent, serializeContent } from '../lib/checkout-content-markup.mjs';
import { applyCheckoutPlan } from './woo-content-text-helper.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'checkout-content', 'wc-default-checkout.html' ), 'utf8' );
const SUMMARY = 'woocommerce/checkout-order-summary-block';
const TOTALS = 'woocommerce/checkout-order-summary-totals-block';
const ROWS = [ 'subtotal', 'fee', 'discount', 'shipping', 'taxes' ].map( ( k ) => `woocommerce/checkout-order-summary-${ k }-block` );
const KEEP = [ 'woocommerce/checkout-order-summary-cart-items-block', 'woocommerce/checkout-order-summary-coupon-form-block' ];

const treeOf = ( text ) => blocksOf( parseContent( text ) ).map( ( x ) => ( { name: x.block.name, parent: x.parent.name } ) );
const run = ( client, text = DEFAULT ) => {
	const { plan } = checkoutPlanFor( { repo: REPO, client } );
	return applyCheckoutPlan( text, plan );
};

for ( const client of [ 'mamas-munches-redesign', 'eye-care-ward-end' ] ) {
	test( `${ client }: the saved checkout holds the summary rows inside the totals block, which sits in the summary`, () => {
		const tree = treeOf( run( client ).content );
		const rows = ROWS.map( ( n ) => tree.find( ( b ) => b.name === n ) );
		assert.ok( rows.every( Boolean ), 'the five rows are present' );
		assert.deepEqual( rows.map( ( b ) => b.parent ), Array( 5 ).fill( TOTALS ), `the rows' parents are ${ JSON.stringify( [ ...new Set( rows.map( ( b ) => b.parent ) ) ] ) }` );
		assert.equal( tree.filter( ( b ) => b.name === TOTALS ).length, 1, 'one totals block' );
		assert.equal( tree.find( ( b ) => b.name === TOTALS ).parent, SUMMARY, 'the totals block sits in the order summary' );
		assert.deepEqual( KEEP.map( ( n ) => tree.find( ( b ) => b.name === n )?.parent ), [ SUMMARY, SUMMARY ], 'the cart items and the coupon form stay direct children of the summary' );
	} );
}

test( 'the order inside the summary is the default\'s: cart items, coupon form, then the totals block, the rows in their own order', () => {
	const tree = parseContent( run( 'mamas-munches-redesign' ).content );
	const summary = blocksOf( tree ).find( ( x ) => SUMMARY === x.block.name ).block;
	assert.deepEqual( summary.inner.filter( ( x ) => 'string' !== typeof x ).map( ( b ) => b.name ), [ ...KEEP, TOTALS, 'sgs/commerce-note' ] );
	const totals = summary.inner.find( ( x ) => TOTALS === x.name );
	assert.deepEqual( totals.inner.filter( ( x ) => 'string' !== typeof x ).map( ( b ) => b.name ), ROWS );
} );

test( 'the saved markup is the markup WooCommerce writes: the totals block carries its own wrapper and the page parses back to the same tree', () => {
	const { content } = run( 'mamas-munches-redesign' );
	assert.match( content, /<!-- wp:woocommerce\/checkout-order-summary-totals-block(?: \{[^\n]*?\})? -->\s*<div class="wp-block-woocommerce-checkout-order-summary-totals-block">/ );
	assert.match( content, /<\/div>\s*<!-- \/wp:woocommerce\/checkout-order-summary-totals-block -->/ );
	assert.equal( serializeContent( parseContent( content ) ), content, 'a byte-exact round trip' );
	assert.deepEqual( treeOf( serializeContent( parseContent( content ) ) ), treeOf( content ) );
} );

test( 'no block the step did not mean to touch is lost: the default\'s blocks all remain bar the plan\'s removals, and the only new blocks are the totals block and the plan\'s own', () => {
	const before = treeOf( DEFAULT ).map( ( b ) => b.name );
	const { plan } = checkoutPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	const after = treeOf( applyCheckoutPlan( DEFAULT, plan ).content ).map( ( b ) => b.name );
	const count = ( list ) => list.reduce( ( m, n ) => m.set( n, ( m.get( n ) ?? 0 ) + 1 ), new Map() );
	const was = count( before );
	const now = count( after );
	const removed = new Set( plan.removes.map( ( x ) => x.block ) );
	const placed = new Set( plan.inserts.map( ( x ) => x.block ) );
	for ( const [ name, n ] of was ) {
		removed.has( name ) || assert.ok( ( now.get( name ) ?? 0 ) >= n, `${ name } is lost` );
	}
	const added = [ ...now.keys() ].filter( ( name ) => ( now.get( name ) ?? 0 ) > ( was.get( name ) ?? 0 ) );
	assert.deepEqual( added.filter( ( name ) => name !== TOTALS && ! placed.has( name ) ), [], 'a block nobody asked for appeared' );
	assert.ok( added.includes( TOTALS ) );
} );

test( 'the summary\'s closing line is saved inside the summary, which holds its totals block, so the editor keeps it', () => {
	const tree = treeOf( run( 'mamas-munches-redesign' ).content );
	const inside = tree.filter( ( b ) => 'sgs/commerce-note' === b.name && SUMMARY === b.parent );
	assert.equal( inside.length, 1 );
	// WooCommerce's editor migrates, and so replaces the children of, only a summary with no totals block (deprecated.tsx::isEligible).
	assert.ok( tree.some( ( b ) => b.name === TOTALS && b.parent === SUMMARY ) );
	assert.ok( tree.every( ( b ) => ! ( 'sgs/commerce-note' === b.name && TOTALS === b.parent ) ) );
} );

test( 'control: a page already in the modern format is left as it is (no second totals block, no rewrite of the summary)', () => {
	const once = run( 'mamas-munches-redesign' ).content;
	const twice = run( 'mamas-munches-redesign', once );
	assert.equal( treeOf( twice.content ).filter( ( b ) => b.name === TOTALS ).length, 1 );
	assert.deepEqual( treeOf( twice.content ), treeOf( once ) );
} );

test( 'control: a summary holding only some of the rows wraps those and keeps the order; a summary with none gets no empty totals block', () => {
	const only = DEFAULT.replace( /<!-- wp:woocommerce\/checkout-order-summary-(fee|discount|shipping)-block -->[\s\S]*?<!-- \/wp:woocommerce\/checkout-order-summary-\1-block -->\s*/g, '' );
	assert.ok( ! only.includes( 'order-summary-fee-block' ) );
	const { plan } = checkoutPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	const some = treeOf( applyCheckoutPlan( only, plan ).content );
	assert.deepEqual( some.filter( ( b ) => b.parent === TOTALS ).map( ( b ) => b.name ), [ ROWS[ 0 ], ROWS[ 4 ] ] );
	const none = only.replace( /<!-- wp:woocommerce\/checkout-order-summary-(subtotal|taxes)-block -->[\s\S]*?<!-- \/wp:woocommerce\/checkout-order-summary-\1-block -->\s*/g, '' );
	const bare = treeOf( applyCheckoutPlan( none, plan ).content );
	assert.equal( bare.filter( ( b ) => b.name === TOTALS ).length, 0, 'no rows, no totals block' );
} );
