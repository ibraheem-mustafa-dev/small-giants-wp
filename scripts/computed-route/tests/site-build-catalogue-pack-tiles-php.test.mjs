// Spec 48 FR-48-92, Spec 27 FR-27-PS1: a pack tile's words come from the draft's pack option (lib/catalogue-options.mjs reads its
// badge and its line under the price, an amount with words after it) and the catalogue step writes them on the pack term the buy
// box's tile reads (`_sgs_term_badge`, `_sgs_term_description`; lib/site-build-catalogue-php.mjs, planned by
// lib/site-build-catalogue-picks.mjs::packTileLacks). The step's read and write PHP run under php against a stand-in WooCommerce
// (tests/fixtures/catalogue/wc-stub.php). MUST FAIL before the write: the tiles showed no badge and no each-line, which a
// hand-written per-client script wrote. Negative controls: a term's own word is kept, another author's product is not written,
// and a price, a non-pack choice or a draft with no line reads no line.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';
import { packTileLacks } from '../lib/site-build-catalogue-picks.mjs';

const EACH = ( dir ) => {
	const f = path.join( dir, 'data.js' );
	fs.writeFileSync( f, fs.readFileSync( f, 'utf8' ).replace( "{ n: 6, price: 4, tag: '' }", "{ n: 6, price: 4, tag: '', was: '£5', each: '£0.67 each' }" ).replace( "add: 1 }", "add: 1, say: '£1 extra' }" ).replace( "{ n: 12, price: 7.5, tag: 'Popular' }", "{ n: 12, price: 7.5, tag: 'Popular', each: '£0.63 each' }" ) );
};
// A term's tile words (the step also writes the Google variesBy axis on every product's terms, which is not this test's).
const meta = ( st, id ) => Object.fromEntries( Object.entries( st.terms[ id ].meta ).filter( ( [ k ] ) => '_sgs_variesby_value' !== k ) );

test( 'MUST FAIL: a route-made product\'s pack terms gain the draft\'s badge and each-line; a fresh read plans nothing and a second apply writes nothing', () => {
	const { repo, catalogue } = setup( { edit: EACH } );
	const pack = catalogue.products[ 0 ].attributes.find( ( a ) => a.packSize );
	assert.deepEqual( pack.options.map( ( o ) => [ o.term, o.badge, o.note ] ), [ [ '6', null, '£0.67 each' ], [ '12', 'Popular', '£0.63 each' ] ] );
	assert.ok( catalogue.products[ 0 ].attributes.filter( ( a ) => ! a.packSize ).every( ( a ) => a.options.every( ( o ) => ! ( 'note' in o ) ) ), 'a choice that is no pack carries no line' );
	const s = shop( seed() );
	const dry = run( repo, s.runPhp, false ).out.find( ( l ) => /^ {2}complete jar:/.test( l ) );
	assert.match( dry, /the description £0\.67 each of its 6 pack tile, the badge Popular, description £0\.63 each of its 12 pack tile/ );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );
	const st = s.state();
	assert.deepEqual( [ meta( st, 10 ), meta( st, 11 ) ], [ { _sgs_term_description: '£0.67 each' }, { _sgs_term_badge: 'Popular', _sgs_term_description: '£0.63 each' } ] );
	const again = shop( st );
	const second = run( repo, again.runPhp, true );
	assert.equal( second.code, 0 );
	assert.ok( ! second.out.some( ( l ) => /pack term|pack tile/.test( l ) ), 'settled tiles report nothing' );
	assert.equal( JSON.stringify( again.state().terms ), JSON.stringify( st.terms ) );
} );

test( 'negative control: a pack term\'s own badge is kept and not planned, and its missing line is still written', () => {
	const { repo } = setup( { edit: EACH } );
	const base = seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_rrp: '', _sgs_pack_size_axis: 'pa_pack-size' } } } );
	base.terms[ 11 ].meta = { _sgs_term_badge: 'Staff pick' };
	const s = shop( base );
	const dry = run( repo, s.runPhp, false ).out.find( ( l ) => /^ {2}complete jar:/.test( l ) );
	assert.doesNotMatch( dry, /badge Popular/ );
	assert.match( dry, /the description £0\.63 each of its 12 pack tile/ );
	assert.equal( run( repo, s.runPhp, true ).code, 0 );
	assert.deepEqual( meta( s.state(), 11 ), { _sgs_term_badge: 'Staff pick', _sgs_term_description: '£0.63 each' } );
} );

test( 'negative control: a product the route did not make leaves its pack terms as they are', () => {
	const { repo } = setup( { edit: EACH } );
	const s = shop( seed( { sku: 'HAND-MADE' } ) );
	run( repo, s.runPhp, true );
	const st = s.state();
	assert.deepEqual( [ meta( st, 10 ), meta( st, 11 ) ], [ {}, {} ] );
} );

test( 'negative control: a draft whose pack options hold no line plans only the badge, and a read from before the tiles were gathered compares nothing', () => {
	const { catalogue } = setup();
	const p = catalogue.products[ 0 ];
	assert.ok( p.attributes.find( ( a ) => a.packSize ).options.every( ( o ) => ! ( 'note' in o ) ) );
	assert.deepEqual( packTileLacks( p, { packTerms: {} } ), [ 'the badge Popular of its 12 pack tile' ] );
	assert.deepEqual( packTileLacks( p, { packTerms: { 12: { badge: 'Popular', description: '' } } } ), [] );
	assert.deepEqual( packTileLacks( p, {} ), [], 'no packTerms key: a read from before the tiles' );
	assert.deepEqual( packTileLacks( { ...p, attributes: p.attributes.filter( ( a ) => ! a.packSize ) }, { packTerms: {} } ), [], 'a product with no pack' );
} );
