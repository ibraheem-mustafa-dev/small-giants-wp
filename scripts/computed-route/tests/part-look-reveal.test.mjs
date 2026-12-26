// A part drawn only after a press (`revealedBy`): the card a folded summary bar opens is read after the bar is pressed, never from
// whatever follows the closed bar, and the page is left closed.
// Run: node --test tests/part-look-reveal.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readReveal } from '../lib/part-look-reveal.mjs';
import { findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';
import { tplKeyOf } from '../../parity/lib/collect.mjs';

const wc = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const spec = { parts: { bar: { from: 'page', match: { tag: [ 'button' ], scope: 'page' }, pick: 'first' }, panel: { ...wc.parts[ 'summary-panel' ], fromPart: 'bar', revealedBy: 'bar' } } };
const names = [ 'bar', 'panel' ];
const PAD = 'padding: 16px; border: 2px solid rgb(58, 42, 34)';
// A bar that inserts its card when pressed, a bar that unhides one, and a bar that opens nothing.
const inserted = `<div><button onclick="const n = this.nextElementSibling; if ( n.id === 'card' ) n.remove(); else this.insertAdjacentHTML( 'afterend', '<div id=card style=&quot;${ PAD }&quot;>item</div>' )">Show</button><form>fields</form></div>`;
const unhidden = `<div><button onclick="const n = this.nextElementSibling; n.hidden = ! n.hidden">Show</button><div hidden style="${ PAD }">item</div></div>`;
const nothing = '<div><button>Show</button><form style="padding: 16px">fields</form></div>';

const { chromium } = await loadChromium();
const browser = await chromium.launch();
test.after( () => browser.close() );

const read = async ( html ) => {
	const page = await browser.newPage();
	await page.setContent( html );
	const ask = { spec, names, props: [ 'padding-top' ], keyOf: tplKeyOf.toString() };
	const found = await page.evaluate( findPartsInPage, { ...ask, pxTol: PX_TOL } );
	await readReveal( { page, found, ...ask, settleMs: 50 } );
	const after = await page.evaluate( () => document.body.innerText );
	await page.close();
	return { found, after };
};

test( 'MUST FAIL: the card a press inserts is read, and the press is undone', async () => {
	const { found, after } = await read( inserted );
	assert.equal( found.panel.length, 1 );
	assert.equal( found.panel[ 0 ].styles[ 'padding-top' ], '16px' );
	assert.doesNotMatch( after, /item/ );
} );

test( 'a card the press unhides is read the same', async () => {
	const { found } = await read( unhidden );
	assert.equal( found.panel[ 0 ]?.styles[ 'padding-top' ], '16px' );
} );

test( 'negative control: what already follows a bar that opens nothing is not its card', async () => {
	const { found } = await read( nothing );
	assert.equal( found.panel.length, 0 );
} );
