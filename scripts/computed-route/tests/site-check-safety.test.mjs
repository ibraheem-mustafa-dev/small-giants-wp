// The site check as a site run's last stage (Spec 48 §3.7): which run takes which checks (lib/site-run-site-check.mjs), and what keeps
// its form submissions harmless (lib/site-check-safety.mjs). The request rule is proven in a real headless Chromium against a small
// server of its own; no WordPress, no site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { guardContext, isLocalBase, isLocalCopy, mailNotHeld, refusedRequest } from '../lib/site-check-safety.mjs';
import { siteCheckStage } from '../lib/site-run-site-check.mjs';
import { pagesNamed } from '../lib/site-check-site.mjs';
import { SURFACE_STAGES } from '../lib/clone-surface.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const source = ( f ) => fs.readFileSync( new URL( `../${ f }`, import.meta.url ), 'utf8' );
const BASE = 'http://localhost:8190';
const LOCAL = { pluginDir: '//wsl.localhost/Ubuntu/var/www/local-x/wp-content/plugins/sgs-blocks' };
const reply = ( over = {} ) => () => `Notice: noise\nSGS-MAIL-HELD ${ JSON.stringify( { home: BASE, held: true, mailer: '/var/www/local-x/wp-includes/pluggable.php', webhook: '', ...over } ) }\n`;

test( 'MUST FAIL: a whole-site run ends with the site check, and a run of a few pages records it too', () => {
	const run = source( 'site-run.mjs' );
	assert.match( run, /const ALL_STAGES = \[[^\]]*'walk',[^\]]*SITE_CHECK \];/ );
	assert.match( run, /await siteCheckStage\( \{ repo: REPO, client, site, base, keys, only, dir, run \} \)/ );
	assert.ok( run.indexOf( 'siteCheckStage( {' ) > run.indexOf( 'custom-css-log.mjs' ), 'after the ranking, the last stage' );
	assert.equal( SURFACE_STAGES.at( -1 ), 'site-check', 'the surface command takes it' );
} );

const stage = async ( { only = null, base = BASE, checks = [], code = 0 } ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'site-check-stage-' ) );
	const calls = [];
	const run = async ( cmd, args ) => {
		calls.push( args );
		const out = args[ args.indexOf( '--out' ) + 1 ];
		fs.mkdirSync( out, { recursive: true } );
		fs.writeFileSync( path.join( out, 'result.json' ), JSON.stringify( { checks } ) );
		return { code, tail: '' };
	};
	return { got: await siteCheckStage( { repo: dir, client: 'c', site: 'local-x', base, keys: [ 'home', 'contact' ], only, dir, run } ), calls };
};

test( 'the whole site takes every check; a run of a few pages takes those pages\' links and forms only', async () => {
	const whole = await stage( {} );
	assert.ok( ! whole.calls[ 0 ].includes( '--only' ) && ! whole.calls[ 0 ].includes( '--pages' ) && ! whole.calls[ 0 ].includes( '--with-cart' ) );
	const few = await stage( { only: [ 'contact' ] } );
	assert.deepEqual( few.calls[ 0 ].slice( -4 ), [ '--only', 'links,forms', '--pages', 'home,contact' ], 'the run\'s surfaces, copies included' );
} );

test( 'a failed check fails the stage and is named; a site that is not a local copy is never checked', async () => {
	const failed = await stage( { code: 1, checks: [ { id: 'forms', status: 'fail', items: [ { status: 'fail', subject: 'form "apply" on page:apply' } ] }, { id: 'pages', status: 'pass', items: [] } ] } );
	assert.equal( failed.got.ok, false );
	assert.match( failed.got.detail, /^failed: forms 1 \(form "apply" on page:apply\); .*site-check\/result\.md$/ );
	const hosted = await stage( { base: 'https://example.invalid' } );
	assert.deepEqual( [ hosted.got.ok, hosted.got.na, hosted.calls.length ], [ true, true, 0 ] );
} );

test( 'a few pages are the rows the surfaces name; a run naming no page checks the front page', () => {
	const pages = [ { key: 'page:home', template: 'front-page', row: { postType: 'page', slug: 'home' } }, { key: 'page:contact', row: { postType: 'page', slug: 'contact' } } ];
	assert.deepEqual( pagesNamed( pages, [ 'contact' ], BASE ).map( ( p ) => p.key ), [ 'page:contact' ] );
	assert.deepEqual( pagesNamed( pages, [ 'header', 'mega-brands' ], BASE ).map( ( p ) => p.key ), [ 'page:home' ] );
} );

test( 'forms are submitted on a local copy only, with its mail proven held', () => {
	assert.deepEqual( [ BASE, 'http://127.0.0.1:8130', 'https://example.com', 'http://localhost.example.com' ].map( isLocalBase ), [ true, true, false, false ] );
	assert.equal( isLocalCopy( { target: LOCAL, base: BASE } ), true );
	assert.equal( isLocalCopy( { target: { pluginDir: undefined }, base: BASE } ), false, 'no wp-cli of its own' );
	assert.equal( mailNotHeld( { runPhp: reply(), base: BASE } ), null );
	assert.match( mailNotHeld( { runPhp: reply( { held: false } ), base: BASE } ), /does not hold its mail/ );
	assert.match( mailNotHeld( { runPhp: reply( { mailer: '/x/wp-content/plugins/smtp/mail.php' } ), base: BASE } ), /replaces wp_mail/ );
	assert.match( mailNotHeld( { runPhp: reply( { webhook: 'https://hooks.example.invalid/x' } ), base: BASE } ), /webhook/ );
	assert.match( mailNotHeld( { runPhp: reply( { home: 'http://localhost:8179' } ), base: BASE } ), /is at http:\/\/localhost:8179/ );
	assert.match( mailNotHeld( { runPhp: () => { throw new Error( 'wp: not found' ); }, base: BASE } ), /cannot be proven/ );
	assert.match( mailNotHeld( { runPhp: () => 'no marker', base: BASE } ), /cannot be proven/ );
} );

test( 'no order and no payment leaves the browser; a form, a basket line and a draft-order update pass', () => {
	const refused = ( method, url, body ) => !! refusedRequest( { method, url, body }, BASE );
	assert.ok( refused( 'POST', `${ BASE }/wp-json/wc/store/v1/checkout` ) );
	assert.ok( refused( 'POST', `${ BASE }/?rest_route=%2Fwc%2Fstore%2Fv1%2Fcheckout%2F12` ) );
	assert.ok( refused( 'POST', `${ BASE }/?wc-ajax=checkout` ) );
	assert.ok( refused( 'POST', `${ BASE }/checkout/order-pay/12/?key=k` ) );
	assert.ok( refused( 'POST', `${ BASE }/checkout/`, 'billing_first_name=a&woocommerce_checkout_place_order=1' ) );
	assert.ok( refused( 'POST', `${ BASE }/wp-json/wc/store/v1/batch`, '{"requests":[{"path":"\\/wc\\/store\\/v1\\/checkout"}]}' ) );
	assert.ok( refused( 'POST', 'https://api.stripe.example/v1/payment_intents' ) );
	assert.ok( ! refused( 'POST', `${ BASE }/wp-json/sgs-forms/v1/submit`, '{"formId":"contact"}' ) );
	assert.ok( ! refused( 'POST', `${ BASE }/wp-json/wc/store/v1/cart/add-item` ) );
	assert.ok( ! refused( 'PUT', `${ BASE }/wp-json/wc/store/v1/checkout?__experimental_calc_totals=true` ) );
	assert.ok( ! refused( 'GET', `${ BASE }/checkout/` ) );
	assert.ok( ! refused( 'GET', 'https://fonts.example/css' ) );
} );

test( 'the rule holds in a browser: the server never receives the order, and does receive the form', async () => {
	const got = [];
	const server = http.createServer( ( req, res ) => {
		got.push( `${ req.method } ${ req.url }` );
		res.setHeader( 'content-type', 'text/html' );
		res.end( '<p>ok</p>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const base = `http://127.0.0.1:${ server.address().port }`;
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const context = await browser.newContext( { serviceWorkers: 'block' } );
		const stopped = [];
		await guardContext( context, base, stopped );
		const page = await context.newPage();
		await page.goto( base );
		await page.evaluate( async () => {
			const send = ( url, init ) => fetch( url, { method: 'POST', body: '{}', ...init } ).catch( () => null );
			await send( '/wp-json/sgs-forms/v1/submit' );
			await send( '/wp-json/wc/store/v1/checkout' );
			await send( '/wp-json/wc/store/v1/checkout', { headers: { 'X-HTTP-Method-Override': 'PUT' } } );
			await send( '/?wc-ajax=checkout' );
		} );
		await page.setContent( `<form method="post" action="${ base }/checkout/order-pay/3/"><button name="woocommerce_pay" value="1">Pay</button></form>` );
		await page.click( 'button' );
		await page.waitForTimeout( 500 );
		assert.deepEqual( got.filter( ( g ) => g.startsWith( 'POST' ) ), [ 'POST /wp-json/sgs-forms/v1/submit', 'POST /wp-json/wc/store/v1/checkout' ], 'the second is the draft-order update' );
		assert.equal( stopped.length, 3 );
	} finally {
		await browser.close();
		server.close();
	}
} );

test( 'site-check.mjs guards every browser context and proves the mail held before it submits', () => {
	const src = source( 'site-check.mjs' );
	assert.equal( src.split( 'browser.newContext(' ).length, 2, 'one place makes contexts' );
	assert.ok( src.indexOf( 'await guardContext( context, base, stopped );' ) > src.indexOf( 'browser.newContext(' ) );
	assert.ok( src.indexOf( 'if ( notSubmitted() ) {' ) > 0 && src.indexOf( 'if ( notSubmitted() ) {' ) < src.indexOf( 'await formItem(' ) );
} );
