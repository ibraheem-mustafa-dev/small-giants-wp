// An icon's colour is what its shapes are drawn in, never a text colour none of them uses.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readVisitor } from '../lib/visitor-read.mjs';

const { chromium } = createRequire( path.join( process.env.SGS_NODE_PATH ?? process.env.NODE_PATH, 'x.js' ) )( 'playwright' );
const browser = await chromium.launch();
after( () => browser.close() );

const colourOf = async ( svg, colour = '#faf8f5' ) => {
	const p = await browser.newPage();
	await p.setContent( `<main style="color:${ colour }"><p>Free delivery</p>${ svg }</main>` );
	const read = await p.evaluate( readVisitor );
	await p.close();
	return read.items.find( ( i ) => 'icon' === i.kind )?.colour;
};
const LINE = ( stroke, more = '' ) => `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${ stroke }" stroke-width="2"${ more }><path d="M4 12h16"/></svg>`;

test( 'MUST FAIL: a line icon is its line\'s colour whatever the text colour is, and follows the text colour only where it says so', async () => {
	assert.equal( await colourOf( LINE( '#9c8b78' ) ), 'rgb(156, 139, 120)' );
	assert.equal( await colourOf( LINE( 'currentColor' ), '#141414' ), 'rgb(20, 20, 20)' );
} );

test( 'a filled icon is its fill, a two-colour icon both, a gradient by kind, and an icon with no shape the text colour', async () => {
	assert.equal( await colourOf( '<svg width="15" height="15" viewBox="0 0 24 24"><path fill="#25d366" d="M4 4h16v16H4z"/></svg>' ), 'rgb(37, 211, 102)' );
	assert.equal( await colourOf( '<svg width="15" height="15" viewBox="0 0 24 24"><path fill="#ff0000" stroke="#0000ff" d="M4 4h16v16H4z"/></svg>' ), 'rgb(0, 0, 255) and rgb(255, 0, 0)' );
	assert.equal( await colourOf( '<svg width="15" height="15" viewBox="0 0 24 24"><defs><linearGradient id="g7"><stop stop-color="red"/></linearGradient></defs><path fill="url(#g7)" d="M4 4h16v16H4z"/></svg>' ), 'gradient' );
	assert.equal( await colourOf( '<svg width="15" height="15" viewBox="0 0 24 24"><g/></svg>' ), 'rgb(250, 248, 245)' );
} );
