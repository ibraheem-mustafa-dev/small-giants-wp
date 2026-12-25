// R141: the checkout content step orders the delivery options and the address blocks as the draft's step does, by the first
// choice and the first field in document order (lib/site-build-checkout-content.mjs::checkoutDraft blocksFor + applyCheckoutPlan).
// Eye Care's Delivery step (Root/770#0) draws its choices (button Root/774#0) before its first field (Root/786#0); Mama's Delivery step
// (Root/85#0) draws its field first. Real saved drafts, planned against WooCommerce's default checkout content. Clone side unverified.
// Eye Care's two cards are a Ship / Collect toggle, which WooCommerce already draws first; the move is tested on the same step drawn
// as a plain list of options (its second card worded as no collection).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WC, checkoutDraft, checkoutPlanFor, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { blocksOf, parseContent } from '../lib/checkout-content-markup.mjs';
import { applyCheckoutPlan } from './woo-content-text-helper.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'checkout-content', 'wc-default-checkout.html' ), 'utf8' );
// Eye Care's plan with its delivery step drawn as a list of options.
const listPlan = () => {
	const a = readCheckoutArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	for ( const e of inventory.elements ) {
		for ( const k of [ 'words', 'allText', 'srcOwnText' ] ) {
			e[ k ] && ( e[ k ] = e[ k ].replace( 'Collect in Birmingham', 'Same day in Birmingham' ) );
		}
		e.snippet && ( e.snippet = e.snippet.replace( 'Collect in Birmingham', 'Same day in Birmingham' ) );
	}
	return planCheckoutContent( checkoutDraft( { inventory, source: a.source.replace( 'Collect in Birmingham', 'Same day in Birmingham' ), link: () => null } ) );
};
const planFor = ( client ) => ( 'list' === client ? listPlan() : checkoutPlanFor( { repo: REPO, client } ).plan );
const inFields = ( client ) => {
	const plan = planFor( client );
	const r = applyCheckoutPlan( DEFAULT, plan );
	return blocksOf( parseContent( r.content ) ).filter( ( x ) => x.parent.name === WC.fields ).map( ( x ) => x.block.name );
};

test( 'Eye Care: the toggle carries the step heading and stays above the address', () => {
	const names = inFields( 'eye-care-ward-end' );
	assert.ok( names.indexOf( WC.toggle ) < names.indexOf( WC.address ), names.join( ' > ' ) );
	const sets = planFor( 'eye-care-ward-end' ).sets;
	assert.ok( sets.find( ( s ) => s.block === WC.toggle && s.attrs.title ), 'the toggle carries the step heading' );
	assert.equal( sets.find( ( s ) => s.block === WC.address )?.attrs.title, '' );
} );

test( 'a list of options drawn before the fields comes before the shipping address', () => {
	const names = inFields( 'list' );
	assert.ok( names.indexOf( WC.methods ) < names.indexOf( WC.address ), `the delivery options sit after the address (order: ${ names.map( ( n ) => n.replace( 'woocommerce/checkout-', '' ) ).join( ' > ' ) })` );
} );

test( 'negative control: Mama\'s draws its field before its choices, so the address stays first', () => {
	const names = inFields( 'mamas-munches-redesign' );
	assert.ok( names.indexOf( WC.address ) < names.indexOf( WC.methods ), names.join( ' > ' ) );
} );

test( 'Eye Care: the billing address stays right after the shipping address, and the step heading goes to the delivery options it now opens with', () => {
	const names = inFields( 'list' );
	assert.equal( names.indexOf( WC.billing ), names.indexOf( WC.address ) + 1, names.join( ' > ' ) );
	const plan = listPlan();
	const title = ( block ) => plan.sets.find( ( s ) => s.block === block )?.attrs.title;
	assert.ok( title( WC.methods ), 'the options carry the step heading' );
	assert.equal( title( WC.address ), '', 'the address block carries none' );
} );

test( 'negative control: Mama\'s plan moves nothing and its address block carries the step heading', () => {
	const { plan } = checkoutPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	assert.deepEqual( ( plan.moves || [] ).filter( ( m ) => [ WC.address, WC.billing ].includes( m.block ) ), [] );
	assert.ok( plan.sets.find( ( s ) => s.block === WC.address )?.attrs.title );
} );

test( 'a page whose options were moved on the site after the first run keeps them where they are', () => {
	const plan = listPlan();
	const first = applyCheckoutPlan( DEFAULT, plan );
	const again = applyCheckoutPlan( first.content, plan, { firstRun: false } );
	const names = blocksOf( parseContent( again.content ) ).filter( ( x ) => x.parent.name === WC.fields ).map( ( x ) => x.block.name );
	assert.ok( names.indexOf( WC.methods ) < names.indexOf( WC.address ) );
} );
