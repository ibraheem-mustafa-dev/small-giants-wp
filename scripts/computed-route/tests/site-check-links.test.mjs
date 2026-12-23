// The internal-link check (lib/site-check-links.mjs): which addresses are requested, and that a redirect fails although the
// page it leads to exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkTargets, linkItems } from '../lib/site-check-links.mjs';
import { CHECKS, parseOnly, checkRecord } from '../lib/site-check-report.mjs';

const BASE = 'http://site.test';
const link = ( raw, href = raw.startsWith( '/' ) ? BASE + raw : raw ) => ( { raw, href } );

test( 'each internal address is requested once, without its fragment, naming every page that carries it', () => {
	const pages = [
		{ key: 'page:home', links: [ link( '/our-story/#team' ), link( '#top', `${ BASE }/#top` ), link( 'https://other.test/a' ), link( 'mailto:a@b.test' ), link( '/?add-to-cart=4' ), link( '/wp-login.php?action=logout' ), link( '/my-account/customer-logout/' ) ] },
		{ key: 'page:about', links: [ link( '/our-story/' ) ] },
	];
	assert.deepEqual( linkTargets( pages, BASE ), [ { url: `${ BASE }/our-story/`, pages: [ 'page:home', 'page:about' ] } ] );
} );

test( 'a redirect fails, 200 passes, a missing page fails', () => {
	const items = linkItems( [
		{ url: `${ BASE }/our-story/`, pages: [ 'page:home' ], status: 301, location: '/about/our-story/' },
		{ url: `${ BASE }/about/our-story/`, pages: [ 'page:home' ], status: 200 },
		{ url: `${ BASE }/gone/`, pages: [ 'page:home' ], status: 404 },
	], { base: BASE } );
	assert.deepEqual( items.map( ( i ) => i.status ), [ 'fail', 'pass', 'fail' ] );
	assert.match( items[ 0 ].error, /redirects \(301\) to http:\/\/site\.test\/about\/our-story\// );
	assert.equal( checkRecord( 'links', items ).status, 'fail' );
} );

test( 'only the checkout sent to the basket is an expected redirect', () => {
	const at = { base: BASE, cart: `${ BASE }/cart/`, checkout: `${ BASE }/checkout/` };
	const one = ( url, location ) => linkItems( [ { url: BASE + url, pages: [ 'page:cart' ], status: 302, location } ], at )[ 0 ].status;
	assert.equal( one( '/checkout/', '/cart/' ), 'n-a' );
	assert.equal( one( '/checkout/', '/shop/' ), 'fail' );
	assert.equal( one( '/basket-old/', '/cart/' ), 'fail' );
} );

test( 'links is a check --only can name', () => {
	assert.ok( CHECKS.some( ( c ) => 'links' === c.id ) );
	assert.deepEqual( parseOnly( 'links' ), { ids: [ 'links' ] } );
} );
