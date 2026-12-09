// Each read records which draft element it read (`el`, its place in the document: lib/fill-read-collect.mjs::collectMany), so
// two parts that share one box are still told apart as two draft elements (lib/fill-residual-css.mjs::oneElement). Real case,
// Indus header 2026-12-09: the logo's host and the svg inside it are one 280x63 box; the host states the height and the svg
// 100%, and without the element's place the height was written once, on the svg, at 100%.
// Run: node tools/run-tests.mjs tests/fill-read-element-place.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 } .host { display: block; height: 63px; width: 280px } .host svg { display: block; height: 100%; width: 100% }
</style></head><body>
<span class="host"><svg viewBox="0 0 280 63"><rect width="280" height="63"/></svg></span>
<div style="position:relative;height:40px"><i class="under" style="position:absolute;inset:0"></i><i class="over" style="position:absolute;inset:0"></i></div>
</body></html>`;

const TREE = [ '.host', '.host > svg', 'span.host', '.under', '.over' ].map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) );
let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-place-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

test( 'MUST FAIL: a host and the drawing filling it share a box but are read as two elements', () => {
	const [ host, svg ] = [ read.widths[ 1440 ][ '0:' ], read.widths[ 1440 ][ '1:' ] ];
	assert.deepEqual( host.rect, svg.rect, 'the planted pair is one box' );
	assert.equal( typeof host.el, 'string' );
	assert.equal( typeof svg.el, 'string' );
	assert.notEqual( host.el, svg.el );
} );

test( 'MUST FAIL: two siblings stacked on one box are read as two elements', () => {
	const [ under, over ] = [ read.widths[ 1440 ][ '3:' ], read.widths[ 1440 ][ '4:' ] ];
	assert.deepEqual( under.rect, over.rect, 'the planted pair is one box' );
	assert.notEqual( under.el, over.el );
} );

test( 'negative control: two finders resolving to one element record one place', () => {
	assert.equal( read.widths[ 1440 ][ '2:' ].el, read.widths[ 1440 ][ '0:' ].el );
} );
