// Chromium check: "Mark the page's own item" (R104). A product page belongs to the Shop item, a gift to Gifts: the menu root carries the
// page's own item identifier (data-sgs-nav-current-key) and each top-level link its own (data-sgs-nav-key); current-page.js::markCurrentLinks
// marks the link whose key matches, over a plain link to the page, unless a link inside that item names the page (then that link) or a
// link's own query does (?sub=1), and marks nothing extra when the root carries no key (the setting off). The link markup is the real render output of
// sgs_nav_keyed_items_html() over includes/nav-menu-markup.php (bar and drawer); the helper is the real src/shared/nav-interactivity/current-page.js,
// loaded as source. Static page, no WordPress site, no build.
//
// Run: node tests/playwright/nav-current-item.check.mjs
import { createRequire } from 'module';
import { readFileSync, writeFileSync, mkdtempSync } from 'fs';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, 'package.json' ) );
const pw = require( 'playwright' );

// The items of Mama's header: the draft's Shop, Gifts and Subscribe & save (a link to the zookies page with ?sub=1).
const ITEMS = [
	{ identifier: 'id:11', url: 'http://sgs.test/shop/', label: 'Shop' },
	{ identifier: 'id:12', url: 'http://sgs.test/gifts/', label: 'Gifts' },
	{ identifier: 'label:Subscribe & save', url: 'http://sgs.test/product/zookies/?sub=1', label: 'Subscribe & save' },
].map( ( i ) => ( { ...i, has_url: true, type: 'custom', object_id: 0, badge: '', children: [] } ) );

const dir = mkdtempSync( path.join( process.env.SGS_TMP_DIR || tmpdir(), 'sgs-navcur-' ) );
function render( kind, items = ITEMS ) {
	const script = path.join( dir, `${ kind }-${ items.length }-${ items[ 0 ].label.length }.php` );
	const itemsFile = path.join( dir, 'items.json' );
	writeFileSync( itemsFile, JSON.stringify( items ) );
	const fwd = ( p ) => p.replace( /\\/g, '/' );
	const bar = kind === 'bar';
	writeFileSync( script, `<?php
define( 'ABSPATH', '/' ); error_reporting( E_ERROR | E_PARSE );
require '${ fwd( pluginRoot ) }/scripts/qa/lib/wp-stubs.php';
require '${ fwd( pluginRoot ) }/scripts/qa/lib/motion-targets-stubs.php';
require '${ fwd( pluginRoot ) }/includes/render-helpers.php';
require '${ fwd( pluginRoot ) }/includes/nav-menu-markup.php';
require '${ fwd( pluginRoot ) }/includes/nav-current-item.php';
$items = json_decode( file_get_contents( '${ fwd( itemsFile ) }' ), true );
$submenu = array( 'align' => 'start', 'caret' => true, 'close_grace' => 170, 'intent_delay' => 80, 'open_on' => 'hover', 'open_on_focus' => false, 'label_roll' => '' );
echo sgs_nav_keyed_items_html( $items, static function ( array $one ) use ( $submenu ): string {
	return ${ bar ? 'sgs_nav_bar_menu_render_items( $one, array(), "u", $submenu, array() )' : 'sgs_nav_drawer_menu_render_items( $one, "accordion", "u", array(), "", array(), true, array(), array() )' };
}, '${ bar ? 'sgs-nav-bar-menu__link' : 'sgs-nav-drawer-menu__link' }' );
` );
	const run = spawnSync( 'php', [ script ], { encoding: 'utf8' } );
	if ( ! run.stdout.includes( 'data-sgs-nav-key' ) ) {
		throw new Error( `the ${ kind } render printed no keyed link: ${ run.stdout.slice( 0, 300 ) }${ run.stderr }` );
	}
	return run.stdout;
}

// The real helper, as plain source: `export` keywords dropped, its functions exposed on one object.
const helperSource = readFileSync( path.join( pluginRoot, 'src/shared/nav-interactivity/current-page.js' ), 'utf8' ).replace( /^export /gm, '' );
const helper = `window.__cp = ( () => { ${ helperSource }; return { markCurrentLinks, normalisePath, topItemIsCurrent }; } )();`;

const KINDS = {
	bar: { root: 'nav', cls: 'sgs-nav-bar-menu', sel: '.sgs-nav-bar-menu__link[data-sgs-nav-path], .sgs-nav-bar-menu__sublink[data-sgs-nav-path]' },
	drawer: { root: 'nav', cls: 'sgs-nav-drawer-menu', sel: '.sgs-nav-drawer-menu__link[data-sgs-nav-path], .sgs-nav-drawer-menu__sublink[data-sgs-nav-path]' },
};
// [ page URL, the key the page's own meta names (or null: the setting is off, no root attribute), expected current labels ]
const CASES = [
	[ '/product/zookies/', 'id:11', [ 'Shop' ] ],
	[ '/product/taster-trio/', 'id:12', [ 'Gifts' ] ],
	[ '/product/zookies/?sub=1', 'id:11', [ 'Subscribe & save' ] ], // the link's own query match wins over the page's own item
	[ '/gifts/', 'id:11', [ 'Shop' ] ], // the item the page chose wins over another link that names the page
	[ '/gifts/', null, [ 'Gifts' ] ], // with no chosen item the link that names the page is marked
	[ '/gifts/', 'id:99', [ 'Gifts' ] ], // and so it is when no link carries the chosen item's key
	[ '/product/zookies/', null, [] ], // the setting off: nothing but an own match is marked
	[ '/product/zookies/', 'id:99', [] ], // a key no link carries marks nothing
	[ '/product/zookies/?utm_source=x', 'id:11', [ 'Shop' ] ], // a tracking parameter does not break it
];

const browser = await pw.chromium.launch();
let failed = 0;
for ( const [ kind, K ] of Object.entries( KINDS ) ) {
	const items = render( kind );
	for ( const [ url, key, want ] of CASES ) {
		const page = await browser.newPage();
		const keyAttr = key ? ` data-sgs-nav-current-key="${ key }"` : '';
		const html = `<!doctype html><html><body><nav class="${ K.cls }"${ keyAttr }><ul>${ items }</ul></nav></body></html>`;
		await page.route( 'http://sgs.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: html } ) );
		await page.goto( `http://sgs.test${ url }` );
		await page.addScriptTag( { content: helper } );
		const marked = await page.evaluate( ( sel ) => {
			const root = document.querySelector( 'nav' );
			window.__cp.markCurrentLinks( root, sel );
			return [ ...root.querySelectorAll( '[aria-current="page"]' ) ].map( ( a ) => a.textContent.replace( /\s+/g, ' ' ).trim() );
		}, K.sel );
		const ok = marked.length === want.length && want.every( ( w ) => marked.includes( w ) );
		failed += ok ? 0 : 1;
		console.log( `${ ok ? 'PASS' : 'FAIL' }  ${ kind } ${ url } key=${ key }: expected [${ want.join( ' | ' ) }], got [${ marked.join( ' | ' ) }]` );
		await page.close();
	}
}
// A mark left by an earlier pass is removed when the page changes its own item (a link no longer current loses aria-current).
{
	const page = await browser.newPage();
	const items = render( 'bar' );
	const html = `<!doctype html><html><body><nav class="sgs-nav-bar-menu" data-sgs-nav-current-key="id:12"><ul>${ items }</ul></nav></body></html>`;
	await page.route( 'http://sgs.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: html } ) );
	await page.goto( 'http://sgs.test/product/zookies/' );
	await page.addScriptTag( { content: helper } );
	const labels = await page.evaluate( ( sel ) => {
		const root = document.querySelector( 'nav' );
		root.querySelector( '[data-sgs-nav-key="id:11"]' ).setAttribute( 'aria-current', 'page' );
		window.__cp.markCurrentLinks( root, sel );
		return [ ...root.querySelectorAll( '[aria-current="page"]' ) ].map( ( a ) => a.textContent.trim() );
	}, KINDS.bar.sel );
	const ok = 1 === labels.length && 'Gifts' === labels[ 0 ];
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' }  a stale mark on another link is removed: [${ labels.join( ' | ' ) }]` );
	await page.close();
}
// A product row that links to the page beside the item the page chose: only the chosen item is current. A link inside the chosen item that
// names the page is the one marked, in place of its item.
for ( const [ what, extra, want ] of [
	[ 'a product row linking to the page beside the chosen item', '<li><a class="sgs-nav-bar-menu__sublink" href="http://sgs.test/product/zookies/" data-sgs-nav-path="/product/zookies/">Zookies</a></li>', [ 'Shop' ] ],
	[ 'a link inside the chosen item that names the page', null, [ 'Zookies' ] ],
] ) {
	const page = await browser.newPage();
	const row = '<li><a class="sgs-nav-bar-menu__sublink" href="http://sgs.test/product/zookies/" data-sgs-nav-path="/product/zookies/">Zookies</a></li>';
	const list = extra ? `${ render( 'bar' ) }${ extra }` : `<li><a class="sgs-nav-bar-menu__link" data-sgs-nav-key="id:11" href="http://sgs.test/shop/" data-sgs-nav-path="/shop/">Shop</a><ul>${ row }</ul></li>`;
	await page.route( 'http://sgs.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: `<!doctype html><html><body><nav class="sgs-nav-bar-menu" data-sgs-nav-current-key="id:11"><ul>${ list }</ul></nav></body></html>` } ) );
	await page.goto( 'http://sgs.test/product/zookies/' );
	await page.addScriptTag( { content: helper } );
	const labels = await page.evaluate( ( sel ) => {
		const root = document.querySelector( 'nav' );
		window.__cp.markCurrentLinks( root, sel );
		return [ ...root.querySelectorAll( '[aria-current="page"]' ) ].map( ( a ) => a.textContent.trim() );
	}, KINDS.bar.sel );
	const ok = JSON.stringify( labels ) === JSON.stringify( want );
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' }  ${ what }: expected [${ want.join( ' | ' ) }], got [${ labels.join( ' | ' ) }]` );
	await page.close();
}
// A menu drawn in two halves (a split bar): the item the page chose, in one half, wins over a link in the other half that names the page.
{
	const page = await browser.newPage();
	const first = render( 'bar', ITEMS.slice( 0, 1 ) );
	const second = render( 'bar', ITEMS.slice( 1 ) );
	const html = `<!doctype html><html><body><nav class="sgs-nav-bar-menu" data-sgs-nav-current-key="id:11"><ul>${ first }</ul></nav><nav class="sgs-nav-bar-menu" data-sgs-nav-current-key="id:11"><ul>${ second }</ul></nav></body></html>`;
	await page.route( 'http://sgs.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: html } ) );
	await page.goto( 'http://sgs.test/gifts/' );
	await page.addScriptTag( { content: helper } );
	const labels = await page.evaluate( ( sel ) => {
		document.querySelectorAll( 'nav' ).forEach( ( root ) => window.__cp.markCurrentLinks( root, sel ) );
		return [ ...document.querySelectorAll( '[aria-current="page"]' ) ].map( ( a ) => a.textContent.trim() );
	}, KINDS.bar.sel );
	const ok = 1 === labels.length && 'Shop' === labels[ 0 ];
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' }  split halves: the item the page chose wins over a link naming the page in the other half: [${ labels.join( ' | ' ) }]` );
	await page.close();
}
await browser.close();
process.exit( failed ? 1 : 0 );
