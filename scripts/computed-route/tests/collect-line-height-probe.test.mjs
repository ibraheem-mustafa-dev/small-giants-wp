// The walker's `line-height: normal` read (scripts/parity/lib/collect.mjs::collectPair) is the px height of the line the element paints.
// It probed the text 'Hg', so a label holding a glyph its font lacks (an arrow, a symbol, an emoji) read the primary font's line
// where the page paints the taller line of the fallback font (Mama's order-confirmation button 'Send one' + arrow: 19px read,
// 21px painted, MM-145). The probe now holds the carrier's own first line of text. Headless Chromium on local HTML (no site).
// Labels are the clones' own (Mama's 'Send message →', 'In your basket ✓', 'Build your box →'; Eye Care's '✓'; Indus's trade button).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROPS, resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const px = ( v ) => `${ Math.round( v * 100 ) / 100 }px`;
// The read line-height of #t and the height of the line box it paints (the height of #m, the same markup with an explicit
// reference: a block of the same font whose only content is the text's first line, measured by the browser itself).
async function read( html, { width = 800, ref } = {} ) {
	const page = await browser.newPage( { viewport: { width, height: 600 } } );
	await page.setContent( `<!doctype html><body style="margin:0;width:${ width }px">${ html }</body>` );
	const got = await page.evaluate( collectPair, [ '#t', DEFAULT_PROPS, resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	const painted = await page.evaluate( ( sel ) => document.querySelector( sel ).getBoundingClientRect().height, ref || '#t' );
	await page.close();
	return { lh: got.styles[ 'line-height' ], painted: px( painted ) };
}
const FONT = 'font:16px/normal Arial;padding:0;border:0;margin:0';
// Glyphs Arial lacks (an envelope, an emoji): the fallback font makes the painted line box taller than "Hg" in Arial.
const FALLBACK = '\u{1F4E8}\u{1F600}';

test( 'the label of MM-145 (label + arrow icon in two spans, glyphs the font lacks) reads the line box it paints', async () => {
	const { lh, painted } = await read( `<a id="t" style="display:block;${ FONT }"><span>Send one</span> <span>→ ${ FALLBACK }</span></a>` );
	assert.equal( lh, painted );
} );

test( 'the fallback line really is taller than the "Hg" line, so the test can tell the two reads apart', async () => {
	const plain = await read( `<a id="t" style="display:block;${ FONT }">Send one</a>` );
	const fallback = await read( `<a id="t" style="display:block;${ FONT }">Send one ${ FALLBACK }</a>` );
	assert.ok( parseFloat( fallback.lh ) > parseFloat( plain.lh ), `fallback ${ fallback.lh } against plain ${ plain.lh }` );
	assert.equal( fallback.lh, fallback.painted );
} );

test( 'Mama\'s button labels with a symbol: the read is the painted line, whatever the symbol', async () => {
	for ( const label of [ 'Send message →', 'In your basket ✓', 'Build your box →', `Send one → ${ FALLBACK }` ] ) {
		const { lh, painted } = await read( `<button id="t" style="display:block;${ FONT };background:none"><span>${ label }</span></button>` );
		assert.equal( lh, painted, label );
	}
} );

test( 'Eye Care\'s tick on its own line (a div of a large font) reads the line it paints', async () => {
	const { lh, painted } = await read( '<div id="t" style="font:32px/normal Arial;margin:0;padding:0">✓</div>' );
	assert.equal( lh, painted );
} );

test( 'control: Indus\'s plain trade button label reads the same line as before (no fallback glyph)', async () => {
	const { lh, painted } = await read( `<a id="t" style="display:block;${ FONT }">Become a Trade Customer</a>` );
	const hg = await read( `<a id="t" style="display:block;${ FONT }">Hg</a>` );
	assert.equal( lh, painted );
	assert.equal( lh, hg.lh, 'the same height as the old "Hg" probe' );
} );

test( 'control: a numeric line-height is left alone (no probe)', async () => {
	const { lh } = await read( `<a id="t" style="display:block;font:16px/1.5 Arial;padding:0">Send one ${ FALLBACK }</a>` );
	assert.equal( lh, '24px' );
} );

test( 'a paragraph reads the line of its first line of text: a fallback glyph on the second line does not change it', async () => {
	const html = ( text ) => `<p id="t" style="${ FONT };width:110px">${ text }</p>`;
	const firstLinePlain = await read( html( `aaaa bbbb cccc dddd ${ FALLBACK }` ), { width: 110, ref: '#t' } );
	const reference = await read( `<a id="t" style="display:block;${ FONT }">aaaa bbbb</a>` );
	assert.equal( firstLinePlain.lh, reference.lh, 'the first line is plain text: it reads the plain line' );
	const firstLineFallback = await read( html( `${ FALLBACK } aaaa bbbb cccc dddd` ), { width: 110 } );
	const fallbackRef = await read( `<a id="t" style="display:block;${ FONT }">${ FALLBACK }</a>` );
	assert.equal( firstLineFallback.lh, fallbackRef.lh, 'a fallback glyph on the first line reads the taller line' );
} );
