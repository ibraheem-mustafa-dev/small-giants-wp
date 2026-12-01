// The draft read counts the lines an element's text renders on (lib/fill-read-collect.mjs::collectMany, `textLines`), so
// lib/fill-centred-line.mjs knows a box holds one line before it centres that line with a line height. Real case: the
// 2026-11-28 Mama's Munches gifts step number, one digit in a 52px flex disc. Served local draft, no site. Mutation list:
// tests/fill-read-text-lines.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const DISC = 'width:52px;height:52px;border-radius:999px;border:2px solid #3A2A22;display:flex;align-items:center;justify-content:center;font-size:24px';
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font-family:sans-serif}</style></head><body><main>
<div class="disc" style="${ DISC }">1</div>
<div class="two" style="width:120px;font-size:16px;line-height:20px">Baked fresh for her and with her</div>
<div class="mixed" style="width:400px;font-size:16px">One <b>bold</b> line</div>
<div class="wrap"><span class="inner">Words in a child</span></div>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/text', draftRef: '.disc', attributes: {} },
	{ name: 'sgs/text', draftRef: '.two', attributes: {} },
	{ name: 'sgs/text', draftRef: '.mixed', attributes: {} },
	{ name: 'sgs/container', draftRef: '.wrap', attributes: {} },
] } ];

let served;
let read;
let ids;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-text-lines-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	const nodes = skeletonNodes( TREE );
	ids = Object.fromEntries( nodes.map( ( n ) => [ n.node.draftRef, `${ n.index }:` ] ) );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
} );
after( () => served?.close() );
const lines = ( sel, w = 1440 ) => read.widths[ w ][ ids[ sel ] ].textLines;

test( 'MUST FAIL: the read counts one line in a centred disc, several in a box its words wrap in, and one across inline children', () => {
	for ( const w of [ 375, 768, 1440 ] ) {
		assert.equal( lines( '.disc', w ), 1, `the disc at ${ w }` );
		assert.ok( lines( '.two', w ) >= 2, `the wrapping box at ${ w }: ${ lines( '.two', w ) }` );
	}
	assert.equal( lines( '.mixed' ), 1, 'a bold word inside the line is the same line' );
} );

test( 'negative control: an element with no words of its own is not counted', () => {
	assert.equal( lines( '.wrap' ), undefined );
} );
