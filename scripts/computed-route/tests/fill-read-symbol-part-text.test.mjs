// A node's text look is read from its words, never from a symbol-only read element inside it that sits before them
// (lib/fill-read-collect.mjs::collectMany adds each such element to `textOthers`): the Eye Care product page's trust list draws a
// 26px circle holding a 12px tick before each 14.5px sentence, the row's first text was the tick, and Fill read the row at 12px
// and wrote 12 into itemFontSize, which paints the words (EC-121, EC-242). MUST FAIL on the read before it. Negative controls:
// the symbol part reads its own size, a row whose only text is the symbol keeps it, a part holding a digit (a step number) is
// words, and a symbol another node's root reads is that node's. Served local draft, no site. Mutation list:
// tests/fill-read-symbol-part-text.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const ROW = 'display:flex;gap:10px;font-size:14.5px;color:rgb(20, 20, 20)';
const MARK = 'display:inline-flex;width:26px;height:26px;border-radius:999px;background:rgb(230, 240, 235);font-size:12px;color:rgb(30, 90, 60)';
const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>
<div class="tick"><div class="row" style="${ ROW }"><span class="mark" style="${ MARK }">\u2713</span><span class="words">Genuine and boxed with the brand's own case</span></div></div>
<div class="lone"><div class="row" style="${ ROW }"><span class="mark" style="${ MARK }">\u2713</span></div></div>
<div class="step"><div class="row" style="${ ROW }"><span class="mark" style="${ MARK }">1</span><span class="words">Choose your frame</span></div></div>
<div class="other"><div class="row" style="${ ROW }"><span class="mark" style="${ MARK }">\u2713</span><span class="words">Free UK delivery</span></div></div>
</main></body></html>`;
const ITEM = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)';
const ICON = `${ ITEM } > .sgs-icon-list__icon`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/icon-list', draftRef: '.tick', draftSlots: { [ ITEM ]: '.tick .row', [ ICON ]: '.tick .mark' }, attributes: {} },
	{ name: 'sgs/icon-list', draftRef: '.lone', draftSlots: { [ ITEM ]: '.lone .row', [ ICON ]: '.lone .mark' }, attributes: {} },
	{ name: 'sgs/icon-list', draftRef: '.step', draftSlots: { [ ITEM ]: '.step .row', [ ICON ]: '.step .mark' }, attributes: {} },
	{ name: 'sgs/icon-list', draftRef: '.other', draftSlots: { [ ITEM ]: '.other .row' }, attributes: {} },
	{ name: 'sgs/text', draftRef: '.other .mark', attributes: {} },
] } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-symbol-part-text-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const style = ( id, p ) => read.widths[ 1440 ][ id ].styles[ p ];
const idOf = ( owner, slot ) => `${ owner }:${ slot }`;

test( 'MUST FAIL: the row reads its words\' size and colour, not the tick part\'s', () => {
	assert.equal( style( idOf( 1, ITEM ), 'font-size' ), '14.5px', 'MUST FAIL: the tick\'s 12px' );
	assert.equal( style( idOf( 1, ITEM ), 'color' ), 'rgb(20, 20, 20)', 'MUST FAIL: the tick\'s green' );
} );

test( 'negative controls: the symbol part reads its own look, a row of symbols only keeps them, a digit is words, another node\'s symbol is left alone', () => {
	assert.equal( style( idOf( 1, ICON ), 'font-size' ), '12px', 'the tick part reads its own size' );
	assert.equal( style( idOf( 2, ITEM ), 'font-size' ), '12px', 'a row whose only text is the symbol reads it' );
	assert.equal( style( idOf( 3, ITEM ), 'font-size' ), '12px', 'a digit before the words is the row\'s first text' );
	assert.equal( style( idOf( 4, ITEM ), 'font-size' ), '14.5px', 'a symbol another node reads is that node\'s and the words still lead' );
} );
