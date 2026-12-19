// The account page's band outside the account block that the draft draws only with the sign-in forms shows on the sign-in view only (EC-230;
// lib/template-piece-account-band.mjs): the "Sign in or create an account" hero is inside the branch (`authSignin`) of the draft's forms,
// so neither the signed-in account page nor a lost-password screen prints it. Planted inventories and trees shaped like Eye Care's sign-in page. Tests marked
// MUST FAIL fail on the code before them (the module did not exist).
import assert from 'node:assert/strict';
import test from 'node:test';
import { openDb } from '../lib/db.mjs';
import { applySignedOutBand, formsBranch } from '../lib/template-piece-account-band.mjs';
import { place } from '../lib/template-piece-account.mjs';

const db = openDb();
const PAGE = { kind: 'sc-if', value: '{{ isSignin }}', tpl: '853' };
const BRANCH = { kind: 'sc-if', value: '{{ authSignin }}', tpl: '855' };
const el = ( key, tag, membership, attrs = {} ) => ( { key, tag, attrs, membership } );
const ELEMENTS = [
	el( 'T/854#0', 'main', [ PAGE ] ),
	el( 'T/856#0', 'div', [ PAGE, BRANCH ] ),
	el( 'T/857#0', 'p', [ PAGE, BRANCH ] ),
	el( 'T/858#0', 'h1', [ PAGE, BRANCH ] ),
	el( 'T/863#0', 'form', [ PAGE, BRANCH ] ),
	el( 'T/868#0', 'input', [ PAGE, BRANCH ], { type: 'password' } ),
	el( 'T/900#0', 'p', [ PAGE ] ),
];
const node = ( name, tpl, innerBlocks = [], attributes = {} ) => ( { name, attributes, innerBlocks, ...( tpl ? { draftRef: { tpl: `T/${ tpl }#0` } } : {} ) } );
const tree = () => [ node( 'sgs/container', 854, [
	node( 'sgs/hero', 856, [ node( 'sgs/label', 857 ), node( 'sgs/heading', 858 ) ] ),
	node( 'sgs/text', 900 ),
	node( 'sgs/account', 863 ),
] ) ];
const show = ( n ) => n.attributes.sgsConditionLoggedIn;

test( 'MUST FAIL: the forms\' branch is the innermost sc-if of the password field', () => {
	assert.deepEqual( formsBranch( ELEMENTS ), { tpl: '855', value: '{{ authSignin }}' } );
	assert.equal( formsBranch( [ el( 'a', 'input', [ PAGE ], { type: 'text' } ) ] ), null, 'no password field, no branch' );
	assert.equal( formsBranch( [ el( 'a', 'input', [], { type: 'password' } ) ] ), null, 'a password field under no sc-if has no branch' );
} );

test( 'MUST FAIL: the hero the draft draws only with the sign-in forms is signed-out only; the rest of the band and the account block are not', () => {
	const t = tree();
	const r = applySignedOutBand( { tree: t, elements: ELEMENTS, block: 'sgs/account', db } );
	const [ hero, text, account ] = t[ 0 ].innerBlocks;
	assert.equal( show( hero ), 'account-sign-in', 'the hero is set once, at the top of the gated nodes' );
	assert.equal( show( hero.innerBlocks[ 0 ] ), undefined, 'its children inherit the hero and are not set again' );
	assert.equal( show( text ), undefined, 'a text outside the branch shows to everyone' );
	assert.equal( show( account ), undefined, 'the account block draws its own views for each visitor' );
	assert.equal( show( t[ 0 ] ), undefined );
	assert.deepEqual( r.placed.map( ( p ) => [ p.block, p.attribute ] ), [ [ 'sgs/hero', 'sgsConditionLoggedIn' ] ] );
} );

test( 'MUST FAIL: a wrapper with no draft element of its own is signed-out only when every child is', () => {
	const t = [ node( 'sgs/container', 854, [ node( 'sgs/container', null, [ node( 'sgs/label', 857 ), node( 'sgs/heading', 858 ) ] ), node( 'sgs/account', 863 ) ] ) ];
	applySignedOutBand( { tree: t, elements: ELEMENTS, block: 'sgs/account', db } );
	assert.equal( show( t[ 0 ].innerBlocks[ 0 ] ), 'account-sign-in' );
	const mixed = [ node( 'sgs/container', 854, [ node( 'sgs/container', null, [ node( 'sgs/label', 857 ), node( 'sgs/text', 900 ) ] ), node( 'sgs/account', 863 ) ] ) ];
	applySignedOutBand( { tree: mixed, elements: ELEMENTS, block: 'sgs/account', db } );
	assert.equal( show( mixed[ 0 ].innerBlocks[ 0 ] ), undefined, 'negative: a wrapper holding a node drawn for everyone is not hidden' );
	assert.equal( show( mixed[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ] ), 'account-sign-in', 'its gated child alone is' );
} );

test( 'negative controls: forms with no branch of their own (a sign-in page shown only signed out) set nothing; a block with no Show-to setting is a note', () => {
	const bare = ELEMENTS.map( ( e ) => ( { ...e, membership: [] } ) );
	const t = tree();
	assert.deepEqual( applySignedOutBand( { tree: t, elements: bare, block: 'sgs/account', db } ), { placed: [], notes: [] } );
	assert.equal( show( t[ 0 ].innerBlocks[ 0 ] ), undefined );
	const odd = [ node( 'sgs/container', 854, [ node( 'core/paragraph', 857 ), node( 'sgs/account', 863 ) ] ) ];
	const r = applySignedOutBand( { tree: odd, elements: ELEMENTS, block: 'sgs/account', db } );
	assert.equal( r.placed.length, 0 );
	assert.match( r.notes[ 0 ], /core\/paragraph has no Show-to setting/ );
} );

// The account piece runs it: a sign-in form drawn inside a branch (sc-if 5) with a hero drawn in the same branch, and a text outside it.
const W = { 375: true, 768: true, 1440: true };
const ST = { 375: 'static', 768: 'static', 1440: 'static' };
const row = ( tpl, parent, tag, own = '', attrs = {}, cond = null ) => ( { key: `Root/${ tpl }#0`, parentKey: `Root/${ parent }#0`, depth: 1 === tpl ? 0 : 1, tag, template: 'Root', tpl, srcOwnText: own, words: own, attrs, snippet: `<${ tag }>${ own }`, visible: W, position: ST, membership: null == cond ? [] : [ { kind: 'sc-if', tpl: String( cond ), value: '{{ authSignin }}' } ] } );
const INVENTORY = { elements: [
	row( 1, 0, 'main' ), row( 2, 1, 'div', '', {}, 5 ), row( 31, 1, 'h1', 'Sign in or create an account', {}, 5 ), row( 32, 1, 'p', 'Free delivery on every order.' ),
	row( 3, 2, 'form', '', {}, 5 ), row( 4, 3, 'h2', 'Hello again', {}, 5 ), row( 5, 3, 'label', 'Email', {}, 5 ), row( 6, 5, 'input', '', { type: 'email', 'sc-camel-auto-complete': 'email' }, 5 ),
	row( 7, 3, 'label', 'Password', {}, 5 ), row( 8, 7, 'input', '', { type: 'password', 'sc-camel-auto-complete': 'current-password' }, 5 ), row( 9, 3, 'button', 'Enter', { type: 'submit' }, 5 ),
] };
const ref = ( n ) => ( { tpl: `Root/${ n }#0` } );
const TREE2 = () => [ { name: 'sgs/container', attributes: { tagName: 'main' }, draftRef: ref( 1 ), innerBlocks: [
	{ name: 'sgs/heading', attributes: { content: 'Sign in or create an account' }, draftRef: ref( 31 ), innerBlocks: [] },
	{ name: 'sgs/text', attributes: { text: 'Free delivery on every order.' }, draftRef: ref( 32 ), innerBlocks: [] },
	{ name: 'sgs/account', attributes: {}, draftRef: ref( 2 ), innerBlocks: [] },
] } ];

test( 'MUST FAIL: the account piece hides the band drawn only with the sign-in forms from signed-in visitors (EC-230) and leaves the rest', () => {
	const got = place( { key: 'account', tree: TREE2(), inventory: INVENTORY, commerce: { role: 'account', checkout: null }, draftFile: 'Account.dc.html', draftSource: null, handoffDir: '', draftLinks: null, pageRowId: 7, db }, { id: 'account-words', block: 'sgs/account', required: false, kind: 'account' } );
	const [ heading, text, account ] = got.tree[ 0 ].innerBlocks;
	assert.equal( heading.attributes.sgsConditionLoggedIn, 'account-sign-in' );
	assert.equal( text.attributes.sgsConditionLoggedIn, undefined );
	assert.equal( account.attributes.sgsConditionLoggedIn, undefined );
	assert.ok( got.placed.some( ( p ) => 'sgs/heading' === p.block && 'sgsConditionLoggedIn' === p.attribute ), 'the placement is reported' );
	// A form drawn under no branch of its own sets nothing.
	const bare = INVENTORY.elements.map( ( e ) => ( { ...e, membership: [] } ) );
	const none = place( { key: 'account', tree: TREE2(), inventory: { elements: bare }, commerce: { role: 'account', checkout: null }, draftFile: 'Account.dc.html', draftSource: null, handoffDir: '', draftLinks: null, pageRowId: 7, db }, { id: 'account-words', block: 'sgs/account', required: false, kind: 'account' } );
	assert.equal( none.tree[ 0 ].innerBlocks[ 0 ].attributes.sgsConditionLoggedIn, undefined );
} );
