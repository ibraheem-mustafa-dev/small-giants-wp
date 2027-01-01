// The sign-in page's band, worded per view (lib/template-piece-account-mode-band.mjs): which mode is which view is told by the panel it shows
// and by what the request form's submit sets; each band text with more than one wording becomes one node per wording, each with its Show-to
// rule. Planted drafts, one fact changed at a time; the framework database is read only for the setting that holds the rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { lintSkeleton } from '../lint.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { openDb } from '../lib/db.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { logicOf } from '../lib/template-piece-account-logic.mjs';
import { applyModeBand, doneScreen, modeBandPlan, placeDoneScreen, rulesFor, viewModes } from '../lib/template-piece-account-mode-band.mjs';
import { templateTree } from '../lib/template-piece-account-read.mjs';
import { SUPPORT_FILE, supportedAttributesOf } from '../lib/template-piece-order-plugin.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';

const TOKENS = { currentPassword: 'current-password', newPassword: 'new-password', identity: [ 'email', 'username' ], givenName: 'given-name', familyName: 'family-name', address: [ 'address-line1' ] };
const db = openDb();
const supported = supportedAttributesOf( fs.readFileSync( SUPPORT_FILE, 'utf8' ) );
const panel = ( flag, inner ) => `<sc-if value="{{ ${ flag } }}">${ inner }</sc-if>`;
const PW = ( token ) => `<label>P<input type="password" autocomplete="${ token }"></label>`;

// Modes named so that no name tells the view: a = sign in, b = create account, c = the request, d = the link sent, e = the new password, f = saved.
const draft = ( { table = "{ a: [ 'hello', 'Sign in' ], b: [ 'hello', 'Join' ], c: [ 'oops', 'Reset' ], d: [ 'oops', 'Reset' ], e: [ 'oops', 'Reset' ], f: [ 'done', 'Sorted' ] }[mode]", secondAsk = false, sets = "{ mode: 'd' }", saved = null } = {} ) => `<!DOCTYPE html><html><body><x-dc><main><section><div>{{ over }}</div><h1>{{ head }}</h1></section>
${ panel( 'isA', `<form><label>E<input type="email" autocomplete="email"></label>${ PW( 'current-password' ) }</form>` ) }
${ panel( 'isB', `<form><label>N<input autocomplete="given-name"></label><label>E<input type="email" autocomplete="email"></label>${ PW( 'new-password' ) }</form>` ) }
${ panel( 'isC', '<form onSubmit="{{ ask }}"><label>E<input type="email" autocomplete="email"></label></form>' ) }
${ panel( 'isD', secondAsk ? '<form><label>E<input type="email" autocomplete="email"></label></form>' : '<p>Sent</p>' ) }
${ panel( 'isE', `<form${ saved ? ' onSubmit="{{ save }}"' : '' }>${ PW( 'new-password' ) }${ PW( 'new-password' ) }</form>` ) }
${ saved ? panel( 'isF', saved ) : '' }</main></x-dc><script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { const S = this.state, mode = S.mode; const copy = ${ table }; return { over: copy[0], head: copy[1], isA: mode === 'a', isB: mode === 'b', isC: mode === 'c', isD: mode === 'd', isE: mode === 'e', isF: mode === 'f', ask: () => this.setState( ${ sets } ), save: () => this.setState( { mode: 'f' } ) }; } }</script></body></html>`;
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

// The framework database holds the new Show-to value only once it is reseeded from the block: this stand-in adds it where it is not there yet.
const seeded = { prepare: ( sql ) => {
	const q = db.prepare( sql );
	return { get: ( ...a ) => q.get( ...a ), all: ( ...a ) => q.all( ...a ).map( ( r ) => ( String( r.enum_values ).includes( '"account-lost-reset"' ) && ! r.enum_values.includes( 'account-password-saved' ) ? { ...r, enum_values: r.enum_values.replace( '"account-lost-reset"', '"account-lost-reset","account-password-saved"' ) } : r ) ) };
} };
const SCREEN = `<div style="display:flex;flex-direction:column;gap:14px"><div style="width:84px;height:84px">✓</div><div style="color:#8E3444">all sorted</div><h2 style="margin:0;font-size:{{ big }}">Updated</h2><button onClick="{{ back }}" style="height:60px;transition:transform .2s" style-hover="background:#FFF">Sign in →</button></div>`;
const screenOf = ( saved, over = seeded ) => doneScreen( { ...read( { saved } ), tokens: TOKENS, db: over } );

test( 'MUST FAIL: the screen after a new password becomes ordinary blocks shown at that moment, with the draft\'s literal styles', () => {
	const { node, notes } = screenOf( SCREEN );
	assert.deepEqual( notes, [
		'the new-password-saved screen\'s h2 is not given font-size (filled by the draft\'s logic)',
		'the new-password-saved screen\'s button is not given transition (movement)',
		'the new-password-saved screen: no theme snapshot could be read, so every written look is Custom CSS and none is a block setting',
	], 'what cannot be written is named' );
	assert.equal( node.attributes.sgsConditionLoggedIn, 'account-password-saved' );
	assert.deepEqual( node.innerBlocks.map( ( b ) => b.name ), [ 'sgs/icon', 'sgs/text', 'sgs/heading', 'sgs/button' ] );
	const [ mark, line, heading, button ] = node.innerBlocks.map( ( b ) => b.attributes );
	assert.deepEqual( [ mark.iconSource, mark.emojiChar, line.text, heading.content, heading.level, button.label, button.url ], [ 'emoji', '✓', 'all sorted', 'Updated', 'h2', 'Sign in →', '?' ] );
	assert.match( heading.sgsCustomCss, /^&\{margin:0\}$/, 'a value the draft fills in is left to the block' );
	assert.equal( button.sgsCustomCss, '&{height:60px} &:hover{background:#FFF}', 'the scope class is on the button itself, so the rule is on the block\'s own element' );
	assert.equal( new Set( [ node, ...node.innerBlocks ].map( ( b ) => b.attributes.sgsCustomCssId ) ).size, 5, 'each block has its own scope' );
} );

test( 'MUST FAIL: the screen\'s look travels in the skeleton\'s `decided`, so the skeleton check passes it', () => {
	const CLIENT = 'mamas-munches-redesign';
	const looks = {
		db,
		snapshot: loadSnapshot( path.join( import.meta.dirname, '..', '..', '..', 'sites', CLIENT, 'theme-snapshot.json' ) ),
		calibration: ( block ) => loadCalibration( path.join( import.meta.dirname, 'fixtures', 'records' ), block, CLIENT ),
	};
	const { node } = doneScreen( { ...read( { saved: SCREEN.replace( 'height:60p', 'box-shadow:4px 4px 0 #3A2A22;height:60p' ) } ), tokens: TOKENS, db: seeded, looks } );
	assert.deepEqual( lintSkeleton( [ node ], db ), [] );
	const button = node.innerBlocks.find( ( b ) => 'sgs/button' === b.name );
	assert.equal( button.decided?.boxShadow, '4px 4px 0 #3A2A22' );
	assert.equal( button.attributes.label, 'Sign in →', 'what does not paint stays an attribute' );
} );

test( 'negative controls: a saved line with no heading, a draft with no such panel and a framework without the value make no screen', () => {
	assert.deepEqual( screenOf( '<div><p>Saved. Sign in.</p></div>' ), { node: null, notes: [] } );
	assert.deepEqual( screenOf( null ), { node: null, notes: [] } );
	const without = { prepare: () => ( { get: () => undefined, all: () => [] } ) };
	assert.match( screenOf( SCREEN, without ).notes[ 0 ], /^gap: / );
} );

test( 'MUST FAIL: the screen stands beside the account block, and the band words that moment only where the screen is', () => {
	const account = { name: 'sgs/account', attributes: {}, innerBlocks: [] };
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {}, innerBlocks: [ account ] } ] } ];
	assert.equal( placeDoneScreen( tree, account, { name: 'sgs/container' } ), true );
	assert.deepEqual( tree[ 0 ].innerBlocks[ 0 ].innerBlocks.map( ( n ) => n.name ), [ 'sgs/account', 'sgs/container' ] );
	const words = ( done ) => modeBandPlan( { els: ELS, tokens: TOKENS, ...read( { saved: SCREEN } ), done } ).plan[ 0 ].shown.map( ( s ) => [ s.words, s.rules ] );
	assert.deepEqual( words( true ), [ [ 'hello', [ 'account-sign-in' ] ], [ 'oops', [ 'account-lost' ] ], [ 'done', [ 'account-password-saved' ] ] ] );
	assert.deepEqual( words( false ), [ [ 'hello', [ 'account-sign-in' ] ], [ 'oops', [ 'account-lost' ] ] ] );
} );

