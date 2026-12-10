// The draft's add-to-bag message into the site's toast tokens and words (lib/draft-toast.mjs, EC-027). Pure mapper tests on planted
// reads, then the in-page read on a planted draft component (a `#dc-root` whose React fiber holds a logic instance with an add handler).
// Run: SGS_NO_SITE=1 node --test tests/draft-toast.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { addHandlerPatterns, readToastInPage, TOAST_PROPS, toastTokens } from '../lib/draft-toast.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const SNAPSHOT = { palette: [ { slug: 'ink', colour: { r: 20, g: 20, b: 20, a: 1 } }, { slug: 'paper', colour: { r: 250, g: 248, b: 245, a: 1 } } ] };
const read = ( over = {} ) => ( {
	words: 'Added to bag',
	box: { 'background-color': 'rgb(20, 20, 20)', color: 'rgb(250, 248, 245)', 'padding-top': '14px', 'padding-right': '22px', 'padding-bottom': '14px', 'padding-left': '22px', 'border-top-left-radius': '0px', 'box-shadow': 'rgba(0, 0, 0, 0.25) 0px 12px 40px 0px', 'column-gap': '16px', 'border-top-width': '0px', 'font-size': '14px' },
	message: { 'font-size': '14px' },
	action: { color: 'rgb(250, 248, 245)', 'font-size': '13px', 'border-bottom-width': '1px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgba(250, 248, 245, 0.6)', 'text-decoration-line': 'none' },
	icon: { 'background-color': 'rgb(156, 139, 120)', color: 'rgb(250, 248, 245)', 'border-top-left-radius': '50%', width: '22px' },
	...over,
} );

test( 'the handler patterns are the skeleton decisions\' own', () => {
	const patterns = addHandlerPatterns();
	assert.ok( patterns.length >= 1 );
	assert.ok( patterns.some( ( p ) => new RegExp( p ).test( 'addToBag' ) ) );
	assert.ok( ! patterns.some( ( p ) => new RegExp( p ).test( 'toast' ) ), 'a toast method is not an add handler' );
} );

test( 'MUST FAIL: the message\'s look becomes toast tokens and its words the addedToBag key', () => {
	const out = toastTokens( { read: read(), snapshot: SNAPSHOT } );
	assert.deepEqual( out.tokens, {
		background: 'var(--wp--preset--color--ink)', colour: 'var(--wp--preset--color--paper)', padding: '14px 22px', radius: '0px', shadow: 'rgba(0, 0, 0, 0.25) 0px 12px 40px 0px', gap: '16px', borderWidth: '0px', fontSize: '14px',
		iconBackground: '#9C8B78', iconColour: 'var(--wp--preset--color--paper)', iconRadius: '50%', iconBox: '22px',
		actionColour: 'var(--wp--preset--color--paper)', actionFontSize: '13px', actionUnderlineColour: 'rgba(250, 248, 245, 0.6)',
	} );
	assert.equal( out.words, 'Added to bag' );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'a drawn border gives its colour, and a thicker action rule or a ruleless action is a named gap', () => {
	const bordered = toastTokens( { read: read( { box: { ...read().box, 'border-top-width': '1px', 'border-top-color': 'rgb(20, 20, 20)' } } ), snapshot: SNAPSHOT } );
	assert.equal( bordered.tokens.borderWidth, '1px' );
	assert.equal( bordered.tokens.borderColour, 'var(--wp--preset--color--ink)' );
	const noBorder = toastTokens( { read: read( { box: { ...read().box, 'border-top-width': '0px', 'border-top-color': 'rgb(1, 2, 3)' } } ), snapshot: SNAPSHOT } );
	assert.equal( noBorder.tokens.borderColour, undefined, 'a colour with no width is no border' );
	const thick = toastTokens( { read: read( { action: { ...read().action, 'border-bottom-width': '2px' } } ), snapshot: SNAPSHOT } );
	assert.equal( thick.unmapped.length, 1 );
	assert.match( thick.unmapped[ 0 ].property, /underline thickness/ );
	const bare = toastTokens( { read: read( { action: { ...read().action, 'border-bottom-width': '0px', 'border-bottom-style': 'none' } } ), snapshot: SNAPSHOT } );
	assert.equal( bare.tokens.actionUnderlineColour, undefined );
	assert.match( bare.unmapped[ 0 ].property, /text-decoration/ );
	assert.equal( toastTokens( { read: read( { action: { ...read().action, 'border-bottom-width': '0px', 'text-decoration-line': 'underline' } } ), snapshot: SNAPSHOT } ).unmapped.length, 0, 'a text underline is the framework\'s own' );
} );

test( 'negative control: no message, or a part the draft does not draw, writes nothing for it', () => {
	const none = toastTokens( { read: null, snapshot: SNAPSHOT } );
	assert.deepEqual( none.tokens, {} );
	assert.equal( none.words, null );
	const plain = toastTokens( { read: read( { icon: null, action: null, words: '  ' } ), snapshot: SNAPSHOT } );
	assert.equal( plain.tokens.iconBackground, undefined );
	assert.equal( plain.tokens.actionColour, undefined );
	assert.equal( plain.words, null, 'blank words are not written' );
	assert.equal( toastTokens( { read: read(), snapshot: null } ).tokens.background, '#141414', 'no snapshot: a literal' );
	assert.equal( toastTokens( { read: read( { box: { ...read().box, 'box-shadow': 'none' } } ), snapshot: SNAPSHOT } ).tokens.shadow, 'none' );
	assert.equal( toastTokens( { read: read( { box: { ...read().box, 'padding-top': '10px', 'padding-bottom': '20px' } } ), snapshot: SNAPSHOT } ).tokens.padding, '10px 22px 20px 22px' );
} );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const PLANT = ( handler ) => `<!doctype html><body><div id="dc-root"></div><script>( () => {
const logic = { state: { bag: [] }, toast() {}, ${ handler } };
document.getElementById( 'dc-root' )[ '__reactContainer$x' ] = { stateNode: null, child: { stateNode: { logic } } };
} )();</script></body>`;
const SHOW = `const d = document.createElement( 'div' ); d.setAttribute( 'role', 'status' ); d.style.cssText = 'position:fixed;bottom:10px;left:10px;background:#141414;color:#faf8f5;padding:14px 22px;column-gap:16px;display:flex'; d.innerHTML = '<span>Added to bag</span><button style="border:0;border-bottom:1px solid #faf8f5">View bag</button>'; document.body.appendChild( d );`;

test( 'MUST FAIL: the in-page read performs the add handler and reads the status element that appears', async () => {
	await page.setContent( PLANT( `addToBag( p ) { if ( ! p || null == p.id ) throw new Error( 'no product' ); ${ SHOW } }` ) );
	const out = await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } );
	assert.equal( out.found, true );
	assert.equal( out.called, 'addToBag' );
	assert.equal( out.read.words, 'Added to bag' );
	assert.equal( out.read.actionText, 'View bag' );
	assert.equal( out.read.box[ 'background-color' ], 'rgb(20, 20, 20)' );
	assert.equal( out.read.action[ 'border-bottom-width' ], '1px' );
} );

test( 'negative control: a draft with no add handler, or one that shows no status element, reads nothing and says why', async () => {
	await page.setContent( PLANT( 'noop() {}' ) );
	assert.equal( ( await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } ) ).found, false );
	await page.setContent( PLANT( 'addToBag() {}' ) );
	const quiet = await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } );
	assert.equal( quiet.found, false );
	assert.match( quiet.why, /showed no fixed status element/ );
	await page.setContent( '<!doctype html><body><p>no draft component</p></body>' );
	assert.match( ( await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } ) ).why, /no component instance/ );
} );

test( 'MUST FAIL: the handler is tried with each argument shape, and a status element already on screen is not the toast', async () => {
	await page.setContent( PLANT( `addToBag( p ) { if ( ! p || 0 !== p.id ) return; ${ SHOW } }` ) );
	const out = await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } );
	assert.equal( out.found, true, 'the second shape shows the message' );
	await page.setContent( PLANT( `addToBag( p ) { ${ SHOW } }` ).replace( '<div id="dc-root"></div>', '<div id="dc-root"></div><div role="status" style="position:fixed;top:0;left:0">Cookie notice</div>' ) );
	const again = await page.evaluate( readToastInPage, { patterns: addHandlerPatterns(), props: TOAST_PROPS } );
	assert.equal( again.read.words, 'Added to bag', 'the notice that was there before is not read' );
} );
