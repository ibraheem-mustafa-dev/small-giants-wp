// What the automatic word check leaves out, and what it must not (lib/auto-walk.mjs::autoPair, soonWords). MUST FAIL: an open mega menu the
// draft closes when the page scrolls was compared with the draft's whole home page, hundreds of false missing words (Eye Care and Indus,
// 2026-12-20); and a "Glasses SOON" entry, which the route drops on purpose (Bean, 2026-10-09), was reported missing on every walk.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { autoPair, collectAutoOn, soonWords, wordsRead } from '../lib/auto-walk.mjs';

const { chromium } = await import( new URL( '../../computed-route/node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const CFG = { auto: { root: { draft: '#menu', live: '#menu' } } };
const read = async ( menu, side = 'draft', cfg = CFG ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body><p>Home page words that are no part of the menu</p>${ menu }</body></html>` );
	const out = await collectAutoOn( page, side, cfg );
	await page.close();
	return out;
};
const menu = ( inner, shown = true ) => `<div id="menu" style="${ shown ? '' : 'display:none' }">${ inner }</div>`;
const LINKS = '<a href="#a">Frames</a> <a href="#b">Lenses</a>';
const keys = ( r ) => r.diffs.map( ( x ) => x.key );

test( 'a menu one side closes is one row, not its page compared with the other side\'s menu', async () => {
	const r = autoPair( await read( menu( LINKS, false ) ), await read( menu( LINKS ), 'live' ), CFG, true );
	assert.deepEqual( r.diffs, [ { kind: 'auto', key: 'surface-shown', draft: 'closed', live: 'open' } ] );
} );

test( 'a menu both sides close is nothing once scrolled, and a row in any other state, where it was never read', async () => {
	const d = await read( menu( LINKS, false ) );
	assert.deepEqual( autoPair( d, d, CFG, true ).diffs, [] );
	assert.deepEqual( keys( autoPair( d, d, CFG ) ), [ 'surface-shown' ] );
} );

test( 'a menu both sides show is compared word by word, and a page with no root is read whole', async () => {
	const r = autoPair( await read( menu( LINKS ) ), await read( menu( '<a href="#a">Frames</a>' ), 'live' ), CFG, true );
	assert.deepEqual( keys( r ), [ 'text-missing "lenses"' ] );
	const whole = await read( menu( LINKS ), 'draft', {} );
	assert.equal( whole.rootGone, false );
	assert.ok( whole.words.length > 8 );
} );

test( 'a coming-soon entry with no link is no missing text; a link, another chip and other words are', async () => {
	const live = await read( menu( LINKS ), 'live' );
	const missing = async ( extra ) => keys( autoPair( await read( menu( `${ LINKS } ${ extra }` ) ), live, CFG ) ).filter( ( k ) => k.startsWith( 'text-missing' ) );
	assert.deepEqual( await missing( '<span>Glasses <em>SOON</em></span>' ), [] );
	assert.equal( ( await missing( '<a href="#g">Glasses <em>SOON</em></a>' ) ).length, 1 );
	assert.equal( ( await missing( '<span>Glasses <em>NEW</em></span>' ) ).length, 1 );
	assert.equal( ( await missing( '<span>Size guide</span>' ) ).length, 1 );
	assert.equal( soonWords( [ { t: 'Coming' }, { t: 'soon' } ] ), true );
} );

test( 'MUST FAIL: a surface one side never showed has no words to list as missing', async () => {
	const open = await read( menu( LINKS ), 'live' );
	const closed = await read( menu( LINKS, false ) );
	assert.deepEqual( [ wordsRead( closed, open ), wordsRead( open, closed ), wordsRead( open, open ), wordsRead( null, null ) ], [ false, false, true, true ] );
} );

test( 'MUST FAIL: a page whose header the site prints as a template part is read whole, header and content', async () => {
	const { surfaceRoots } = await import( new URL( '../../computed-route/lib/fill-config.mjs', import.meta.url ).href );
	const refs = [ 'cr-ref-pg-0', 'cr-ref-pg-1' ];
	const roots = surfaceRoots( refs.map( ( r, i ) => ( { parent: null, targets: [], node: { draftRef: `#d${ i }` } } ) ), refs.map( ( r ) => ( { name: 'sgs/container', attributes: { className: r } } ) ) );
	const live = ( head ) => read( `<div class="site">${ head }<main class="cr-ref-pg-1">Checkout</main></div>`, 'live', { auto: { root: roots } } );
	for ( const head of [ '<div class="wp-block-template-part"><div class="cr-ref-pg-0">Basket</div></div>', '<div class="cr-ref-pg-0">Basket</div>' ] ) {
		const r = await live( head );
		assert.deepEqual( [ r.rootGone, r.words.map( ( w ) => w.t ) ], [ false, [ 'basket', 'checkout' ] ], head );
	}
	assert.equal( ( await live( '' ) ).rootGone, true, 'negative control: a page with no header at all is not the surface' );
} );
