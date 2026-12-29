// An agreed difference covers its own pages, block and part, never the same property somewhere else (lib/divergences.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { blockClass, divergenceFor, loadDivergences } from '../lib/divergences.mjs';
import { traceRef } from '../lib/ref-trace.mjs';

const at = { state: 'opening', width: 1440 };
const entry = ( o ) => ( { id: 'X', node: '*', state: '*', property: 'gap', expected: { rule: 'bean-choice' }, ...o } );
const covers = ( e, row ) => !! divergenceFor( [ e ], at, { key: 'gap', path: '', ref: 'cr-ref-1', block: null, ...row } );

test( 'MUST FAIL: an entry naming a block covers no other block, and none when the row names no block', () => {
	const e = entry( { block: 'sgs/price-range', property: '*' } );
	assert.equal( covers( e, { block: 'sgs-price-range' } ), true );
	assert.equal( covers( e, { block: 'sgs-container' } ), false );
	assert.equal( covers( e, {} ), false );
	assert.equal( covers( entry( { property: '*' } ), { block: 'sgs-container' } ), true, 'an entry that names no block is about every block' );
} );

test( 'MUST FAIL: inside its block an entry covers its part alone, the own box when it names none, and everything for *', () => {
	const row = { block: 'sgs-gift-order', path: '.sgs-gift-order__switch:nth-of-type(2)' };
	assert.equal( covers( entry( { block: 'sgs/gift-order', part: 'switch' } ), row ), true );
	assert.equal( covers( entry( { block: 'sgs/gift-order', part: 'note' } ), row ), false );
	assert.equal( covers( entry( { block: 'sgs/gift-order' } ), row ), false );
	assert.equal( covers( entry( { block: 'sgs/gift-order', part: '*' } ), row ), true );
	// A row that states its slot is judged on the slot.
	assert.equal( covers( entry( { block: 'sgs/gift-order', part: 'switch' } ), { block: 'sgs-gift-order', part: 'switch text' } ), true );
	assert.equal( covers( entry( { block: 'sgs/gift-order', part: 'switch' } ), { block: 'sgs-gift-order', part: '' } ), false );
} );

test( 'a part whose class has another name is found by the class the entry states, also inside another block\'s ref', () => {
	const e = entry( { block: 'woocommerce/product-filter-chips', part: 'chip-list', on: 'sgs-filter-look' } );
	assert.equal( covers( e, { block: 'wp-block-woocommerce-product-filter-taxonomy', path: 'div > .sgs-filter-look' } ), true );
	assert.equal( covers( e, { block: 'wp-block-woocommerce-product-filter-taxonomy', path: 'div' } ), false );
} );

test( 'MUST FAIL: an entry is read only on the surfaces it names', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'div-' ) );
	fs.writeFileSync( path.join( dir, 'd.json' ), JSON.stringify( [ entry( { id: 'A', surfaces: [ 'shop' ] } ), entry( { id: 'B' } ) ] ) );
	const ids = ( name ) => loadDivergences( path.join( dir, 'c.mjs' ), { name, divergences: './d.json' } ).map( ( e ) => e.id );
	assert.deepEqual( [ ids( 'shop' ), ids( 'home' ) ], [ [ 'A', 'B' ], [ 'B' ] ] );
	fs.rmSync( dir, { recursive: true } );
} );

test( 'MUST FAIL: a row names its block, never the block\'s Custom CSS id, and a WooCommerce block by WordPress\'s class', () => {
	assert.deepEqual( [ blockClass( 'sgs/hero' ), blockClass( 'woocommerce/cart' ) ], [ 'sgs-hero', 'wp-block-woocommerce-cart' ] );
	const el = ( ...classList ) => ( { classList, tagName: 'DIV', parentElement: null, contains: () => false } );
	globalThis.document = { documentElement: null };
	const named = ( ...c ) => traceRef( el( ...c ), null, 'cr-ref-', '() => ""' ).block;
	assert.equal( named( 'sgs-c-cddeaf6e5b2d', 'sgs-whatsapp-cta', 'cr-ref-home-84' ), 'sgs-whatsapp-cta' );
	assert.equal( named( 'cr-ref-shop-12', 'wp-block-woocommerce-cart' ), 'wp-block-woocommerce-cart' );
} );
