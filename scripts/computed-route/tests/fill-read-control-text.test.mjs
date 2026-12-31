// A form control draws its words with no text node inside it, so the draft read takes its text properties off the control
// itself (lib/fill-read-collect.mjs::collectMany). MUST FAIL on a read that asks for a text node or a container's own words.
// Must NOT fire on a control that shows no words (a tick box, a slider). Served local draft, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>
<input class="one" type="text" style="font-size:15px">
<select class="list" style="font-size:15px"><option>Pick one</option></select>
<textarea class="box" style="font-size:15px"></textarea>
<input class="file" type="file" style="font-size:15px">
<input class="set" type="text" style="font-size:15px;line-height:20px">
<input class="tick" type="checkbox">
<input class="slide" type="range">
</main></body></html>`;
const CONTROLS = [ '.one', '.list', '.box', '.file', '.set', '.tick', '.slide' ];
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: CONTROLS.map( ( draftRef ) => ( { name: 'sgs/text', draftRef, attributes: {} } ) ) } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-control-text-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const at = ( i ) => read.widths[ 1440 ][ `${ i }:` ];

test( 'MUST FAIL: a field, a list and a file field each read their own normal line and its height', () => {
	for ( const i of [ 1, 2, 4 ] ) {
		assert.equal( at( i ).styles[ 'line-height' ], 'normal', `${ CONTROLS[ i - 1 ] } reads no line height` );
		assert.ok( at( i ).normalLineHeight > 0, `${ CONTROLS[ i - 1 ] } has no measured normal line` );
	}
} );

test( 'negative control: a message box keeps the read it had', () => {
	assert.equal( at( 3 ).styles[ 'line-height' ], undefined );
} );

test( 'a field that states its line height reads that one', () => {
	assert.equal( at( 5 ).styles[ 'line-height' ], '20px' );
} );

test( 'negative control: a tick box and a slider show no words and read no line height', () => {
	assert.equal( at( 6 ).styles[ 'line-height' ], undefined );
	assert.equal( at( 7 ).styles[ 'line-height' ], undefined );
} );
