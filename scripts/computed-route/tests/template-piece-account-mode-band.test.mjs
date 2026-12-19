// The sign-in page's band, worded per view (lib/template-piece-account-mode-band.mjs): which mode is which view is told by the panel it shows
// and by what the request form's submit sets; each band text with more than one wording becomes one node per wording, each with its Show-to
// rule. Planted drafts, one fact changed at a time; the framework database is read only for the setting that holds the rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { openDb } from '../lib/db.mjs';
import { logicOf } from '../lib/template-piece-account-logic.mjs';
import { applyModeBand, modeBandPlan, rulesFor, viewModes } from '../lib/template-piece-account-mode-band.mjs';
import { templateTree } from '../lib/template-piece-account-read.mjs';
import { SUPPORT_FILE, supportedAttributesOf } from '../lib/template-piece-order-plugin.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';

const TOKENS = { currentPassword: 'current-password', newPassword: 'new-password', identity: [ 'email', 'username' ], givenName: 'given-name', familyName: 'family-name', address: [ 'address-line1' ] };
const db = openDb();
const supported = supportedAttributesOf( fs.readFileSync( SUPPORT_FILE, 'utf8' ) );
const panel = ( flag, inner ) => `<sc-if value="{{ ${ flag } }}">${ inner }</sc-if>`;
const PW = ( token ) => `<label>P<input type="password" autocomplete="${ token }"></label>`;

// Modes named so that no name tells the view: a = sign in, b = create account, c = the request, d = the link sent, e = the new password, f = saved.
const draft = ( { table = "{ a: [ 'hello', 'Sign in' ], b: [ 'hello', 'Join' ], c: [ 'oops', 'Reset' ], d: [ 'oops', 'Reset' ], e: [ 'oops', 'Reset' ], f: [ 'done', 'Sorted' ] }[mode]", secondAsk = false, sets = "{ mode: 'd' }" } = {} ) => `<!DOCTYPE html><html><body><x-dc><main><section><div>{{ over }}</div><h1>{{ head }}</h1></section>
${ panel( 'isA', `<form><label>E<input type="email" autocomplete="email"></label>${ PW( 'current-password' ) }</form>` ) }
${ panel( 'isB', `<form><label>N<input autocomplete="given-name"></label><label>E<input type="email" autocomplete="email"></label>${ PW( 'new-password' ) }</form>` ) }
${ panel( 'isC', '<form onSubmit="{{ ask }}"><label>E<input type="email" autocomplete="email"></label></form>' ) }
${ panel( 'isD', secondAsk ? '<form><label>E<input type="email" autocomplete="email"></label></form>' : '<p>Sent</p>' ) }
${ panel( 'isE', `<form>${ PW( 'new-password' ) }${ PW( 'new-password' ) }</form>` ) }</main></x-dc><script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { const S = this.state, mode = S.mode; const copy = ${ table }; return { over: copy[0], head: copy[1], isA: mode === 'a', isB: mode === 'b', isC: mode === 'c', isD: mode === 'd', isE: mode === 'e', ask: () => this.setState( ${ sets } ) }; } }</script></body></html>`;
const ELS = [ { key: 'Root/2#0', srcOwnText: '{{ over }}', words: 'hello' }, { key: 'Root/3#0', srcOwnText: '{{ head }}', words: 'Sign in' }, { key: 'Root/4#0', srcOwnText: 'Plain', words: 'Plain' } ];
const read = ( options ) => {
	const source = draft( options );
	return { root: templateTree( parseTemplate( source ) ), idx: logicOf( source ) };
};
const planOf = ( options, els = ELS ) => modeBandPlan( { els, tokens: TOKENS, ...read( options ) } );

test( 'MUST FAIL: each mode is told by the panel it shows and by what the request form sets, never by its name', () => {
	const { root, idx } = read();
	assert.deepEqual( viewModes( root, idx, TOKENS ), { signin: 'a', register: 'b', request: 'c', sent: 'd', reset: 'e' } );
} );

test( 'negative controls: two forms that ask for an address name no request view, and a submit that sets no mode names no sent view', () => {
	const two = read( { secondAsk: true } );
	assert.deepEqual( viewModes( two.root, two.idx, TOKENS ), { signin: 'a', register: 'b', reset: 'e' } );
	const none = read( { sets: '{ busy: true }' } );
	assert.equal( viewModes( none.root, none.idx, TOKENS ).sent, undefined );
} );

test( 'the rules that cover a set of views: the whole pair or the whole lost group is one rule', () => {
	const all = [ 'signin', 'register', 'request', 'sent', 'reset' ];
	assert.deepEqual( rulesFor( [ 'signin', 'register' ], all ), [ 'account-sign-in' ] );
	assert.deepEqual( rulesFor( [ 'signin' ], all ), [ 'account-tab-sign-in' ] );
	assert.deepEqual( rulesFor( [ 'request', 'sent', 'reset' ], all ), [ 'account-lost' ] );
	assert.deepEqual( rulesFor( [ 'request', 'reset' ], all ), [ 'account-lost-request', 'account-lost-reset' ] );
	assert.deepEqual( rulesFor( [ 'signin' ], [ 'signin', 'request' ] ), [ 'account-sign-in' ], 'a draft with no create-account form has one sign-in view' );
} );

test( 'MUST FAIL: each band text gets its wordings with the views each stands on; the mode the site has no view for is noted', () => {
	const { plan, notes } = planOf();
	assert.deepEqual( plan, [
		{ tpl: 'Root/2#0', shown: [ { words: 'hello', rules: [ 'account-sign-in' ] }, { words: 'oops', rules: [ 'account-lost' ] } ] },
		{ tpl: 'Root/3#0', shown: [ { words: 'Sign in', rules: [ 'account-tab-sign-in' ] }, { words: 'Join', rules: [ 'account-tab-register' ] }, { words: 'Reset', rules: [ 'account-lost' ] } ] },
	] );
	assert.deepEqual( notes.map( ( n ) => /"(done|Sorted)" in a view the site does not have/.exec( n )?.[ 1 ] ), [ 'done', 'Sorted' ] );
} );

test( 'a text with one wording everywhere, plain words, or words that are not the opening view\'s is left alone', () => {
	const same = "{ a: [ 'hello', 'Sign in' ], b: [ 'hello', 'Sign in' ], c: [ 'hello', 'Sign in' ], d: [ 'hello', 'Sign in' ], e: [ 'hello', 'Sign in' ] }[mode]";
	assert.deepEqual( planOf( { table: same } ), { plan: [], notes: [] } );
	assert.deepEqual( planOf( {}, [ ELS[ 2 ] ] ).plan, [] );
	assert.deepEqual( planOf( {}, [ { ...ELS[ 1 ], words: 'Something else' } ] ).plan, [] );
} );

test( 'MUST FAIL: the tree gets one node per wording beside the first, each with its rule, and the rest of the tree is untouched', () => {
	const leaf = ( tpl, name, attributes ) => ( { name, attributes, draftRef: { tpl }, innerBlocks: [] } );
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ leaf( 'Root/2#0', 'sgs/text', { text: 'hello' } ), leaf( 'Root/3#0', 'sgs/heading', { content: 'Sign in' } ), leaf( 'Root/9#0', 'sgs/text', { text: 'kept' } ) ] } ];
	const { placed, notes } = applyModeBand( { tree, plan: planOf().plan, db, supported } );
	assert.deepEqual( notes, [] );
	assert.equal( placed.length, 5 );
	const shown = tree[ 0 ].innerBlocks.map( ( n ) => [ n.name, Object.values( n.attributes ).join( ' / ' ) ] );
	assert.deepEqual( shown, [
		[ 'sgs/text', 'hello / account-sign-in' ], [ 'sgs/text', 'oops / account-lost' ],
		[ 'sgs/heading', 'Sign in / account-tab-sign-in' ], [ 'sgs/heading', 'Join / account-tab-register' ], [ 'sgs/heading', 'Reset / account-lost' ],
		[ 'sgs/text', 'kept' ],
	] );
} );

test( 'negative control: a block with no Show-to setting keeps the sign-in view\'s words and says so', () => {
	const tree = [ { name: 'sgs/not-a-block', attributes: { text: 'hello' }, draftRef: { tpl: 'Root/2#0' } } ];
	const { placed, notes } = applyModeBand( { tree, plan: planOf().plan, db, supported } );
	assert.deepEqual( placed, [] );
	assert.equal( tree.length, 1 );
	assert.match( notes[ 0 ], /keeps the sign-in view's words on every view/ );
} );
