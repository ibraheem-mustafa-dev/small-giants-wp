// The checkout's town and new-password fields take the draft's words: by autocomplete, else by name, label or placeholder, and for a
// password box the template shows only once the account box is ticked, from the template.
// Run: node tools/run-tests.mjs tests/fix-F223-city-password-words.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

function strings( client, tweak = null ) {
	const a = readCheckoutArtefacts( { repo: REPO, client } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	let source = a.source;
	tweak && ( source = tweak( inventory, source ) ?? source );
	return checkoutDraft( { inventory, source, link: () => null } ).strings;
}

test( 'MUST FAIL: a town field with no autocomplete is read by its placeholder, and the hidden password box from the template', () => {
	const s = strings( 'eye-care-ward-end' );
	assert.equal( s.cityLabel, 'Town or city' );
	assert.equal( s.newPasswordLabel, 'Choose a password (8 characters or more)' );
} );

test( 'MUST FAIL: a labelled password box gives its label, not its placeholder', () => {
	const s = strings( 'mamas-munches-redesign' );
	assert.equal( s.cityLabel, 'Town or city' );
	assert.equal( s.newPasswordLabel, 'Choose a password' );
} );

test( 'control: a draft whose account box shows no password box writes no password words', () => {
	const s = strings( 'eye-care-ward-end', ( inventory, source ) => source.replace( /autoComplete="new-password"/g, 'autoComplete="current-password"' ) );
	assert.equal( 'newPasswordLabel' in s, false );
} );

test( 'a box asking for a city by its name alone is the town field; a postcode box is not', () => {
	const s = strings( 'eye-care-ward-end', ( inventory ) => {
		for ( const e of inventory.elements ) {
			e.snippet = e.snippet?.replace( 'placeholder="Town or city"', 'name="city" placeholder="Where to"' );
		}
	} );
	assert.equal( s.cityLabel, 'Where to' );
} );
