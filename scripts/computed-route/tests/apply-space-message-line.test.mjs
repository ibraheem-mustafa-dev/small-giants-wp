// The space over a message line that is empty until it speaks (a form field's error): the rule must leave the empty line alone.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const { chromium } = await loadChromium();
const browser = await chromium.launch();
after( () => browser.close() );

const field = ( line ) => `<div class="f"><p class="sgs-ff__label">Trading name</p>${ line }</div><p id="next">Next field</p>`;
const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 600, height: 400 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}p{margin:0}.sgs-ff__error{display:block}${ css }</style>${ body }` );
	return p;
};
const closed = async ( attrs ) => {
	const said = field( `<span class="sgs-ff__error"${ attrs }>Please fill this in</span>` );
	const d = await page( '.sgs-ff__error{margin-top:8px}', said );
	const l = await page( '', said );
	const rules = [];
	await closeSpaces( { draft: d, live: l, roots: [ { key: 'f', draft: '.f', live: '.f' } ], rules } );
	const texts = rules.map( ruleText );
	// The same field at rest, its line empty, with what was kept.
	const rest = await page( texts.map( ( r ) => r.replace( /^&/, '.f' ) ).join( ' ' ), field( `<span class="sgs-ff__error"${ attrs }></span>` ) );
	const at = await rest.evaluate( () => document.getElementById( 'next' ).getBoundingClientRect().y );
	await Promise.all( [ d, l, rest ].map( ( p ) => p.close() ) );
	return { texts, at };
};

test( 'MUST FAIL: an error line\'s space is not drawn while the field has no error', async () => {
	const { texts, at } = await closed( ' role="alert" aria-live="polite"' );
	assert.deepEqual( texts, [ '.sgs-ff__error:not(:empty){margin-top:8px}' ] );
	assert.equal( at, 20 );
} );

test( 'control: a line that is no message keeps the plain rule', async () => {
	assert.deepEqual( ( await closed( '' ) ).texts, [ '.sgs-ff__error{margin-top:8px}' ] );
} );
