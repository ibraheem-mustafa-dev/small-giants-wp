// A draft types its required star with a space before it (" *"): that space is space, not part of the star, so a star our label sets
// off by a margin of the same width stands right.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const { chromium } = await loadChromium();
const browser = await chromium.launch();
after( () => browser.close() );

const closed = async ( star, css ) => {
	const open = async ( style, body ) => {
		const p = await browser.newPage( { viewport: { width: 600, height: 400 } } );
		await p.setContent( `<style>body{margin:0;font:10px/20px Arial}${ style }</style><div class="f">${ body }</div>` );
		return p;
	};
	const d = await open( '', `<span>Team</span><span>${ star }</span>` );
	const l = await open( css, '<span class="sgs-ff__label">Team<span class="sgs-ff__star">*</span></span>' );
	const rules = [];
	await closeSpaces( { draft: d, live: l, roots: [ { key: 'f', draft: '.f', live: '.f' } ], rules } );
	await Promise.all( [ d, l ].map( ( p ) => p.close() ) );
	return rules.map( ruleText );
};

test( 'MUST FAIL: a star set off by a typed space keeps its margin', async () => {
	assert.deepEqual( await closed( ' *', '.sgs-ff__star{margin-left:2.8px}' ), [] );
} );

test( 'control: a star the draft types against its word loses the margin', async () => {
	assert.deepEqual( await closed( '*', '.sgs-ff__star{margin-left:2.8px}' ), [ '.sgs-ff__star{margin-left:0}' ] );
} );
