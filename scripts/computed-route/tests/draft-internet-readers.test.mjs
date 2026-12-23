// Every reader of the header comparison takes the draft's internet files (its React runtime, fonts, photos) from this
// computer's copy (lib/draft-internet.mjs), as Fill's reads do, so a read neither waits on the network nor fails with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERNET_HOSTS } from '../lib/draft-internet.mjs';
import { readPage } from '../lib/ledger-page.mjs';
import { readEntrances } from '../lib/ledger-motion.mjs';

// A browser that records which context routes are installed before the first page is opened, and opens none.
function fake() {
	const routed = [];
	const stop = () => Promise.reject( new Error( 'no page' ) );
	const context = { route: async ( hosts ) => routed.push( hosts ), newPage: stop, close: async () => {} };
	return { routed, newContext: async () => context };
}

for ( const [ name, read ] of [
	[ 'the ledger\'s page read', ( browser, side ) => readPage( browser, 'http://127.0.0.1:1/', 375, [], { side } ) ],
	[ 'the ledger\'s entrance read', ( browser, side ) => readEntrances( browser, 'http://127.0.0.1:1/', 375, { side, cfg: {} } ) ],
] ) {
	test( `MUST FAIL before the fix: ${ name } of a draft serves its internet files from the kept copy`, async () => {
		const browser = fake();
		await read( browser, 'draft' ).catch( () => {} );
		assert.deepEqual( browser.routed, [ INTERNET_HOSTS ] );
	} );

	test( `${ name } of a clone routes nothing`, async () => {
		const browser = fake();
		await read( browser, 'live' ).catch( () => {} );
		assert.deepEqual( browser.routed, [] );
	} );
}
