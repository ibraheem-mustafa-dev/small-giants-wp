// The other readers of a draft (lib/draft-boot.mjs::loadDraft): a page whose runtime did not start is a named failure in each,
// never an empty read. MUST FAIL: the add press answering "no add button", the ledger reading a surface with nothing in it,
// Solve's draft page reading every target missing, and a second try that never reloads an address carrying a fragment.
import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { loadDraft } from '../lib/draft-boot.mjs';
import { observeAt } from '../lib/draft-add-press.mjs';
import { readPage, UnreadError } from '../lib/ledger-page.mjs';
import { openDraft } from '../lib/pairs-page.mjs';

// A draft whose library is asked for by its runtime, then draws #dc-root; `/react.js` fails while `fails` says so.
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><style>x-dc{display:none}</style></head><body><x-dc><p>card</p></x-dc><script src="/support.js"></script></body></html>';
const SUPPORT = 'const s = document.createElement("script"); s.src = "/react.js"; s.onload = () => { document.querySelector("x-dc").remove(); document.body.insertAdjacentHTML("beforeend", `<div id="dc-root"><p>words</p></div>`); }; document.head.appendChild(s);';

let server;
let url;
let browser;
let asked = 0;
let fails = () => false;
before( async () => {
	server = http.createServer( ( req, res ) => {
		const path = req.url.split( '?' )[ 0 ];
		if ( '/react.js' === path && fails( ++asked ) ) {
			res.writeHead( 503 ).end();
			return;
		}
		const [ type, body ] = { '/': [ 'text/html', PAGE ], '/support.js': [ 'text/javascript', SUPPORT ], '/react.js': [ 'text/javascript', '' ] }[ path ] ?? [ 'text/plain', '' ];
		res.writeHead( 200, { 'content-type': type, 'cache-control': 'no-store' } ).end( body );
	} );
	await new Promise( ( done ) => server.listen( 0, '127.0.0.1', done ) );
	url = `http://127.0.0.1:${ server.address().port }/`;
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
	server?.close();
} );

// Each of these waits out two tries, so they run side by side against a library that never arrives.
describe( 'a draft whose library never arrives', { concurrency: true }, () => {
	before( () => {
		fails = () => true;
	} );

	test( 'MUST FAIL: the add press on a draft that did not load is an error, not a missing add button', async () => {
		await assert.rejects( observeAt( browser, url, { settle: 100, wait: 100 } ), /the draft did not load after 2 tries/ );
	} );

	test( 'MUST FAIL: the ledger read of a draft that did not load is unread, and a page not read as the draft is left alone', async () => {
		await assert.rejects( readPage( browser, url, 1024, [], { side: 'draft' } ), UnreadError );
		const live = await readPage( browser, url, 1024, [], { side: 'live' } );
		assert.ok( live );
	} );

	test( 'MUST FAIL: Solve\'s draft page that did not load fails by name', async () => {
		await assert.rejects( openDraft( browser, { draft: { url } }, 1024 ), /draft page 1024px: the draft did not load/ );
	} );
} );

test( 'MUST FAIL: the second try loads an address carrying a fragment again', async () => {
	asked = 0;
	fails = ( n ) => 1 === n;
	const page = await browser.newPage();
	await loadDraft( page, () => page.goto( `${ url }#@state/page=two` ), { what: 'read 1024px', wait: 1000 } );
	assert.equal( asked, 2 );
	await page.close();
} );
