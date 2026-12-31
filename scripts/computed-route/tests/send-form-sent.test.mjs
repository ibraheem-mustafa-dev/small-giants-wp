// A sent form is read only where it reads as sent: the send button is gone (parity/lib/visitor-steps.mjs::sendForm), and the last
// pass (lib/apply-space.mjs::eachView) sends both sides the same way and names a side that did not send.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { sendForm } from '../../parity/lib/visitor-steps.mjs';
import { eachView } from '../lib/apply-space.mjs';
import { openedViews } from '../lib/apply-space-states.mjs';

const form = ( press, extra = '' ) => `<main><form onsubmit="return false">${ extra }<input name="who"><button onclick="${ press }">Send message</button></form></main>`;
const DONE = "document.querySelector( 'main' ).innerHTML = '<p>Message sent</p>'";
// Refused until a choice drawn as a button is picked, as a draft's topic tiles are.
const TILES = form( `t.dataset.on ? ( ${ DONE } ) : ( ask.textContent = 'Please choose at least one topic' )`, '<fieldset><button type="button" id="t" onclick="this.dataset.on = 1">Trade</button><p id="ask"></p></fieldset>' );
const PAGES = {
	'/tiles': TILES,
	'/at-once': form( DONE ),
	'/never': form( '' ),
	// Its button reads as sending for longer than the fixed wait.
	'/slow': form( `this.textContent = 'Sending…'; setTimeout( () => { ${ DONE } }, 3000 )` ),
	'/another': form( "document.querySelector( 'main' ).innerHTML = '<p>Message sent</p><button>Send another message</button>'" ),
	'/none': '<main><p>No form here</p></main>',
};

let browser;
let server;
let origin;
test.before( async () => {
	browser = await chromium.launch();
	server = http.createServer( ( q, r ) => r.writeHead( 200, { 'content-type': 'text/html; charset=utf-8' } ).end( PAGES[ new URL( q.url, 'http://x' ).pathname ] ?? '' ) );
	await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
	origin = `http://127.0.0.1:${ server.address().port }`;
} );
test.after( async () => {
	await browser.close();
	server.close();
} );

test( 'MUST FAIL: a send is answered for what the page shows after it, not for the button having been there', async () => {
	const got = {};
	const page = await browser.newPage();
	for ( const [ path, html ] of Object.entries( PAGES ) ) {
		await page.setContent( html );
		got[ path ] = await sendForm( page, { pick: true } );
		if ( '/slow' === path ) {
			assert.equal( await page.locator( 'main' ).textContent(), 'Message sent', 'the send is waited for' );
		}
	}
	await page.close();
	assert.deepEqual( got, { '/tiles': true, '/at-once': true, '/never': false, '/slow': true, '/another': true, '/none': null } );
} );

// The sent view of the last pass on two pages: what each side shows where it is read, and what was named.
const views = async ( draft, live ) => {
	const seen = [];
	const said = [];
	await eachView( {
		browser, surface: { name: 'form', cfg: { draft: { url: origin + draft }, live: { url: origin + live } } }, width: 900,
		forms: [ { key: 'f', draft: { tpl: 'none' }, live: '.none' } ], searched: false,
		opened: openedViews( { surface: { pairs: [], reveals: [] }, roots: [], say: ( l ) => said.push( l ) } ),
		visit: async ( pages ) => 'sent' === pages.view && seen.push( await Promise.all( [ pages.draft, pages.live ].map( ( p ) => p.locator( 'main' ).textContent() ) ) ),
	} );
	return { seen, said };
};

test( 'MUST FAIL: the draft whose send asks for a tile is sent too, so both sides are read as sent', async () => {
	assert.deepEqual( await views( '/tiles', '/at-once' ), { seen: [ [ 'Message sent', 'Message sent' ] ], said: [] } );
} );

test( 'MUST FAIL: where one side does not send there is no sent view, and the side is named', async () => {
	assert.deepEqual( await views( '/never', '/at-once' ), { seen: [], said: [ 'sent view not compared: the draft did not show the form as sent' ] } );
	assert.deepEqual( await views( '/at-once', '/never' ), { seen: [], said: [ 'sent view not compared: the copy did not show the form as sent' ] } );
} );
