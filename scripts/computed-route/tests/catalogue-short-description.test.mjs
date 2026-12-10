// The catalogue step writing a route-made product's short description it lacks (EC-129; lib/site-build-catalogue.mjs::missing and its
// PHP): the product page binds the short description, and a product made before the catalogue carried one holds none, so every product
// would show the same text or none. The PHP half runs under php against the stand-in WooCommerce (tests/fixtures/catalogue/php-shop.mjs).
// Tests marked MUST FAIL fail without the code they name. Needs `php` on PATH.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';

const GRAIN = { id: 3, name: 'pa_grain', options: [ 20, 21 ], position: 1, visible: true, variation: true };
const withText = ( repo, catalogue, text ) => fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( { ...catalogue, products: [ { ...catalogue.products[ 0 ], shortDescription: text } ] }, null, 2 ) }\n` );

test( 'MUST FAIL: the catalogue step writes a route-made product\'s short description it lacks, and a fresh read plans none', () => {
	const { repo, catalogue } = setup();
	withText( repo, catalogue, 'Raw wildflower honey from our own hives.' );
	const s = shop( seed( { grain: GRAIN, extra: { meta: { _sgs_draft_product: 'jar', _sgs_rrp: '' } } } ) );
	const line = run( repo, s.runPhp, false ).out.find( ( l ) => /^ {2}complete jar:/.test( l ) );
	assert.match( line, /its short description/ );
	assert.equal( run( repo, s.runPhp, true ).code, 0 );
	assert.equal( s.state().posts[ 50 ].short, 'Raw wildflower honey from our own hives.' );
	assert.ok( ! run( repo, s.runPhp, false ).out.some( ( l ) => /its short description/.test( l ) ), 'a fresh read plans no description again' );
} );

test( 'negative controls: a description the product already has is kept, and a catalogue with none writes none', () => {
	const { repo, catalogue } = setup();
	withText( repo, catalogue, 'Raw wildflower honey from our own hives.' );
	const kept = shop( seed( { grain: GRAIN, extra: { short: 'Written by the shop owner', meta: { _sgs_draft_product: 'jar', _sgs_rrp: '' } } } ) );
	assert.ok( ! run( repo, kept.runPhp, false ).out.some( ( l ) => /its short description/.test( l ) ) );
	assert.equal( run( repo, kept.runPhp, true ).code, 0 );
	assert.equal( kept.state().posts[ 50 ].short, 'Written by the shop owner' );
	withText( repo, catalogue, null );
	const none = shop( seed( { grain: GRAIN, extra: { meta: { _sgs_draft_product: 'jar', _sgs_rrp: '' } } } ) );
	assert.ok( ! run( repo, none.runPhp, false ).out.some( ( l ) => /its short description/.test( l ) ) );
	assert.equal( run( repo, none.runPhp, true ).code, 0 );
	assert.ok( ! none.state().posts[ 50 ].short );
} );
