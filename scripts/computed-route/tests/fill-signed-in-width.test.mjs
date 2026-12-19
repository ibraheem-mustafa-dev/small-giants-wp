// A shop whose account page is wider than its sign-in page (lib/fill-signed-in-width.mjs): Eye Care draws sign-in at 1100px and the
// account at 1200px on one page, and the clone held both at 1100px, so an order's three boxes stacked.
// Run: node --test tests/fill-signed-in-width.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { signedInWidthWrites } from '../lib/fill-signed-in-width.mjs';

const box = ( part, w ) => ( { [ part ]: { 1440: [ { box: { w } } ] } } );
const run = ( { inside = box( 'headerRule', 1096 ), outside = box( 'authPair', 996 ), cap = '1100px', name = 'sgs/account' } = {} ) => {
	const flat = [ { name: 'sgs/container', attributes: { maxWidth: { desktop: '1600px' } } }, { name: 'sgs/container', attributes: cap ? { maxWidth: { desktop: cap } } : {} }, { name, attributes: {} } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: index ? index - 1 : null, targets: [] } ) );
	return { ...signedInWidthWrites( { signedIn: inside, signedOut: outside, nodes, flat, refOf: ( n ) => flat.indexOf( n ) } ), flat };
};

test( 'the nearest capped container takes the signed-in width while the account menu is on the page', () => {
	const r = run();
	assert.match( r.flat[ 1 ].attributes.sgsCustomCss, /:has\(nav\.woocommerce-MyAccount-navigation\) \{ max-width: 1200px; \}/ );
	assert.equal( r.flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.deepEqual( [ r.gaps.length, r.gaps[ 0 ].node ], [ 1, 1 ] );
	assert.equal( r.flat[ 1 ].attributes.maxWidth.desktop, '1100px' );
} );

test( 'a container with no cap is passed over for the one above it', () => {
	assert.match( run( { cap: null } ).flat[ 0 ].attributes.sgsCustomCss, /max-width: 1700px/ );
} );

test( 'one width, a narrower account, a missing read or no account block write nothing', () => {
	for ( const over of [ { inside: box( 'headerRule', 996.5 ) }, { inside: box( 'headerRule', 900 ) }, { inside: null }, { outside: null }, { name: 'sgs/form' } ] ) {
		assert.deepEqual( run( over ).writes, [] );
	}
} );
