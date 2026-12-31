// lib/apply-space.mjs: a view's draft is read once, and the closing check and the check after the write judge against that reading, so
// what the draft does by itself (a slider on a timer) cannot keep or drop a rule.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { measureSurfaces, ruleText, spaceRead } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}p{margin:0}${ css }</style>${ body }` );
	return p;
};
const BODY = '<div class="sc-host" data-sc-name="P"><div data-dc-tpl="1" class="root"><p class="sgs-x__a">One</p><p class="sgs-x__b">Two</p><p class="sgs-x__c">Three</p></div></div>';
const SURFACE = { name: 's', postId: 1, pairs: [ { ref: 'r', tpl: 'P/1#0', live: '.root' } ] };

// A draft whose last word stands somewhere else every time it is read, and the number of times each opened view read it.
const moving = () => {
	const reads = [];
	let at = 0;
	const views = async ( { visit } ) => {
		const [ draft, live ] = [ await page( '.sgs-x__b{margin-top:8px}', BODY ), await page( '', BODY ) ];
		const opened = reads.push( 0 ) - 1;
		const counted = { evaluate: async ( fn, arg ) => {
			if ( fn === spaceRead ) {
				reads[ opened ]++;
				at += 10;
				await draft.evaluate( ( n ) => ( document.querySelector( '.sgs-x__c' ).style.marginTop = `${ n }px` ), at );
			}
			return draft.evaluate( fn, arg );
		} };
		await visit( { draft: counted, live, view: 'rest' } );
		await Promise.all( [ draft.close(), live.close() ] );
	};
	return { reads, views };
};
const measure = ( views, how ) => measureSurfaces( { surfaces: [ SURFACE ], blocks: { 1: { blocks: { r: { block: 'sgs/x' } } } }, launch: async () => ( { close: async () => {} } ), site: 'local-x', widths: [ 1440 ], views, ...how } );

test( 'MUST FAIL: each opened view reads the draft once, and the check after the write reads it not at all', async () => {
	const first = moving();
	const found = await measure( first.views, {} );
	assert.ok( found.s.rules.map( ruleText ).includes( '.sgs-x__b{margin-top:8px}' ), found.s.rules.map( ruleText ).join( ' ' ) );
	assert.ok( first.reads.length >= 2, 'the view is opened to correct and again to check' );
	assert.deepEqual( first.reads, first.reads.map( () => 1 ) );

	const written = moving();
	const reread = await measure( written.views, { measure: true, held: found } );
	assert.deepEqual( written.reads, [ 0 ] );
	assert.ok( reread.s.off[ 'r 1440 rest' ] );
} );
