// The forgotten-password views for the part-look command (lib/part-look-signed-out.mjs): a planted sign-in page is walked the way a visitor
// goes, from the sign-in form's other control to the saved password, each view told by structure and never by its words; and the locator
// group's `viewParts` are read in their own view by lib/fill-part-look-page.mjs through the elements the walk pins. One browser, no site.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { partsOfSignedOutView, READER_EMAIL, showsSignedOutViews, SIGNED_OUT_VIEWS, signedOutInPage, viewPartsOf, walkSignedOut } from '../lib/part-look-signed-out.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const TOKENS = { currentPassword: 'current-password', newPassword: 'new-password', identity: [ 'email', 'username' ] };
const PARTS = viewPartsOf( LOCATORS.groups.account );

// A sign-in page as a draft draws one: a script swaps the card's content per mode. Every option changes one fact.
const draftPage = ( { backFirst = false, openerFirst = false, sentMark = '', alert = 'role="alert"', doneScreen = false, others = '', stuck = false, noOpener = false, sentBack = 'Never mind', join = '', tabs = () => '', joinView = '' } = {} ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main><section data-dc-tpl="1"><h1>Come in</h1></section>${ join }<div id="card" data-dc-tpl="2"></div></main><script>
( () => {
const card = document.getElementById( 'card' );
const back = '<button type="button" data-go="signin" data-dc-tpl="30">Go back</button>';
const leave = '<button type="button" data-go="signin" data-dc-tpl="31" style="border:1px solid">${ sentBack }</button>';
const views = {
	join: '${ tabs( 'join' ) }${ joinView }',
	signin: '${ tabs( 'signin' ) }<h2>Welcome in</h2><form data-dc-tpl="3"><label>Mail<input type="email" autocomplete="email"></label><label>Pass<input type="password" autocomplete="current-password"></label><button type="button" data-go="lost">Lost it</button>${ others }<button type="submit">Enter</button></form>',
	lost: '<div data-dc-tpl="10">${ backFirst ? "' + back + '" : '' }<div data-dc-tpl="11">oh no</div><h2 data-dc-tpl="12" style="font-size:31px">Lost your key</h2><p data-dc-tpl="13">We post you another.</p><form data-dc-tpl="14" style="max-width:333px"><label>Where to<input type="email"></label><button type="submit">Post it</button></form>${ backFirst ? '' : "' + back + '" }</div>',
	sent: '<div data-dc-tpl="20">${ sentMark }<h2 data-dc-tpl="22">On its way</h2><p data-dc-tpl="23">To <b id="to"></b> within the hour.</p>${ noOpener ? '' : ( openerFirst ? '<button type="button" data-go="reset">Open it</button>' : '' ) }' + leave + '${ ! noOpener && ! openerFirst ? '<button type="button" data-go="reset">Open it</button>' : '' }</div>',
	reset: '<div data-dc-tpl="40"><h2 data-dc-tpl="42">Cut a new one</h2><p data-dc-tpl="43">Eight teeth or more.</p><form data-dc-tpl="44"><label>New<input type="password" autocomplete="new-password"></label><label>Once more<input type="password" autocomplete="new-password"></label><p id="bad" hidden data-dc-tpl="46" ${ alert } style="color:rgb(200, 0, 0)">Those differ</p><button type="submit">Keep it</button></form></div>',
	done: '<div data-dc-tpl="50"><h2 data-dc-tpl="52">New key cut</h2><button type="button" data-go="signin">Go in</button></div>',
};
let mail = '';
const show = ( v, note = '' ) => { card.innerHTML = note + views[ v ]; const to = document.getElementById( 'to' ); if ( to ) { to.textContent = mail; } };
card.addEventListener( 'click', ( e ) => { const go = e.target.closest( '[data-go]' ); go && show( go.dataset.go ); } );
card.addEventListener( 'submit', ( e ) => {
	e.preventDefault();
	const f = [ ...e.target.querySelectorAll( 'input' ) ];
	if ( 1 === f.length ) { mail = f[ 0 ].value; ${ stuck ? '' : "show( 'sent' );" } return; }
	if ( 'email' === f[ 0 ].type ) { return; }
	if ( f[ 0 ].value !== f[ 1 ].value ) { document.getElementById( 'bad' ).hidden = false; return; }
	${ doneScreen ? "show( 'done' );" : "show( 'signin', '<p role=\"status\">All changed.</p>' );" }
} );
show( 'signin' );
} )();
</script></body>`;

let browser;
let tab;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	tab = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

async function walk( options ) {
	await tab.setContent( draftPage( options ) );
	const said = {};
	const notes = [];
	const order = [];
	const reads = {};
	const end = await walkSignedOut( {
		width: 1200, notes, settle: () => tab.waitForTimeout( 20 ),
		ask: ( input ) => tab.evaluate( signedOutInPage, { tokens: TOKENS, ...input } ),
		read: async ( s ) => {
			said[ s.view ] = s;
			order.push( s.view );
			const names = partsOfSignedOutView( PARTS, s.view ).filter( ( n ) => s.pins[ PARTS[ n ].sameAs ?? PARTS[ n ].from ] );
			Object.assign( reads, await tab.evaluate( findPartsInPage, { spec: { anchors: {}, parts: PARTS, pins: s.pins }, names, props: READ_PROPS, pages: {} } ) );
		},
	} );
	return { said, notes, order, reads, end };
}

test( 'MUST FAIL: the walk reaches the five forgotten-password views in order and tells each one\'s heading, the line above it, the line under it, its labels, its button and its way back', async () => {
	const { said, notes, order, end } = await walk();
	assert.deepEqual( notes, [] );
	assert.equal( end, true );
	assert.deepEqual( order, SIGNED_OUT_VIEWS.filter( ( v ) => 'register' !== v ), 'no form to create an account, and none made up' );
	const { lost, 'lost-sent': sent, 'lost-reset': reset, 'lost-error': error, 'lost-done': done } = said;
	assert.deepEqual( [ lost.title, lost.eyebrow, lost.intro, lost.labels, lost.submit, lost.controls, lost.backAbove ], [ 'Lost your key', 'oh no', 'We post you another.', [ 'Where to' ], 'Post it', [ 'Go back' ], false ] );
	assert.deepEqual( [ sent.title, sent.eyebrow, sent.intro, sent.controls, sent.opener, sent.mark ], [ 'On its way', null, `To ${ READER_EMAIL } within the hour.`, [ 'Never mind', 'Open it' ], 'Open it', null ] );
	assert.deepEqual( [ reset.title, reset.intro, reset.labels, reset.submit ], [ 'Cut a new one', 'Eight teeth or more.', [ 'New', 'Once more' ], 'Keep it' ] );
	assert.deepEqual( [ error.message, error.messageInForm ], [ 'Those differ', true ] );
	assert.deepEqual( [ done.message, done.title ], [ 'All changed.', null ] );
} );

const JOIN = '<form data-dc-tpl="60"><label>First<input autocomplete="given-name"></label><label>Mail<input type="email" autocomplete="email"></label><label>Pass<input type="password" autocomplete="new-password" placeholder="Eight or more"></label><label data-dc-tpl="62"><input type="checkbox">Write to me</label><button type="submit" data-dc-tpl="61">Join</button></form>';
test( 'a create-account form that stands beside the sign-in form is no new-password form: its words are read, and its looks left to the page\'s own read', async () => {
	const { order, notes, said, reads } = await walk( { join: JOIN } );
	assert.deepEqual( notes, [] );
	assert.deepEqual( order, SIGNED_OUT_VIEWS );
	assert.deepEqual( said.register.fields.map( ( f ) => [ f.token, f.label, f.placeholder ] ), [ [ 'given-name', 'First', null ], [ 'email', 'Mail', null ], [ 'new-password', 'Pass', 'Eight or more' ] ] );
	assert.equal( reads.registerButton, undefined );
} );

test( 'MUST FAIL: a create-account form behind a tab is opened, read and left again, and the views after it are still reached', async () => {
	const tabs = ( on ) => `<div role="tablist"><button type="button" role="tab" aria-selected="${ 'signin' === on }" data-go="signin">Enter</button><button type="button" role="tab" aria-selected="${ 'join' === on }" data-go="join">Join</button></div>`;
	const { order, notes, said, reads } = await walk( { tabs, joinView: JOIN } );
	assert.deepEqual( notes, [] );
	assert.deepEqual( order, SIGNED_OUT_VIEWS );
	assert.equal( said.register.fields.length, 3 );
	assert.equal( reads.registerButton[ 0 ].text, 'Join' );
	assert.equal( reads.registerOptIn[ 0 ].text, 'Write to me' );
	assert.deepEqual( said.register.notes, [] );
	const noted = await walk( { tabs, joinView: JOIN.replace( '</form>', '<p>We keep your <a href="#">details</a> to yourself.</p></form>' ) } );
	assert.deepEqual( noted.said.register.notes, [ 'We keep your details to yourself.' ] );
	const trapped = await walk( { tabs: ( on ) => ( 'join' === on ? '' : tabs( on ) ), joinView: JOIN } );
	assert.deepEqual( trapped.order, [ 'register' ] );
	assert.match( trapped.notes.join(), /does not lead back to the sign-in form/ );
} );

const TABS = ( on ) => `<div role="tablist"><button type="button" role="tab" aria-selected="${ 'signin' === on }" data-go="signin">Enter</button><button type="button" role="tab" aria-selected="${ 'join' === on }" data-go="join">Join</button></div>`;
const FADE = '@keyframes in{from{opacity:0}}';
test( 'MUST FAIL: the time the create-account form takes to come in is read at its tab: none, its own, its box\'s, and never another element\'s', async () => {
	const ms = async ( joinView, join = '' ) => ( await walk( { tabs: TABS, joinView, join } ) ).said.register?.switchMs;
	assert.equal( await ms( JOIN ), 0, 'an instant swap' );
	assert.equal( await ms( JOIN.replace( '<form', `<style>${ FADE }</style><form style="animation:in 240ms"` ) ), 240, 'the form\'s own fade' );
	assert.equal( await ms( `<style>${ FADE }</style><div style="animation:in 180ms 60ms both">${ JOIN }</div>` ), 240, 'the fade of a box round it, its delay counted' );
	assert.equal( await ms( `<style>${ FADE }</style><p style="animation:in 900ms">Beside</p><div style="animation:in 1s infinite">${ JOIN }</div>` ), 0, 'a movement beside the form, and one that never ends, are no switch' );
} );

test( 'a create-account form beside the sign-in form has no switch to time', async () => {
	const { said } = await walk( { join: JOIN } );
	assert.equal( said.register?.switchMs, undefined );
} );

test( 'a back control drawn before the heading is told apart from one drawn under the form', async () => {
	const { said } = await walk( { backFirst: true } );
	assert.equal( said.lost.backAbove, true );
	assert.deepEqual( said.lost.controls, [ 'Go back' ] );
} );

test( 'the sent view\'s control that opens the emailed link is found whichever side of the way back it stands', async () => {
	for ( const openerFirst of [ true, false ] ) {
		const { said, order } = await walk( { openerFirst } );
		assert.equal( said[ 'lost-sent' ].opener, 'Open it' );
		assert.ok( order.includes( 'lost-reset' ) );
	}
} );

test( 'MUST FAIL: the link-sent view\'s way back in the words of the view before it is read there with its own look, and one in other words is not taken for it', async () => {
	const { said, reads } = await walk( { sentBack: 'Go back' } );
	assert.deepEqual( said[ 'lost-sent' ].controls, [ 'Open it' ], 'its words are not new on the view' );
	assert.equal( said[ 'lost-sent' ].pins.viewSameBack.tpl, '31' );
	assert.equal( reads.headerLostSentBack[ 0 ].text, 'Go back' );
	const other = await walk();
	assert.equal( other.said[ 'lost-sent' ].pins.viewSameBack, undefined );
	assert.equal( other.reads.headerLostSentBack, undefined );
} );

test( 'a line above the heading that holds only a mark is the view\'s mark, not its eyebrow', async () => {
	const { said } = await walk( { sentMark: '<div data-dc-tpl="21">\\u2709</div>' } );
	assert.deepEqual( [ said[ 'lost-sent' ].mark, said[ 'lost-sent' ].eyebrow ], [ '✉', null ] );
} );

test( 'a draft with a screen of its own after the new password: its heading and its control', async () => {
	const { said } = await walk( { doneScreen: true } );
	assert.deepEqual( [ said[ 'lost-done' ].title, said[ 'lost-done' ].message, said[ 'lost-done' ].controls ], [ 'New key cut', null, [ 'Go in' ] ] );
} );

test( 'negative controls: a step that cannot be told or taken ends the walk with its reason, and no later view is made up', async () => {
	const two = await walk( { others: '<button type="button">Another way</button>' } );
	assert.deepEqual( two.order, [] );
	assert.match( two.notes.join(), /holds 2 controls besides its submit button/ );
	const stuck = await walk( { stuck: true } );
	assert.deepEqual( stuck.order, [ 'lost' ] );
	assert.match( stuck.notes.join(), /leaves the same form showing/ );
	const none = await walk( { noOpener: true } );
	assert.deepEqual( none.order, [ 'lost', 'lost-sent' ] );
	assert.match( none.notes.join(), /no control of the sent view shows a form of new-password fields/ );
} );

test( 'MUST FAIL: the account group\'s view parts are read in their own view, through the elements the walk pins', async () => {
	const { reads } = await walk();
	const css = ( part ) => reads[ part ][ 0 ].styles;
	assert.equal( reads[ 'header-title' ][ 0 ].text, 'Lost your key' );
	assert.equal( css( 'header-title' )[ 'font-size' ], '31px' );
	assert.equal( reads[ 'header-eyebrow' ][ 0 ].text, 'oh no' );
	assert.equal( reads.headerIntro[ 0 ].text, 'We post you another.' );
	assert.equal( reads.headerBack[ 0 ].text, 'Go back' );
	assert.equal( css( 'resetForm' )[ 'max-width' ], '333px' );
	assert.equal( css( 'resetErrorLine' ).color, 'rgb(200, 0, 0)' );
} );

test( 'the account page reads these views only where the client has no sign-in page of its own', () => {
	const known = { 'my-account': { pageRole: 'account' }, 'sign-in': { pageRole: 'signin' } };
	assert.equal( showsSignedOutViews( { loc: known[ 'sign-in' ], surfaces: [ 'my-account', 'sign-in' ], known } ), true );
	assert.equal( showsSignedOutViews( { loc: known[ 'my-account' ], surfaces: [ 'my-account', 'sign-in' ], known } ), false );
	assert.equal( showsSignedOutViews( { loc: known[ 'my-account' ], surfaces: [ 'my-account', 'home' ], known } ), true );
} );

test( 'viewPartsOf drops the comment and gives a group without view parts none', () => {
	assert.equal( Object.keys( PARTS ).includes( '_comment' ), false );
	assert.ok( Object.values( PARTS ).every( ( p ) => SIGNED_OUT_VIEWS.includes( p.view ) ) );
	assert.deepEqual( viewPartsOf( {} ), {} );
} );
