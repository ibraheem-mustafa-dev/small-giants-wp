// The words inside a closed fold are in the page and not on show; the words of an open one, and of a part with no box of its own, are.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readVisitor } from '../lib/visitor-read.mjs';

const { chromium } = createRequire( path.join( process.env.SGS_NODE_PATH ?? process.env.NODE_PATH, 'x.js' ) )( 'playwright' );
const browser = await chromium.launch();
after( () => browser.close() );

const said = async ( body ) => {
	const p = await browser.newPage();
	await p.setContent( `<main>${ body }</main>` );
	const read = await p.evaluate( readVisitor );
	await p.close();
	return JSON.stringify( read );
};

test( 'MUST FAIL: a closed fold shows its title alone; an open one shows both', async () => {
	const fold = ( open ) => `<details${ open }><summary>Have these ready</summary><div style="background:#eee;padding:4px"><p>Your VAT number</p></div></details>`;
	const [ shut, wide ] = [ await said( fold( '' ) ), await said( fold( ' open' ) ) ];
	assert.match( shut, /Have these ready/ );
	assert.doesNotMatch( shut, /Your VAT number/ );
	assert.match( wide, /Your VAT number/ );
} );

test( 'control: words in a wrapper that draws no box of its own are read', async () => {
	assert.match( await said( '<div style="display:contents">Free delivery</div>' ), /Free delivery/ );
} );
