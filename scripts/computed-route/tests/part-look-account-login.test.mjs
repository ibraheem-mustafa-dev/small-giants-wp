// The account sign-in form's keep-me line and lost-password link (EC-187, EC-188). A derived locator took the form's field labels for the
// keep-me line, and the lost-password link (drawn beside the tick box in the draft, after the button in WooCommerce) had no draft element
// at all, so neither was read and the link stayed under the Sign in button. The hand locators `loginRememberText` (the label holding a
// tick box) and `loginLink` (the one plain link or button with words in a form holding a password field) read them, and
// `loginLinkPlacement` takes `remember-row` where the draft draws the link at the right of the keep-me line on its row (the finished site's
// setting), `beside-button` where it sits at the right of the Sign in button. Tests marked MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-account-login.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.account;
const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) ).blocks[ 'sgs/account' ];
const PAGE = ( row ) => `<!doctype html><body style="margin:0;font:16px sans-serif">
<header><button type="button">Bag</button><a href="#">Help</a></header>
<main><form id="in" style="display:flex;flex-direction:column;gap:14px;width:409px;padding:20px">
	<h2 style="margin:0">Sign in</h2>
	<label style="display:flex;flex-direction:column;gap:6px;font-size:13px">Email<input type="email" style="height:48px"></label>
	<label style="display:flex;flex-direction:column;gap:6px;font-size:13px">Password<input type="password" style="height:48px"></label>
	${ row }
</form>
<form id="up" style="display:flex;flex-direction:column;gap:14px;width:409px;padding:20px">
	<label style="display:flex;flex-direction:column;gap:6px;font-size:13px">First name<input type="text" style="height:48px"></label>
	<label style="display:flex;flex-direction:column;gap:6px;font-size:13px">Password<input type="password" style="height:48px"></label>
	<button type="submit">Create account</button>
</form></main></body>`;
const BESIDE = '<div style="display:flex;gap:12px;justify-content:space-between"><label style="display:flex;gap:10px;font-size:14px"><input type="checkbox">Keep me signed in</label><button type="button">Forgotten your password?</button></div><button type="submit" style="height:52px">Sign in</button>';
const BELOW = '<label style="display:flex;gap:10px;font-size:14px"><input type="checkbox">Keep me signed in</label><button type="submit" style="height:52px">Sign in</button><button type="button">Forgotten your password?</button>';
const BESIDE_BUTTON = '<label style="display:flex;gap:10px"><input type="checkbox">Keep me signed in</label><div style="display:flex;gap:16px;align-items:center"><button type="submit" style="height:52px">Sign in</button><a href="#">Forgotten your password?</a></div>';
const PARTS = LOCATORS.parts;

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

async function read( row ) {
	await page.setContent( PAGE( row ) );
	return page.evaluate( findPartsInPage, { spec: { anchors: LOCATORS.anchors, parts: PARTS }, names: [ 'loginRememberText', 'loginLink', 'authForm', 'loginButton' ], props: READ_PROPS, pages: {} } );
}
const placement = ( reads ) => {
	const at = Object.fromEntries( Object.entries( reads ).map( ( [ k, v ] ) => [ k, { 1440: v } ] ) );
	return evaluateModes( { block: 'sgs/account', rules: MODES.rules, rows: [ { attr_name: 'loginLinkPlacement' } ], reads: at } ).writes.filter( ( w ) => 'loginLinkPlacement' === w.attr ).map( ( w ) => w.value );
};

test( 'MUST FAIL: the keep-me line is the label holding a tick box, and the lost-password link the plain link in a form with a password field', async () => {
	const r = await read( BESIDE );
	assert.deepEqual( r.loginRememberText.map( ( l ) => l.text ), [ 'Keep me signed in' ] );
	assert.deepEqual( r.loginLink.map( ( l ) => l.text ), [ 'Forgotten your password?' ] );
} );

test( 'negative control: a header button, a submit button and a field label are neither the link nor the keep-me line', async () => {
	const r = await read( BELOW );
	assert.equal( r.loginLink.length, 1 );
	assert.ok( ! r.loginLink.some( ( l ) => /Bag|Help|Sign in|Create/.test( l.text ) ) );
	assert.ok( ! r.loginRememberText.some( ( l ) => /Email|Password|First/.test( l.text ) ) );
} );

test( 'MUST FAIL: the link at the right of the keep-me line on its row is the remember-row placement', async () => {
	assert.deepEqual( placement( await read( BESIDE ) ), [ 'remember-row' ] );
} );

test( 'negative control: a link under the keep-me line, or under the button, is no placement the block offers', async () => {
	assert.deepEqual( placement( await read( BELOW ) ), [] );
} );

test( 'MUST FAIL: the link at the right of the Sign in button is the beside-button placement', async () => {
	assert.deepEqual( placement( await read( BESIDE_BUTTON ) ), [ 'beside-button' ] );
} );

async function readRows( formStyle ) {
	await page.setContent( `<!doctype html><body style="margin:0"><form style="${ formStyle }"><h2>Sign in</h2><label>Email<input type="email"></label><label>Password<input type="password"></label><button type="submit">Sign in</button></form></body>` );
	return page.evaluate( findPartsInPage, { spec: { anchors: LOCATORS.anchors, parts: LOCATORS.parts }, names: [ 'signInRows' ], props: READ_PROPS, pages: {} } );
}

test( 'MUST FAIL: the sign-in form rows read the gap of the column that holds them, which loginRowMarginBottom paints as the space below each row (EC-187)', async () => {
	const r = await readRows( 'display:flex;flex-direction:column;gap:14px' );
	assert.deepEqual( r.signInRows.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '14px', '14px' ] );
	assert.deepEqual( ( await readRows( 'display:grid;row-gap:10px' ) ).signInRows.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '10px', '10px' ] );
} );

test( 'negative control: rows in a form that draws no gap (block layout, margins) read no stack gap', async () => {
	const r = await readRows( 'display:block' );
	assert.equal( r.signInRows.length, 2 );
	assert.deepEqual( r.signInRows.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '', '' ] );
} );

// The draft sets the link at the right of the keep-me line at 1440 and 768 and lets it wrap beneath on a phone (the row is too narrow for both).
const placementAcross = ( wide, narrow ) => {
	const at = Object.fromEntries( Object.keys( wide ).map( ( k ) => [ k, { 1440: wide[ k ], 768: wide[ k ], 375: narrow[ k ] } ] ) );
	return evaluateModes( { block: 'sgs/account', rules: MODES.rules, rows: [ { attr_name: 'loginLinkPlacement' } ], reads: at } );
};

test( 'MUST FAIL: a link the draft wraps beneath the keep-me line on a phone is still the remember-row placement the desktop row sets', async () => {
	const out = placementAcross( await read( BESIDE ), await read( BELOW ) );
	assert.deepEqual( out.writes.filter( ( w ) => 'loginLinkPlacement' === w.attr ).map( ( w ) => w.value ), [ 'remember-row' ] );
	assert.deepEqual( ( out.gaps ?? [] ).filter( ( g ) => 'loginLinkPlacement' === g.setting ), [] );
} );

test( 'negative control: a rule that does not read only the widest width still reports a link that sits differently at another width', () => {
	const rules = JSON.parse( JSON.stringify( MODES.rules ) ).map( ( r ) => ( r.from?.placed ? { ...r, from: { placed: { ...r.from.placed, widest: false } } } : r ) );
	const mk = ( x ) => ( { key: 'a', text: 'x', tag: 'div', box: x, styles: {} } );
	const form = { key: 'f', text: 'f', tag: 'form', box: { x: 0, y: 0, w: 400, h: 100 }, styles: {} };
	const line = ( key, box ) => ( { ...mk( box ), key } );
	const wide = { authForm: [ form ], loginRememberText: [ line( 'f>a', { x: 0, y: 10, w: 140, h: 40 } ) ], loginLink: [ line( 'f>b', { x: 300, y: 10, w: 100, h: 20 } ) ] };
	const narrow = { authForm: [ form ], loginRememberText: [ line( 'f>a', { x: 0, y: 10, w: 140, h: 40 } ) ], loginLink: [ line( 'f>b', { x: 0, y: 60, w: 100, h: 20 } ) ] };
	const at = Object.fromEntries( Object.keys( wide ).map( ( k ) => [ k, { 1440: wide[ k ], 768: wide[ k ], 375: narrow[ k ] } ] ) );
	const out = evaluateModes( { block: 'sgs/account', rules, rows: [ { attr_name: 'loginLinkPlacement' } ], reads: at } );
	assert.deepEqual( out.writes.filter( ( w ) => 'loginLinkPlacement' === w.attr ), [] );
} );

test( 'MUST FAIL: the forms are the form elements holding a password field, with the gap their column draws, not the keep-me row inside one (EC-189)', async () => {
	await page.setContent( PAGE( BESIDE ) );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: LOCATORS.anchors, parts: PARTS }, names: [ 'authForm' ], props: READ_PROPS, pages: {} } );
	assert.deepEqual( r.authForm.map( ( f ) => [ f.tag, f.styles[ 'row-gap' ] ] ), [ [ 'form', '14px' ], [ 'form', '14px' ] ] );
} );

const rowGap = ( written ) => evaluateModes( { block: 'sgs/account', rules: MODES.rules, rows: [ { attr_name: 'loginFormRowGap' } ], reads: {}, written: new Set( written ) } ).writes.filter( ( w ) => 'loginFormRowGap' === w.attr ).map( ( w ) => w.value );

test( 'MUST FAIL: where the rows\' gap is written as the space below each row, the sign-in form\'s own row gap is 0, so the gap is drawn once and not twice (EC-189)', () => {
	assert.deepEqual( rowGap( [ 'loginRowMarginBottom' ] ), [ { desktop: '0px' } ] );
} );

test( 'negative control: with no row margin written, the form\'s row gap is left alone', () => {
	assert.deepEqual( rowGap( [ 'authFormRowGap' ] ), [] );
	assert.deepEqual( rowGap( [] ), [] );
} );

const LINK_AT_END = '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><button type="submit" style="height:60px;width:120px">Sign in</button><button type="button">Forgotten your password?</button></div>';
async function placedAt( row ) {
	await page.setContent( PAGE( row ).replaceAll( 'style="height:48px"', 'style="height:48px;box-sizing:border-box;width:100%"' ) );
	return placement( await page.evaluate( findPartsInPage, { spec: { anchors: LOCATORS.anchors, parts: PARTS }, names: [ 'loginRememberText', 'loginLink', 'authForm', 'loginButton', 'fieldInput' ], props: READ_PROPS, pages: {} } ) );
}

test( 'MUST FAIL: a link the draft pushes to the far end of the Sign in button\'s row (its right edge at the fields\' right edge) is the button-row-end placement; one beside the button stays beside-button', async () => {
	assert.deepEqual( await placedAt( LINK_AT_END ), [ 'button-row-end' ] );
	assert.deepEqual( await placedAt( BESIDE_BUTTON ), [ 'beside-button' ] );
} );

const marks = ( texts ) => evaluateModes( { block: 'sgs/account', rules: MODES.rules, rows: [ { attr_name: 'hideRequiredMarks' } ], reads: { fieldLabel: { 1440: texts.map( ( text, i ) => ( { key: `l${ i }`, text, tag: 'label', box: { x: 0, y: 0, w: 10, h: 10 }, styles: {} } ) ) } } } ).writes.filter( ( w ) => 'hideRequiredMarks' === w.attr ).map( ( w ) => w.value );

test( 'MUST FAIL: labels with no asterisk hide WooCommerce\'s; one label with an asterisk, or no label found, writes nothing', () => {
	assert.deepEqual( marks( [ 'Email', 'Password' ] ), [ true ] );
	assert.deepEqual( marks( [ 'Email', 'Password *' ] ), [] );
	assert.deepEqual( marks( [] ), [] );
} );

const TABS = ( shadow ) => `<!doctype html><body><main><div role="tablist" style="display:flex"><button role="tab" aria-selected="true" style="min-height:52px;box-shadow:${ shadow }">Sign in</button><button role="tab" aria-selected="false" style="min-height:52px">Create account</button></div></main></body>`;
const tabRow = ( attr, property, state ) => ( { attr_name: attr, attr_type: 'string', css_property: property, css_element: 'auth-tab', css_state: state, css_tier: null, is_responsive: 0, tier_shape: null, default_value: null, role: 'visual' } );
async function tabShadow( shadow ) {
	await page.setContent( TABS( shadow ) );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: LOCATORS.anchors, parts: PARTS }, names: [ 'auth-tab', 'authTabOpen' ], props: READ_PROPS, pages: {} } );
	const reads = Object.fromEntries( Object.entries( found ).map( ( [ k, v ] ) => [ k, { 1440: v, 768: v, 375: v } ] ) );
	const rows = [ tabRow( 'authTabShadow', 'box-shadow', 'current' ), tabRow( 'authTabShadowColour', 'box-shadow-color', 'current' ) ];
	return buildLook( { block: 'sgs/account', rows, names: rows.map( ( r ) => r.attr_name ), locators: LOCATORS, reads, snapshot: { palette: [ { slug: 'ink', colour: { r: 58, g: 42, b: 34, a: 1 } } ], fontFamilies: [], spacing: [], fontSizes: [] } } ).writes.map( ( w ) => [ w.attr, w.value ] );
}

test( 'MUST FAIL: the tabs\' shadow is read from the open tab alone, so a closed tab with none is no disagreement; an open tab with no shadow writes nothing', async () => {
	assert.deepEqual( await tabShadow( '3px 3px 0 #3A2A22' ), [ [ 'authTabShadow', '3px 3px 0 0' ], [ 'authTabShadowColour', 'ink' ] ] );
	assert.deepEqual( await tabShadow( 'none' ), [] );
} );
