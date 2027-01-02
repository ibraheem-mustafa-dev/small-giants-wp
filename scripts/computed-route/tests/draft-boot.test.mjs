// Nothing is read from a draft page whose runtime did not start (lib/draft-boot.mjs). MUST FAIL: a runtime file that fails to
// arrive for one width's load leaves the template hidden and every target missing there, which a read used to record as a
// surface hidden at that width.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { draftUp, loadDraft } from '../lib/draft-boot.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

// A draft as Claude Design exports one: a hidden template, and a runtime that fetches its library and then draws #dc-root.
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>x-dc{display:none}.card{display:none;width:50%}@media (min-width:1000px){.card{display:block}}</style></head><body><x-dc><a class="card" href="#">card</a></x-dc><script src="/support.js"></script></body></html>';
const SUPPORT = 'const s = document.createElement("script"); s.src = "/react.js"; s.onload = () => { document.querySelector("x-dc").remove(); document.body.insertAdjacentHTML("beforeend", `<div id="dc-root"><p data-dc-tpl="1">words</p><a data-dc-tpl="2" class="card" href="#">card</a></div>`); }; document.head.appendChild(s);';

let server;
let url;
let browser;
let asked = 0;
let fails = () => false;
before( async () => {
	server = http.createServer( ( req, res ) => {
		if ( '/react.js' === req.url ) {
			asked++;
			if ( fails( asked ) ) {
				res.writeHead( 503 ).end();
				return;
			}
		}
		if ( '/map.js' === req.url ) {
			res.writeHead( 503 ).end();
			return;
		}
		const map = '<script src="/map.js"></script>';
		const [ type, body ] = { '/embed': [ 'text/html', map ], '/with-map': [ 'text/html', `<iframe src="http://localhost:${ server.address().port }/embed"></iframe>` ], '/own-map': [ 'text/html', map ], '/': [ 'text/html', PAGE ], '/support.js': [ 'text/javascript', SUPPORT ], '/react.js': [ 'text/javascript', '' ] }[ req.url ] ?? [ 'text/plain', '' ];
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

test( 'MUST FAIL: what an embedded frame fails to load refuses no draft; the same file on the draft itself does', async () => {
	const page = await browser.newPage();
	await loadDraft( page, () => page.goto( `${ url }with-map` ), { what: 'read 1024px', wait: 1000 } );
	await assert.rejects( loadDraft( page, () => page.goto( `${ url }own-map` ), { what: 'read 1024px', wait: 1000 } ), /map\.js \(HTTP 503\)/ );
	await page.close();
} );

const nodes = () => skeletonNodes( [ { name: 'sgs/container', draftRef: '.card', attributes: {} } ] );

test( 'MUST FAIL: a page whose runtime file failed is not up, is loaded once more, and fails by name when it fails again', async () => {
	const page = await browser.newPage();
	asked = 0;
	fails = () => true;
	await page.goto( url );
	assert.equal( await page.evaluate( draftUp ), false );
	await assert.rejects( loadDraft( page, () => page.goto( url ), { what: 'read 1024px', wait: 1000 } ), /read 1024px: the draft did not load after 2 tries.*react\.js \(HTTP 503\)/ );
	asked = 0;
	fails = ( n ) => 1 === n;
	const lines = [];
	await loadDraft( page, () => page.goto( url ), { what: 'read 1024px', wait: 1000, log: ( l ) => lines.push( l ) } );
	assert.equal( asked, 2 );
	assert.match( lines.join( '\n' ), /loading once more/ );
	assert.equal( await page.evaluate( draftUp ), true );
	await page.setContent( '<p>a page that is not a Claude Design draft</p>' );
	assert.equal( await page.evaluate( draftUp ), true );
	await page.close();
} );

test( 'MUST FAIL: a width whose load lost the runtime once is read again, and a surface hidden there by design still passes', async () => {
	// The fourth runtime request is one width's own load.
	asked = 0;
	fails = ( n ) => 4 === n;
	const read = await readDraft( { url, nodes: nodes(), sweep: false } );
	assert.deepEqual( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => ! read.widths[ w ][ '0:' ].missing ), [ false, false, true, true, true ] );
} );

test( 'MUST FAIL: a width whose load keeps losing the runtime fails the read by name, never an empty width', async () => {
	asked = 0;
	fails = ( n ) => n > 3;
	// The widths load side by side, so which of them meets the failing requests is not fixed.
	await assert.rejects( readDraft( { url, nodes: nodes(), sweep: false } ), /Fill read (375|768|1024|1440|1920)px: the draft did not load after 2 tries/ );
} );
