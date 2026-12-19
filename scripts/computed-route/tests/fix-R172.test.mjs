// Fix card R172: the account piece (lib/template-piece-account.mjs::place, data/account-parts.json) writes only the signed-out prompt, the sign-in forms and three signed-in
// headings, so the signed-in panels the draft draws keep the block's stock words. One test per write the card names that has a setting and a draft text to assert, run on
// Mama's real saved account inputs (the same pass tests/template-piece-account.test.mjs runs): the Orders tab's heading ('Your orders', the draft's orders view h2) and the
// switch that shows the forgotten-password views in the sign-in page's layout (the account page's prompt goes to a sign-in page of its own). Reversible calls: the tests pin the outcome (the setting's value on the node) and not
// the map's group or key names; the hiddenEndpoints write is not here because accountMenuModes already writes it from live tab reads (tests/part-look-account-views.test.mjs)
// and needs a signed-in session to show; the D-18 parked half (bake-date banner, step icons, side-by-side layout, Subscriptions tab, delivery-method lines) is excluded.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { piecesPass } from '../lib/template-pieces-context.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );

const mamasAccount = () => {
	const client = 'mamas-munches-redesign';
	const b = path.join( REPO, 'sites', client, 'build' );
	const json = ( f ) => JSON.parse( fs.readFileSync( path.join( b, f ), 'utf8' ) );
	const got = piecesPass( { repo: REPO, client, entry: json( 'surfaces.json' )[ 'my-account' ], tree: json( 'skeleton/my-account.skeleton.json' ), inventory: json( 'skeleton/my-account.inventory.json' ) } );
	const find = ( t ) => t.flatMap( ( n ) => ( 'sgs/account' === n.name ? [ n ] : find( n.innerBlocks || [] ) ) );
	return find( got.tree )[ 0 ].attributes;
};

test( "MUST FAIL: Mama's account page writes the Orders tab's heading from the draft's orders view ('Your orders')", () => {
	assert.equal( mamasAccount().ordersTabHeading, 'Your orders', 'ordersTabHeading is not written, so the Orders tab keeps the stock heading' );
} );

test( "MUST FAIL: Mama's account page shows the forgotten-password views in the sign-in page's layout, as the sign-in draft draws them", () => {
	assert.equal( mamasAccount().lostPasswordOnSignInPage, true, 'the switch is not written, so the lost-password views keep WooCommerce\'s own page' );
	assert.equal( mamasAccount().headerLostTitle, undefined, 'the band above the form says "Reset your password"; the block\'s own heading is read from the form\'s view' );
} );
