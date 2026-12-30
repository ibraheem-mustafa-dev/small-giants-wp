// A space another sheet forces (`!important`): the last pass writes no `!important`, so it moves the first part inside the forced one.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const row = '<div class="root"><p class="sgs-x__field">Mobile</p><div class="sgs-x__row"><label class="lab"><input type="checkbox" aria-label="Create an account"></label></div><p class="sgs-x__next">Payment</p></div>';
const run = async ( draft, clone, body = row ) => {
	const open = async ( css ) => {
		const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
		await p.setContent( `<style>body{margin:0;font:16px/20px Arial}p{margin:0}label{display:block}input{display:block;width:20px;height:20px;margin:0}${ css }</style>${ body }` );
		return p;
	};
	const [ d, l ] = [ await open( draft ), await open( clone ) ];
	const [ rules, said ] = [ [], [] ];
	const found = await closeSpaces( { draft: d, live: l, roots: [ { key: 'r', draft: '.root', live: '.root' } ], rules, log: ( line ) => said.push( line ) } );
	await d.close();
	await l.close();
	return { rules: rules.map( ruleText ), said, worst: Math.max( 0, ...Object.values( found.off.r ) ) };
};
const forced = '.root .sgs-x__row{margin-top:16px !important}';

test( 'MUST FAIL: a forced margin over a row is closed by a margin on the first part inside it', async () => {
	const { rules, worst } = await run( '.sgs-x__row{margin-top:14px}', forced );
	assert.deepEqual( rules, [ '.sgs-x__row .lab{margin-top:-2px}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'MUST FAIL: the same where the row has a padding, so the two margins do not touch', async () => {
	const { rules, worst } = await run( '.sgs-x__row{margin-top:14px;padding-top:1px}', `${ forced }.sgs-x__row{padding-top:1px}` );
	assert.equal( rules.length, 1 );
	assert.ok( ! rules[ 0 ].includes( 'important' ) );
	assert.ok( worst <= 0.75 );
} );

test( 'negative control: a margin nothing forces is closed on the outermost part, as before', async () => {
	assert.deepEqual( ( await run( '.sgs-x__row{margin-top:14px}', '.sgs-x__row{margin-top:16px}' ) ).rules, [ '.sgs-x__row{margin-top:14px}' ] );
} );

test( 'MUST FAIL: a try another rule beats says which rule', async () => {
	const words = '<div class="root"><p class="sgs-x__field">Mobile</p><p class="sgs-x__row">Payment</p></div>';
	const { rules, said } = await run( '.root .sgs-x__row{margin-top:14px}', forced, words );
	assert.ok( ! rules.join().includes( 'important' ) );
	assert.ok( said.some( ( l ) => l.includes( '.sgs-x__row{margin-top:14px} changes nothing, .root .sgs-x__row{margin-top:16px !important} beats it' ) ), said.join( '\n' ) );
} );
