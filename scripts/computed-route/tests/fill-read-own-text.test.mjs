// A text block's look is read off its own element when that element holds words of its own (lib/fill-read-collect.mjs::collectMany):
// `<p><b>Vegan base:</b> no eggs…</p>` is one sgs/text (structural.inlineText) whose first text is the bold lead-in, and the walker's
// first-text reading wrote fontWeight 700 for the whole paragraph (Mama's Help, 2026-11-19). MUST FAIL on the read before it. Must
// NOT fire on an element with no words of its own (a link wrapping a styled label keeps the label's look). Served local draft,
// no site. Mutation list: tests/fixtures/fill-read-own-text/mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>
<p class="mix" style="font-weight:400;font-size:16px"><b style="font-size:16px">Vegan base:</b> no eggs or dairy.</p>
<a class="wrap" href="#" style="font-weight:400"><span style="font-weight:700">Label</span></a>
<a class="spaced" href="#" style="font-weight:400">
	<span style="font-weight:700">Label</span>
</a>
<span class="filled" style="font-weight:700"><span class="sc-interp">Home</span></span>
<p class="filled-mix" style="font-weight:400"><b>Vegan base:</b> <span class="sc-interp">no eggs</span></p>
<a class="styled" href="#" style="font-weight:400"><span class="sc-interp" data-dc-tpl="9" style="font-weight:700">Label</span></a>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/text', draftRef: '.mix', attributes: {} },
	{ name: 'sgs/button', draftRef: '.wrap', attributes: {} },
	{ name: 'sgs/button', draftRef: '.spaced', attributes: {} },
	{ name: 'sgs/text', draftRef: '.filled', attributes: {} },
	{ name: 'sgs/text', draftRef: '.filled-mix', attributes: {} },
	{ name: 'sgs/button', draftRef: '.styled', attributes: {} },
] } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-own-text-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const weight = ( id ) => read.widths[ 1440 ][ id ].styles[ 'font-weight' ];

test( 'MUST FAIL: a paragraph with its own words beside a bold lead-in reads its own weight', () => {
	assert.equal( weight( '1:' ), '400', 'MUST FAIL: the paragraph is not bold' );
} );

test( 'negative control: a link with no words of its own keeps its label\'s look', () => {
	assert.equal( weight( '2:' ), '700' );
	assert.equal( weight( '3:' ), '700', 'white space around the label is no words of its own' );
} );

// The draft runtime wraps every `{{ value }}` in a bare `<span class="sc-interp">`, so a label filled from the draft's data holds no text node.
// Real case: the Indus drawer rows (2026-12-20), whose names counted as wordless and took the row number's 14px gold style.
test( 'MUST FAIL: words the draft fills in from its data are the element\'s own words', () => {
	assert.equal( read.widths[ 1440 ][ '4:' ].textLines, 1 );
	assert.equal( weight( '5:' ), '400', 'the paragraph is not bold' );
} );

test( 'negative control: a span the draft itself draws is no filled-in word, whatever its class', () => {
	assert.equal( weight( '6:' ), '700' );
	assert.equal( read.widths[ 1440 ][ '6:' ].textLines, undefined );
} );

// `words` and `textLines` of an element read for its own look cover the elements inside it; `directText` is whether the words sit in the
// element itself (lib/fill-text-home.mjs::textOpen judges a block's root by it).
test( 'MUST FAIL: directText tells words in the element from words of the elements inside it', () => {
	const main = read.widths[ 1440 ][ '0:' ];
	assert.ok( main.textLines >= 1, 'the container is read for its own look, so its text lines cover what is inside it' );
	assert.equal( main.directText, false, 'no text node sits directly in the container' );
	assert.equal( read.widths[ 1440 ][ '1:' ].directText, true, 'the paragraph holds its own words' );
	assert.equal( read.widths[ 1440 ][ '4:' ].directText, true, 'a value the draft fills in is the element\'s own' );
	assert.equal( read.widths[ 1440 ][ '2:' ].directText, undefined, 'a link read by its first text records neither' );
} );
