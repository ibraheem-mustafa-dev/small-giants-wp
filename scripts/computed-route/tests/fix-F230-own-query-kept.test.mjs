// A draft link's own query names (the ones the draft's page reads) stay on the site address, so two links to one page
// stay two addresses. The names WordPress and WooCommerce read themselves are dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkContext, resolveDraftLink } from '../lib/draft-link.mjs';

const page = ( route, slug ) => ( { route, slug, postType: 'page', template: 'page' } );
const CTX = linkContext( { rows: [ page( 'Account.dc.html', 'my-account' ), page( 'Journal.dc.html', 'journal' ) ], routing: { adapter: 'files', links: [] } } );
const href = ( h ) => resolveDraftLink( h, CTX );

test( 'a name the draft\'s page reads stays, before any fragment', () => {
	assert.equal( href( 'Account.dc.html?sub=1' ).value, '/my-account/?sub=1' );
	assert.equal( href( 'Journal.dc.html?topic=care#latest' ).value, '/journal/?topic=care#latest' );
} );

test( 'a name the platform reads is dropped and named (the opposite case)', () => {
	const r = href( 'Journal.dc.html?page=2' );
	assert.equal( r.value, '/journal/' );
	assert.equal( r.dropped, '?page=2' );
} );

test( 'of a mixed query only the platform names are dropped', () => {
	const r = href( 'Journal.dc.html?orderby=price&gift=yes&filter_colour=red' );
	assert.equal( r.value, '/journal/?gift=yes' );
	assert.equal( r.dropped, '?orderby=price&filter_colour=red' );
} );
