// The account page's words that only the draft's logic carries (Spec 48 FR-48-87; lib/template-piece-account-logic.mjs, lib/template-piece-account-read.mjs::signedInWords
// and ::viewWords): the Orders tab's heading, told by a list panel and a one-opened panel that share one test and split on the two sides of one flag; and the
// lost-password view's header (eyebrow and title), told by the panel that asks for an email and no password, the mode its condition tests, and the words the page band
// takes in that mode. Planted drafts in a temporary folder, so each one changes one fact. Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../lib/template-piece-account.mjs';
import { signedInWords, templateTree, viewWords } from '../lib/template-piece-account-read.mjs';
import { logicOf, ordersPanel, stateTest, wordsInMode } from '../lib/template-piece-account-logic.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { linkContext } from '../lib/draft-link.mjs';

const TOKENS = { currentPassword: 'current-password', newPassword: 'new-password', identity: [ 'email', 'username' ], givenName: 'given-name', familyName: 'family-name', address: [ 'address-line1', 'address-line2', 'address-level2', 'postal-code' ] };
const draft = ( template, logic, before = '' ) => `<!DOCTYPE html><html><body><x-dc>${ template }</x-dc><script type="text/x-dc" data-dc-script>class Component extends DCLogic { ${ before } renderVals() { ${ logic } } }</script></body></html>`;

// The signed-in panels: a list and one opened (sharing the test on `view`), a second list that has none, the addresses and the details.
const ACCOUNT = ( { listHeading = 'Past bakes', oneFlag = '!!one', oneView = 'a', extraPair = false, addrPair = false } = {} ) => draft(
	`<main><nav aria-label="Account"><button onClick="{{ out }}">Leave</button></nav>
	<sc-if value="{{ showList }}"><h2>${ listHeading }</h2><sc-for list="{{ rows }}" as="r"><div>{{ r.no }}</div></sc-for></sc-if>
	<sc-if value="{{ showOne }}"><h2>One {{ o.no }}</h2></sc-if>
	<sc-if value="{{ showRepeat }}"><h2>Regular boxes</h2></sc-if>
	${ extraPair ? '<sc-if value="{{ showList2 }}"><h2>Saved</h2></sc-if><sc-if value="{{ showOne2 }}"><h2>Saved one {{ q.no }}</h2></sc-if>' : '' }
	<sc-if value="{{ showAddr }}"><h2>Where we deliver</h2><form><label>Line<input autocomplete="address-line1"></label></form></sc-if>
	<sc-if value="{{ showDetails }}"><h2>About you</h2><form><label>Email<input autocomplete="email"></label></form><form><label>Now<input type="password" autocomplete="current-password"></label><label>New<input type="password" autocomplete="new-password"></label></form></sc-if></main>`,
	`const S = this.state, one = S.one; return { showList: S.view === 'a' && !one, showOne: S.view === '${ oneView }' && ${ oneFlag }, showRepeat: S.view === 'b', showList2: S.view === 'e' && !two, showOne2: S.view === 'e' && !!two, showAddr: S.view === 'c'${ addrPair ? ' && !two' : '' }, showDetails: S.view === '${ addrPair ? 'c' : 'd' }'${ addrPair ? ' && !!two' : '' } };`,
);
const signedIn = ( source ) => signedInWords( templateTree( parseTemplate( source ) ), TOKENS, logicOf( source ) );

test( 'MUST FAIL: the list panel of a list-and-one-opened pair gives the Orders tab its heading; the panel beside it is still a gap', () => {
	const r = signedIn( ACCOUNT() );
	assert.deepEqual( r.found.find( ( f ) => 'ordersHeading' === f.part )?.value, 'Past bakes' );
	assert.ok( r.found.some( ( f ) => 'headings' === f.part ), 'a tab heading turns the headings on' );
	assert.equal( r.gaps.filter( ( g ) => /no structural tell/.test( g ) ).length, 2, 'the opened-order panel and the unpaired panel stay gaps' );
	assert.ok( r.gaps.every( ( g ) => ! /Past bakes/.test( g ) ), 'the list panel is no gap' );
} );

test( 'negative: two panels on one test with the same side of the flag are no pair, and a draft with no logic pairs nothing', () => {
	assert.equal( signedIn( ACCOUNT( { oneFlag: '!one' } ) ).found.some( ( f ) => 'ordersHeading' === f.part ), false );
	const noLogic = ACCOUNT().replace( /<script[\s\S]*<\/script>/, '' );
	assert.equal( signedIn( noLogic ).found.some( ( f ) => 'ordersHeading' === f.part ), false );
	assert.equal( ordersPanel( null, [] ), null );
	assert.equal( signedIn( ACCOUNT( { oneView: 'b' } ) ).found.some( ( f ) => 'ordersHeading' === f.part ), false, 'two panels on different tests sharing a flag name are no pair' );
	assert.equal( signedIn( ACCOUNT( { oneFlag: '!!two' } ) ).found.some( ( f ) => 'ordersHeading' === f.part ), false, 'two panels on one test with different flags are no pair' );
} );

test( 'MUST FAIL: two pairs of panels name no Orders panel; a pair among the addresses and details panels is not the Orders pair', () => {
	assert.equal( signedIn( ACCOUNT( { extraPair: true } ) ).found.some( ( f ) => 'ordersHeading' === f.part ), false, 'two pairs: the tab is not told' );
	assert.equal( signedIn( ACCOUNT( { addrPair: true } ) ).found.find( ( f ) => 'ordersHeading' === f.part )?.value, 'Past bakes', 'the addresses and details panels are read as their own, and the one pair left is the orders' );
} );

test( 'negative: a list panel whose heading carries a live value is not written', () => {
	const r = signedIn( ACCOUNT( { listHeading: 'Bakes for {{ who }}' } ) );
	assert.equal( r.found.some( ( f ) => 'ordersHeading' === f.part ), false );
	assert.ok( r.gaps.some( ( g ) => /orders panel: no heading of plain words/.test( g ) ) );
} );

test( 'stateTest reads a tab test and a flag, and nothing else', () => {
	const idx = logicOf( draft( '<main></main>', 'return { a: S.view === "x", b: S.view === "x" && !one, c: S.view === "x" && !!one, d: S.view !== "x", e: S.view === "x" || one, f: count > 2, g: S.view === "x" && !one && !two, h: S.view === "x" && count > 2, i: S.view === 5 };' ) );
	const prop = ( name ) => idx.all.find( ( n ) => 'ObjectProperty' === n.type && n.key.name === name ).value;
	assert.deepEqual( stateTest( prop( 'a' ) ), { prop: 'view', value: 'x', flag: null, yes: true } );
	assert.deepEqual( stateTest( prop( 'b' ) ), { prop: 'view', value: 'x', flag: 'one', yes: false } );
	assert.deepEqual( stateTest( prop( 'c' ) ), { prop: 'view', value: 'x', flag: 'one', yes: true } );
	assert.equal( stateTest( prop( 'd' ) ), null );
	assert.equal( stateTest( prop( 'e' ) ), null );
	assert.equal( stateTest( prop( 'f' ) ), null );
	assert.equal( stateTest( prop( 'g' ) ), null, 'two flags' );
	assert.equal( stateTest( prop( 'h' ) ), null, 'a right side that is no flag' );
	assert.equal( stateTest( prop( 'i' ) ), null, 'a number is no tab' );
} );

// A sign-in draft: a band (eyebrow and heading, one live value each), the sign-in form, the lost-password request, and a mode table.
const SIGNIN = ( { before = '', second = '', table = "{ signin: [ 'welcome back', 'Sign in' ], forgot: [ 'oops', 'Get back in' ], sent: [ 'check', 'Get back in' ] }[mode]", title = 'copy[1]', requests = 1 } = {} ) => draft(
	`<main><section><div>{{ eyebrow }}</div><h1>{{ title }}</h1><h2>{{ lead }}</h2>${ second }</section>
	<sc-if value="{{ isSignin }}"><form><label>Email<input type="email" autocomplete="email"></label><label>Pass<input type="password" autocomplete="current-password"></label></form></sc-if>
	<sc-if value="{{ isForgot }}"><form><label>Email<input type="email" autocomplete="email"></label></form></sc-if>
	${ 2 === requests ? '<sc-if value="{{ isSent }}"><form><label>Email<input type="email" autocomplete="email"></label></form></sc-if>' : '<sc-if value="{{ isSent }}"><p>Sent</p></sc-if>' }</main>`,
	`const S = this.state, mode = S.mode; const copy = ${ table }; return { eyebrow: copy[0], title: ${ title }, isSignin: mode === 'signin', isForgot: mode === 'forgot', isSent: mode === 'sent' };`,
	before,
);
const view = ( source ) => viewWords( templateTree( parseTemplate( source ) ), logicOf( source ), TOKENS );

test( 'MUST FAIL: the lost-password view takes the band\'s eyebrow and heading of the mode its request panel tests', () => {
	const r = view( SIGNIN() );
	assert.deepEqual( r.found.map( ( f ) => [ f.part, f.value ] ), [ [ 'lostEyebrow', 'oops' ], [ 'lostTitle', 'Get back in' ] ] );
	assert.deepEqual( r.gaps, [] );
} );

test( 'MUST FAIL: the words come from the mode of the request panel, not the first or the last mode of the table', () => {
	const table = "{ forgot: [ 'first', 'First title' ], signin: [ 'welcome back', 'Sign in' ], sent: [ 'last', 'Last title' ] }[mode]";
	assert.equal( view( SIGNIN( { table: table.replace( /forgot: \[ 'first', 'First title' \]/, "forgot: [ 'mid', 'Mid title' ]" ) } ) ).found.find( ( f ) => 'lostTitle' === f.part )?.value, 'Mid title' );
	assert.equal( view( SIGNIN( { table } ) ).found.find( ( f ) => 'lostTitle' === f.part )?.value, 'First title' );
} );

test( 'negative: a draft with no logic, two request panels, or a heading that is no table slot leaves the header to the block', () => {
	assert.deepEqual( view( SIGNIN().replace( /<script[\s\S]*<\/script>/, '' ) ).found, [] );
	assert.match( view( SIGNIN().replace( /<script[\s\S]*<\/script>/, '' ) ).gaps[ 0 ], /no logic/ );
	const two = view( SIGNIN( { requests: 2 } ) );
	assert.deepEqual( two.found, [] );
	assert.match( two.gaps[ 0 ], /2 panels hold a form asking for an email address and no password/ );
	assert.deepEqual( view( SIGNIN( { title: "'Always'" } ) ).found.map( ( f ) => f.part ), [ 'lostEyebrow' ], 'a plain-words heading is no table slot, so only the eyebrow is written' );
	assert.equal( wordsInMode( logicOf( SIGNIN() ), 'nothing', 'forgot' ), null );
	const twoHeadings = view( SIGNIN( { second: '<h1>{{ other }}</h1>' } ) );
	assert.deepEqual( twoHeadings.found, [], 'two page headings of one live value name no band' );
	assert.match( twoHeadings.gaps[ 0 ], /2 page headings of one live value/ );
} );

test( 'MUST FAIL: a table of the same name in another method of the draft is not the page band\'s', () => {
	const r = view( SIGNIN( { before: "other() { const mode = 'x'; const copy = { forgot: [ 'wrong', 'Wrong title' ] }[mode]; return copy; }" } ) );
	assert.equal( r.found.find( ( f ) => 'lostTitle' === f.part )?.value, 'Get back in' );
} );

// The whole piece: a sign-in draft file and an account draft folder through place(), writing the block's settings.
const PIECE = { id: 'account-words', block: 'sgs/account', required: false, kind: 'account' };
const placeWith = ( files ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'acct-views-' ) );
	for ( const [ name, text ] of Object.entries( files ) ) {
		fs.writeFileSync( path.join( dir, name ), text );
	}
	const el = ( tpl, parent, tag, own = '' ) => ( { key: `Root/${ tpl }#0`, parentKey: `Root/${ parent }#0`, depth: 1, tag, template: 'Root', tpl, srcOwnText: own, words: own, attrs: {}, snippet: `<${ tag }>`, visible: { 375: true, 768: true, 1440: true }, position: { 375: 'static', 768: 'static', 1440: 'static' } } );
	const rows = [ { id: 7, route: 'Account.dc.html', slug: 'my-account', postType: 'page', template: 'page', parent: null } ];
	const got = place( { key: 'account', tree: [ { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/account', attributes: {}, innerBlocks: [] } ] } ], inventory: { elements: [ el( 1, 0, 'main' ), el( 2, 1, 'div' ), el( 3, 2, 'h2', 'Sign in to see your bakes' ), el( 4, 2, 'p', 'Your bakes live here.' ), el( 5, 2, 'a', 'Go on in' ) ].map( ( e, i ) => ( 4 === i ? { ...e, attrs: { href: 'SignIn.dc.html' } } : e ) ) }, commerce: { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] }, region: 'Root/2#0', draftFile: 'Account.dc.html', draftSource: files[ 'Account.dc.html' ] ?? null, handoffDir: dir, draftLinks: linkContext( { rows, routeSlug: { 'SignIn.dc.html': 'my-account' }, proposed: [ { slug: 'my-account', route: 'Account.dc.html', postType: 'page' } ] } ), pageRowId: 7 }, PIECE );
	fs.rmSync( dir, { recursive: true, force: true } );
	return got;
};

test( 'MUST FAIL: the piece writes the Orders heading and the lost-password header onto the account block, and turns the tab headings on', () => {
	const got = placeWith( { 'Account.dc.html': ACCOUNT(), 'SignIn.dc.html': SIGNIN() } );
	assert.deepEqual( got.notes.filter( ( n ) => /is not written/.test( n ) ), [] );
	const a = got.tree[ 0 ].innerBlocks[ 0 ].attributes;
	assert.equal( a.ordersTabHeading, 'Past bakes' );
	assert.equal( a.headerLostTitle, 'Get back in' );
	assert.equal( a.headerLostEyebrow, 'oops' );
	assert.equal( a.tabHeadings, true );
} );
