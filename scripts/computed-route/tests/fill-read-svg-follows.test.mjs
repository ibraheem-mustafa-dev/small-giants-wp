// Whether a draft svg's paint follows the text colour around it (lib/fill-read-collect.mjs `svg.followsColour`), read in a
// real browser. An ink outline painted `stroke="#141414"` inside an ink link equals the link's colour at rest, and the read
// writes it as currentColor, but it keeps its ink when the link turns another colour on hover: it does not follow. A glyph
// painted currentColor (in an attribute or a stylesheet) does. Fill's brand glyph look reads it (lib/fill-brand-glyph.mjs).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0 } a { color: #141414; display: inline-flex; width: 40px; height: 40px } .css path { stroke: currentColor } .slow svg { transition: color 5s }
</style></head><body>
<a class="fixed" href="#"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141414"><path d="M2 2h20v20H2z"/></svg></a>
<a class="attr" href="#"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M2 2h20v20H2z"/></svg></a>
<a class="css" href="#"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M2 2h20v20H2z"/></svg></a>
<a class="slow" href="#"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M2 2h20v20H2z"/></svg></a>
</body></html>`;

const TREE = [ '.fixed', '.attr', '.css', '.slow' ].map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) );
let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-follows-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

test( 'MUST FAIL: an ink stroke that only equals the link colour does not follow it; currentColor in an attribute or a stylesheet does', () => {
	const at = ( i ) => read.widths[ 1440 ][ `${ i }:` ].svg;
	assert.equal( at( 0 ).followsColour, false );
	assert.match( at( 0 ).markup, /currentColor/, 'the markup alone cannot tell: the read writes the equal paint as currentColor' );
	assert.equal( at( 1 ).followsColour, true );
	assert.equal( at( 2 ).followsColour, true );
	assert.equal( at( 3 ).followsColour, true, 'a colour transition on the svg does not hide the probe' );
} );
