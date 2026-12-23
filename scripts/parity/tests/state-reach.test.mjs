// lib/state-reach.mjs::readStates reads what forcing each element's whole chain reads (devtools.mjs::forcedPseudo), forcing
// only where a style rule or a browser look can react, once for elements that share their triggering elements, and fails
// where a state it skipped changes something.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { forcedPseudo, openDevtools } from '../lib/devtools.mjs';
import { readStates } from '../lib/state-reach.mjs';
import { hoverStyles, resolveFinder, HOVER_PROPS } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );
const RESOLVE = resolveFinder.toString();
const PROPS = [ ...HOVER_PROPS, 'border-top-style' ];

const PAGE = `<style>
	.card:hover .title { color: rgb(1, 0, 0) }
	.card:hover .sub { opacity: .5 }
	.sib:hover ~ .after { color: rgb(2, 0, 0) }
	.not:not(:hover) .inner { opacity: .9 }
	.nest { & .deep:hover { opacity: .4 } }
	.late:hover { @media all { color: rgb(3, 0, 0) } }
	.either:is(:hover, :focus-visible) .leaf { color: rgb(4, 0, 0) }
	.wrap:has(.go:hover) h3 { color: rgb(5, 0, 0) }
	.press:active { opacity: .3 }
	.own { color: rgb(6, 0, 0) }
	@media (max-width: 1px) { .never:hover { color: rgb(7, 0, 0) } }
</style>
<div class="card"><b class="title">Title</b><i class="sub">Sub</i></div>
<p class="sib">one</p><p class="after">two</p>
<div class="not"><span class="inner">x</span></div>
<div class="nest"><span class="deep">deep</span></div>
<p class="late">late</p>
<div class="either"><span class="leaf">leaf</span></div>
<div class="wrap"><h3>head</h3><span class="go">go</span></div>
<p class="press">press</p>
<a class="bare" href="#a">bare link</a> <a class="own" href="#b">own link</a> <button class="push">push</button>
<p class="plain">plain</p><p class="never">never</p>`;

const NAMES = [ '.card', '.title', '.sub', '.sib', '.after', '.inner', '.deep', '.late', '.either', '.leaf', 'h3', '.go', '.press', '.bare', '.own', '.push', '.plain', '.never' ];

const open = async ( browser ) => {
	const page = await browser.newPage();
	await page.setContent( PAGE );
	const cdp = await openDevtools( page );
	const forces = { n: 0 };
	const send = cdp.send.bind( cdp );
	cdp.send = ( method, params ) => {
		'CSS.forcePseudoState' === method && params.forcedPseudoClasses.length && forces.n++;
		return send( method, params );
	};
	const read = ( finder ) => () => page.evaluate( hoverStyles, [ finder, PROPS, RESOLVE, PAINT_SRC ] );
	const requests = NAMES.map( ( finder ) => ( { name: finder, finder, aim: null, read: read( finder ), declare: async () => {} } ) );
	return { page, cdp, forces, requests };
};

test( 'every state reads as forcing each element reads it, with fewer forced', async () => {
	const browser = await chromium.launch();
	try {
		const { page, cdp, forces, requests } = await open( browser );
		for ( const state of [ 'hover', 'active' ] ) {
			const long = [];
			for ( const r of requests ) {
				long.push( await forcedPseudo( cdp, page, r.finder, RESOLVE, [ state ], r.read ) );
			}
			const full = forces.n;
			forces.n = 0;
			const got = await readStates( cdp, page, RESOLVE, state, requests, { sample: 1000 } );
			assert.deepEqual( got, long, state );
			assert.ok( forces.n < full / 2, `${ state }: ${ forces.n } forced, ${ full } the long way` );
			forces.n = 0;
			// Every skipped and shared read forced the long way too.
			assert.deepEqual( await readStates( cdp, page, RESOLVE, state, requests, { sample: 1 } ), long, `${ state }, all checked` );
			forces.n = 0;
		}
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: a skipped state that changes something stops the read', async () => {
	const browser = await chromium.launch();
	try {
		const { page, cdp, requests } = await open( browser );
		// The rules are hidden from the reader, so it skips states that do change things.
		await page.evaluate( () => Object.defineProperty( document, 'styleSheets', { get: () => [] } ) );
		await assert.rejects( readStates( cdp, page, RESOLVE, 'hover', requests.filter( ( r ) => '.title' === r.name ) ), /state rules missed a change: \.title :hover/ );
	} finally {
		await browser.close();
	}
} );
