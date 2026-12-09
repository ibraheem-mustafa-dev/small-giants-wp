// The checkout's stacking width (data/part-look-modes.json sgsStackBelow, lib/part-look-modes.mjs from.stackBelow): the draft is resized
// and the narrowest width at which it draws its order summary beside its steps is written, so below it the clone stacks them as the
// draft does (lib/part-look-run.mjs::stackWidth). A planted page for the resize, planted readings for the rule: no draft, no site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-stack-width.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { stackWidth } from '../lib/part-look-run.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const BLOCK = 'woocommerce/checkout';
const SPEC = { anchors: {}, parts: { summary: { from: 'page', match: { tag: [ 'aside' ] } }, step: { from: 'page', match: { tag: [ 'section' ] } } } };
const page = ( css ) => `<!doctype html><head><style>body{margin:0}main{display:grid;grid-template-columns:1fr 300px;gap:20px}section{height:200px}aside{height:300px}${ css }</style></head><body><main><div><section>a</section><section>b</section></div><aside>s</aside></main></body>`;

let browser;
let tab;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	tab = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const widthOf = async ( css ) => {
	await tab.setViewportSize( { width: 1440, height: 900 } );
	await tab.setContent( page( css ) );
	return stackWidth( { page: tab, spec: SPEC, pages: {}, part: 'summary', of: 'step', settle: 0 } );
};

test( 'MUST FAIL: the narrowest width at which the summary sits beside the steps is found by resizing the page', async () => {
	assert.equal( await widthOf( '@media (max-width:1023px){main{grid-template-columns:1fr}}' ), 1024 );
	assert.equal( await widthOf( '@media (max-width:799.98px){main{grid-template-columns:1fr}}' ), 800 );
} );

test( 'a page that never draws the summary beside the steps, or always does, has no stacking width (negative control)', async () => {
	assert.equal( await widthOf( 'main{grid-template-columns:1fr}' ), null );
	assert.equal( await widthOf( '' ), null );
} );

const run = ( stacks ) => evaluateModes( { block: BLOCK, rules: MODES.blocks[ BLOCK ].rules.filter( ( r ) => 'sgsStackBelow' === r.setting ), rows: [ { attr_name: 'sgsStackBelow' } ], reads: {}, stacks } );

test( 'MUST FAIL: the checkout writes the draft\'s stacking width as its stack-below length', () => {
	const out = run( { 'summary|step': 1024 } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsStackBelow', '1024px' ] ] );
	assert.match( out.writes[ 0 ].evidence, /beside its step from 1024px/ );
} );

test( 'no stacking width writes nothing (negative control)', () => {
	assert.deepEqual( run( { 'summary|step': null } ).writes, [] );
	assert.equal( run( null ).settings.sgsStackBelow.code, 'notStacked' );
} );
