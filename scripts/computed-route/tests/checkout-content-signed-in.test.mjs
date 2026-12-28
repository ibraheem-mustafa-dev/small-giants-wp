// The draft's signed-in sentence under Contact becomes the checkout's `signedInLine`, with the customer's name and
// email as tokens and the words of its account link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { signedInLine } from '../lib/site-build-checkout-content.mjs';

const step = ( inner ) => `<form><section><h2>Contact</h2><input type="email"/>${ inner }</section></form>`;

test( 'an email token and no link', () => {
	assert.deepEqual( signedInLine( step( '<sc-if value="{{ signedIn }}"><p>Signed in as {{ form.email }}. This order will be saved.</p></sc-if>' ) ),
		{ signedInLine: 'Signed in as %s. This order will be saved.' } );
} );

test( 'a name token and an account link', () => {
	assert.deepEqual( signedInLine( step( '<sc-if value="{{ isLoggedIn }}"><p>Signed in as <b>{{ acctName }}</b></p><a href="#">My account</a></sc-if>' ) ),
		{ signedInLine: 'Signed in as {name}', signedInLinkLabel: 'My account' } );
} );

test( 'a signed-in branch outside the contact step writes nothing', () => {
	const tpl = ( '<header><sc-if value="{{ signedIn }}"><p>Hello {{ acctFirst }}</p></sc-if></header><section><input type="email"/></section>' );
	assert.deepEqual( signedInLine( tpl ), {} );
} );

test( 'an unknown hole is reported and nothing is written', () => {
	const gaps = [];
	assert.deepEqual( signedInLine( step( '<sc-if value="{{ signedIn }}"><p>You have {{ pointsTotal }} points</p></sc-if>' ), gaps ), {} );
	assert.equal( gaps.length, 1 );
} );
