// A file control is drawn by its drop area: the page read gives the area's border colour at rest and what the draft's hover
// rule turns it to (lib/fill-read-collect.mjs, `form.zoneEdge`), which lib/fill-form-parts.mjs saves on a field with no form.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
label { display: block; border: 1px dashed rgb(201, 194, 184) }
.up:hover { border-color: rgb(20, 20, 20) !important }
.plain { border: 0 }
</style></head><body><main>
<label class="up">Drop a photo here<input id="a" type="file" style="position:absolute;opacity:0"></label>
<label class="plain">Another file<input id="b" type="file"></label>
</main></body></html>`;
const TREE = [ { name: 'sgs/form-field-file', draftRef: '#a', attributes: {} }, { name: 'sgs/form-field-file', draftRef: '#b', attributes: {} } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-zone-edge-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

test( 'MUST FAIL WITHOUT THE READ: a drop area gives its border colour and its hover colour', () => {
	assert.deepEqual( read.widths[ 1440 ][ '0:' ].form.zoneEdge, { base: 'rgb(201, 194, 184)', hover: 'rgb(20, 20, 20)' } );
} );

test( 'MUST PASS: a file control with no drawn area gives none', () => {
	assert.equal( read.widths[ 1440 ][ '1:' ].form.zoneEdge, undefined );
} );
