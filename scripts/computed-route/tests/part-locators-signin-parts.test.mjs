// R135: the sign-in parts the framework database names get draft locators in data/part-locators.json group `account`: the register form's
// password helper line (accountPasswordHelperText), the sign-in form's lost-password row (lostPasswordRow) and each form's
// heading (authHeading). The page is a scripts-stripped snapshot of Eye Care's draft in its sign-in state
// (tests/fixtures/fix-R135-eyecare-signin.html). The draft draws no privacy line, so privacyText takes the form labels' type (EC-190).
// Clone side (the written look on the site) unverified.
// Run: node tools/run-tests.mjs tests/part-locators-signin-parts.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.account;
const HTML = fs.readFileSync( new URL( './fixtures/fix-R135-eyecare-signin.html', import.meta.url ), 'utf8' );
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
const read = ( html ) => page.setContent( html ).then( () => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'accountPasswordHelperText', 'lostPasswordRow', 'authHeading', 'privacyText', 'fieldLabel' ], props: READ_PROPS, pages: {} } ) );
const words = ( r, part ) => ( r[ part ] || [] ).map( ( i ) => i.text );

test( 'the password helper line is the words after the password field, at the draft\'s 12.5px', async () => {
	const r = await read( HTML );
	assert.deepEqual( words( r, 'accountPasswordHelperText' ), [ '8 characters or more' ] );
	assert.equal( r.accountPasswordHelperText[ 0 ].styles[ 'font-size' ], '12.5px' );
} );

test( 'the lost-password row is the smallest row holding the keep-me tick and the Forgotten link, aligned to the centre', async () => {
	const r = await read( HTML );
	assert.equal( words( r, 'lostPasswordRow' ).length, 1 );
	assert.match( r.lostPasswordRow[ 0 ].text, /^Keep me signed in\s*Forgotten your password\?$/ );
	assert.equal( r.lostPasswordRow[ 0 ].styles[ 'align-items' ], 'center' );
	assert.equal( r.lostPasswordRow[ 0 ].tag, 'div', 'the row, not the form that holds it' );
} );

test( 'MUST FAIL: the lost-password row takes the type of its link, since WooCommerce wraps the link alone in that line', async () => {
	const html = ( link ) => `<main><form><label>Password<input type="password"></label><div style="display:flex;font-size:16px;line-height:1.5"><label style="font-size:13px"><input type="checkbox">Keep me signed in</label><a href="#" style="${ link }">Forgotten your password?</a></div><button type="submit">Sign in</button></form></main>`;
	const small = ( await read( html( 'font-size:12.5px' ) ) ).lostPasswordRow[ 0 ];
	assert.deepEqual( [ small.styles[ 'font-size' ], small.styles[ 'line-height' ] ], [ '12.5px', '18.75px' ] );
	// Opposite: a link at the row's own size reads as the row did.
	assert.equal( ( await read( html( '' ) ) ).lostPasswordRow[ 0 ].styles[ 'font-size' ], '16px' );
	assert.equal( small.styles[ 'padding-top' ], '0px', 'its box stays the row\'s' );
} );

test( 'each form\'s heading (Sign in, New here?) is found at 28px', async () => {
	const r = await read( HTML );
	assert.deepEqual( words( r, 'authHeading' ), [ 'Sign in', 'New here?' ] );
	assert.ok( r.authHeading.every( ( i ) => '28px' === i.styles[ 'font-size' ] ) );
} );

test( 'MUST FAIL: the privacy line (the draft draws none) is read as the form labels, 13px, and each form\'s heading adds the form\'s 14px gap below it (EC-190, EC-185)', async () => {
	const r = await read( HTML );
	assert.ok( r.privacyText.length > 0, 'the privacy line has draft elements to read its type from' );
	assert.ok( r.privacyText.every( ( i ) => '13px' === i.styles[ 'font-size' ] ), 'at the labels\' 13px' );
	assert.deepEqual( words( r, 'privacyText' ), words( r, 'fieldLabel' ), 'the same elements as the labels' );
	assert.ok( r.authHeading.every( ( i ) => '14px' === i.styles[ 'stack:gap-below' ] ), 'the form\'s column gap under each heading' );
} );

const TABBED = '<main><div id="card" style="background:#f9d5d3;border:2px solid #3a2a22;border-radius:32px;padding:40px"><div role="tablist"><button role="tab">Sign in</button><button role="tab">Create account</button></div><form><label>Email<input type="email"></label><label>Password<input type="password"></label><button type="submit">Sign in</button></form></div></main>';
const readCard = ( html ) => page.setContent( html ).then( () => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: [ 'signedOutCard' ], props: READ_PROPS, pages: {} } ) );

test( 'MUST FAIL: where the draft draws a tab list above its sign-in form the card holding both is the signed-out card, read for its fill, border, corner and padding', async () => {
	const r = await readCard( TABBED );
	assert.equal( r.signedOutCard.length, 1 );
	assert.equal( r.signedOutCard[ 0 ].styles[ 'border-radius' ], '32px' );
	assert.equal( r.signedOutCard[ 0 ].styles[ 'padding-top' ], '40px' );
	// Negative: no tab list, no card; two sign-in cards side by side (the Eye Care shape) have none either.
	assert.deepEqual( ( await readCard( TABBED.replace( /<div role="tablist">.*?<\/div>/, '' ) ) ).signedOutCard || [], [] );
	assert.deepEqual( ( await readCard( HTML ) ).signedOutCard || [], [] );
} );

test( 'control: a field label, the submit button, a sign-in form with no tick and a heading outside a password form are none of these parts', async () => {
	const r = await read( '<main><h2>About</h2><form><h2>Sign in</h2><label>Password<input type="password"></label><button type="submit">Sign in</button><button type="button">Forgotten your password?</button></form></main>' );
	assert.deepEqual( r.accountPasswordHelperText || [], [], 'the label\'s own word is no helper line' );
	assert.deepEqual( r.lostPasswordRow || [], [], 'a link with no keep-me tick beside it is no such row' );
	assert.deepEqual( words( r, 'authHeading' ), [ 'Sign in' ], 'the heading outside the form is not an auth heading' );
	const tick = await read( '<main><form><label>Password<input type="password"></label><div><label><input type="checkbox">Keep me signed in</label><button type="submit">Sign in</button></div></form></main>' );
	assert.deepEqual( tick.lostPasswordRow || [], [], 'a tick beside the submit button is no lost-password row' );
	const submit = await read( '<main><form><label>Password<input type="password"><button type="button">Show</button></label></form></main>' );
	assert.deepEqual( submit.accountPasswordHelperText || [], [], 'a control beside the field is no helper line' );
} );
