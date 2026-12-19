// A draft's runtime draws the words its logic fills in inside a bare element the template does not name (`<span>2</span>` inside the count's
// disc). The smallest match of a part is then the template's own element, so the disc's ground and size are read and not the digit's none.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

let browser;
before( async () => {
	browser = await ( await loadChromium() ).chromium.launch();
} );
after( () => browser?.close() );

const read = async ( html, text = 'count' ) => {
	const page = await browser.newPage();
	await page.setContent( html );
	const spec = { anchors: {}, parts: { count: { from: 'page', match: { text }, smallest: true } } };
	const found = await page.evaluate( findPartsInPage, { spec, names: [ 'count' ], props: READ_PROPS, pages: {}, pxTol: 2 } );
	await page.close();
	return found.count.map( ( i ) => i.styles[ 'background-color' ] );
};
const DISC = 'display:flex;min-width:24px;height:24px;background:rgb(58, 42, 34);color:#fff';

test( 'MUST FAIL: the count read is the disc the template draws, not the bare span holding its digit', async () => {
	assert.deepEqual( await read( `<button data-dc-tpl="1">Orders<span data-dc-tpl="2" style="${ DISC }"><span>2</span></span></button>` ), [ 'rgb(58, 42, 34)' ] );
} );

test( 'an element the template names itself, or a digit beside other words, stays the smallest', async () => {
	assert.deepEqual( await read( `<button data-dc-tpl="1"><span data-dc-tpl="2" style="${ DISC }"><span data-dc-tpl="3">2</span></span></button>` ), [ 'rgba(0, 0, 0, 0)' ] );
	assert.deepEqual( await read( `<p data-dc-tpl="1" style="${ DISC }">Hello <span>Aisha</span></p>`, 'words' ), [ 'rgba(0, 0, 0, 0)' ], 'a name beside other words is not the whole line' );
} );
