// lib/trial-page.mjs::adminSession: every admin page the trial session loads waits ADMIN_LOAD_MS, not Playwright's 30 s
// default, which a local copy under a full run's load exceeds (the Indus Solve died on it three times, 18 December).
import test from 'node:test';
import assert from 'node:assert/strict';
import { adminSession, ADMIN_LOAD_MS } from '../lib/trial-page.mjs';

// A fake browser context whose one page records each wait's timeout.
const fakeContext = ( waits ) => ( {
	newPage: async () => ( {
		goto: async ( url, opts = {} ) => waits.push( [ `goto ${ new URL( url ).pathname }`, opts.timeout ] ),
		fill: async () => {},
		click: async ( sel, opts = {} ) => waits.push( [ `click ${ sel }`, opts.timeout ] ),
		waitForURL: async ( re, opts = {} ) => waits.push( [ 'waitForURL', opts.timeout ] ),
		waitForFunction: async ( fn, arg, opts = {} ) => waits.push( [ 'waitForFunction', opts.timeout ] ),
		evaluate: async () => 'nonce',
		close: async () => {},
	} ),
} );

test( 'MUST FAIL: adminSession gives every admin page load, wait and the Log In click ADMIN_LOAD_MS (no Playwright 30 s default)', async () => {
	const waits = [];
	const saved = process.env.SGS_NO_SITE;
	delete process.env.SGS_NO_SITE;
	try {
		await adminSession( fakeContext( waits ), { WP_URL_K: 'http://127.0.0.1:1/', WP_USER_K: 'u', WP_PWD_K: 'p' }, 'K' );
	} finally {
		if ( undefined !== saved ) {
			process.env.SGS_NO_SITE = saved;
		}
	}
	assert.ok( ADMIN_LOAD_MS >= 60000, 'the admin load bound is at least the shared login helper\'s 60 s' );
	assert.deepEqual( waits.map( ( [ w ] ) => w ), [ 'goto /wp-login.php', 'waitForURL', 'click #wp-submit', 'goto /wp-admin/profile.php', 'waitForFunction' ] );
	for ( const [ what, ms ] of waits ) {
		assert.equal( ms, ADMIN_LOAD_MS, `${ what } waits ${ ms ?? 'the default 30000' } ms` );
	}
} );
