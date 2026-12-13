// Fix card R082, the marker's colour: a label whose leading marker is a drawn glyph (the Indus careers pin: an svg with a transparent
// background and a stroke of currentColor, lib/skeleton-drawn-lead.mjs::leadFinder at the label's `::before` layer) must give its dot
// colour setting the glyph's own painted colour, never the svg's background-color (transparent, which would paint the marker clear).
// Run through the real draft read (lib/fill-read.mjs::readDraft) on a served page.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { leadFinder } from '../lib/skeleton-drawn-lead.mjs';

const PIN = ( paint ) => `<svg width="14" height="14" viewBox="0 0 20 20" style="display:block"><path d="M10 18s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z" ${ paint }/></svg>`;
const STROKE = 'stroke="currentColor" stroke-width="1.7" fill="none"';
const PILL = 'display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:#F2F5F7;';
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0">
<span class="stroked" style="${ PILL }color:#0A7EA8">${ PIN( STROKE ) }Birmingham B11</span>
<span class="filled" style="${ PILL }color:#444">${ PIN( 'fill="#C0392B" stroke="none"' ) }Leeds</span>
<span class="clear" style="${ PILL }color:#444">${ PIN( 'fill="none" stroke="none"' ) }Nowhere</span>
<span class="dot" style="${ PILL }color:#444"><i style="display:block;width:8px;height:8px;border-radius:50%;background:#2E9E5B"></i>Open</span>
</body></html>`;
const CLASSES = [ '.stroked', '.filled', '.clear', '.dot' ];
// The leading layer of a label is read at the draft's glyph (js finder for the svg, a selector for the dot element).
const TREE = CLASSES.map( ( draftRef, i ) => ( { name: 'sgs/label', draftRef, draftSlots: { '::before': 3 === i ? '.dot > i' : leadFinder() }, attributes: { dot: true } } ) );
let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-glyph-marker-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

const at = ( i, w = 1440 ) => read.widths[ w ][ `${ i }:::before` ];

test( 'MUST FAIL: the pin\'s dot colour is its own stroke colour (currentColor resolved to the label\'s colour), not the svg\'s transparent background', () => {
	assert.equal( at( 0 ).tag, 'svg' );
	assert.equal( at( 0 ).styles[ 'background-color' ], 'rgb(10, 126, 168)', `background-color is ${ at( 0 ).styles[ 'background-color' ] }` );
	for ( const w of [ 375, 768 ] ) {
		assert.equal( at( 0, w ).styles[ 'background-color' ], 'rgb(10, 126, 168)', `${ w }px` );
	}
} );

test( 'a filled glyph gives its fill', () => {
	assert.equal( at( 1 ).styles[ 'background-color' ], 'rgb(192, 57, 43)' );
} );

test( 'a glyph that paints nothing gives no colour at all (the block keeps its own default), never a transparent one', () => {
	assert.equal( at( 2 ).tag, 'svg' );
	assert.ok( ! ( 'background-color' in at( 2 ).styles ), `background-color is ${ at( 2 ).styles[ 'background-color' ] }` );
	assert.ok( ! ( 'background-color' in ( read.declared[ 1440 ][ '2:::before' ] || {} ) ) );
} );

test( 'negative control: a leading dot element keeps its own background, and the pill\'s root read is not touched', () => {
	assert.equal( at( 3 ).styles[ 'background-color' ], 'rgb(46, 158, 91)' );
	assert.equal( read.widths[ 1440 ][ '0:' ].styles[ 'background-color' ], 'rgb(242, 245, 247)' );
} );
