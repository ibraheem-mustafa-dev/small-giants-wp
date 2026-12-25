// A checkout draft's eyebrow and page heading, drawn at the top of its form column, sit in the Checkout block's own form
// column (lib/template-piece-woo-content.mjs::place), so the order summary starts level with them and not under them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { place } from '../lib/template-piece-woo-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const CLIENT = 'mamas-munches-redesign';
const inventory = JSON.parse( fs.readFileSync( path.join( REPO, 'sites', CLIENT, 'build', 'skeleton', 'template-checkout.inventory.json' ), 'utf8' ) );
const region = 'Root/17#0';
const block = () => ( { name: 'woocommerce/checkout', attributes: {}, draftStandsFor: { tpl: region } } );
const run = ( tree, role = 'checkout' ) => place( { key: role, tree, commerce: { role }, repo: REPO, client: CLIENT, inventory }, { id: 'content' } ).tree;
const all = ( tree ) => ( tree || [] ).flatMap( ( n ) => [ n, ...all( n.innerBlocks ) ] );
const column = ( tree ) => all( tree ).find( ( n ) => 'woocommerce/checkout-fields-block' === n.name ).innerBlocks;
const at = ( name, tpl ) => ( { name, attributes: {}, draftRef: { tpl } } );

test( 'MUST FAIL: the draft\'s eyebrow and heading at the head of its form column go to the top of the Checkout form column, in their order', () => {
	const inside = inventory.elements.filter( ( e ) => [ 'Root/33#0', 'Root/34#0' ].includes( e.key ) );
	assert.equal( inside.length, 2 );
	const out = run( [ { name: 'sgs/container', attributes: {}, innerBlocks: [ at( 'sgs/text', 'Root/33#0' ), at( 'sgs/heading', 'Root/34#0' ), block() ] } ] );
	assert.deepEqual( out[ 0 ].innerBlocks.map( ( n ) => n.name ), [ 'woocommerce/checkout' ], 'nothing is left above the block' );
	assert.deepEqual( column( out ).slice( 0, 2 ).map( ( n ) => n.draftRef?.tpl ), [ 'Root/33#0', 'Root/34#0' ] );
	assert.ok( column( out ).length > 2, 'WooCommerce\'s own steps follow' );
} );

test( 'negative control: a block the draft draws outside the region stays above the Checkout block, and so does anything before it', () => {
	const outside = inventory.elements.find( ( e ) => 'Root/17#0' !== e.key && ! inventory.elements.some( ( x ) => x.key === e.parentKey && 'Root/17#0' === x.key ) && e.depth < 3 );
	const out = run( [ at( 'sgs/text', 'Root/33#0' ), at( 'sgs/heading', outside.key ), block() ] );
	assert.deepEqual( out.map( ( n ) => n.name ), [ 'sgs/text', 'sgs/heading', 'woocommerce/checkout' ] );
} );
