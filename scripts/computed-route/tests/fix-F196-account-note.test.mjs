// The line the draft draws under the create-account tick box's title is `sgsCheckoutStrings.createAccountNote`: the next
// worded element of the tick label that sits on a line of its own.
// Run: node tools/run-tests.mjs tests/fix-F196-account-note.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

function strings( client, tweak = null ) {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	tweak?.( inventory );
	return checkoutDraft( { inventory, source: a.source, link: () => null } ).strings;
}
const lineOf = ( inventory, start ) => inventory.elements.find( ( e ) => String( e.words ?? '' ).startsWith( start ) );

test( 'MUST FAIL: a line nested inside the title is the note, and the title keeps its own words', () => {
	const s = strings( 'eye-care-ward-end' );
	assert.equal( s.createAccountNote, 'Optional. Follow this order and keep your addresses and saved frames for next time.' );
	assert.equal( s.createAccountLabel, 'Create an account' );
} );

test( 'MUST FAIL: a line beside the title is the note', () => {
	const s = strings( 'mamas-munches-redesign' );
	assert.equal( s.createAccountNote, 'See your bake dates and manage subscriptions online.' );
	assert.equal( s.createAccountLabel, 'Create an account (optional)' );
} );

test( 'control: a second element inside the title\'s own line is not a note', () => {
	const s = strings( 'eye-care-ward-end', ( inventory ) => {
		lineOf( inventory, 'Optional. Follow this order' ).display = 'inline';
	} );
	assert.equal( 'createAccountNote' in s, false );
} );
