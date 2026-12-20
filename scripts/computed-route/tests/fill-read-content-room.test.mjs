// The room an element's own content takes (lib/fill-read-collect.mjs::contentRoom), which says whether a size the draft
// declares can be held by a block's minimum size (lib/fill-dimensions.mjs, lib/fill-height-floor.mjs). Real case, Mama's
// header 2026-12-20: the 48px basket button's width was refused ("the content is of unknown width") and written as Custom CSS.
// Run: node --test tests/fill-read-content-room.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { contentExtent } from '../lib/fill-dimensions.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
* { box-sizing: border-box } body { margin: 0; font: 16px/20px Arial }
.b { position: relative; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; border: 2px solid }
.g { width: 22px; height: 24px; flex: none } .badge { position: absolute; top: -6px; right: -6px; bottom: -9px; width: 20px }
.host { display: contents } .tall { width: 200px; height: 20px; line-height: 40px } .over { width: 40px; height: 40px; display: block } .wide { width: 90px; height: 70px }
.gap { margin: 0 3px 5px 4px }
</style></head><body>
<div class="b plain"><svg class="g" viewBox="0 0 1 1"></svg></div>
<div class="b badged"><svg class="g" viewBox="0 0 1 1"></svg><span class="badge">2</span></div>
<div class="b hosted"><x-host class="host"><svg class="g gap" viewBox="0 0 1 1"></svg></x-host></div>
<div class="b lettered">A<span class="badge">2</span></div>
<div class="tall">A line</div>
<div class="over"><div class="wide"></div></div>
<div class="b bare"></div>
<p>Some <a class="inline" href="#">inline</a> text</p>
</body></html>`;
const NAMES = [ 'plain', 'badged', 'hosted', 'lettered', 'tall', 'over', 'bare', 'inline' ];
const TREE = NAMES.map( ( n ) => ( { name: 'sgs/container', draftRef: `.${ n }`, attributes: {} } ) );

let served;
let read;
let nodes;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-content-room-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	nodes = skeletonNodes( TREE );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
} );
after( () => served?.close() );
const room = ( name ) => read.widths[ 1440 ][ `${ NAMES.indexOf( name ) }:` ].content;

test( 'MUST FAIL: a glyph centred in a fixed button takes the glyph and the border, so the declared size holds it', () => {
	assert.deepEqual( room( 'plain' ), { w: 26, h: 28 } );
	const i = NAMES.indexOf( 'plain' );
	assert.equal( contentExtent( { nodes, reads: read }, nodes[ i ], nodes[ i ].targets[ 0 ], 'w', 1440 ), 26, 'the size rule reads it' );
} );

test( 'MUST FAIL: a count badge hanging off the corner is not the button\'s content', () => {
	assert.deepEqual( room( 'badged' ), { w: 26, h: 28 } );
} );

test( 'a display: contents wrapper stands for its children, and a child\'s margins are room it takes', () => {
	assert.deepEqual( room( 'hosted' ), { w: 33, h: 33 } );
} );

test( 'MUST FAIL: a line box taller than the box overflows it, though its glyphs fit', () => {
	assert.ok( room( 'tall' ).h >= 29, JSON.stringify( room( 'tall' ) ) );
} );

test( 'MUST FAIL: a child larger than the box is the larger size', () => {
	assert.deepEqual( room( 'over' ), { w: 90, h: 70 } );
} );

test( 'an empty box takes its border; text under a hanging badge, and an inline element, say nothing', () => {
	assert.deepEqual( room( 'bare' ), { w: 4, h: 4 } );
	assert.equal( room( 'lettered' ).h, undefined );
	assert.equal( room( 'inline' ), undefined );
} );
