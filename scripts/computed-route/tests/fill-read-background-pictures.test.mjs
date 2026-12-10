// The page read (lib/fill-read-collect.mjs, snap.backgroundPictures): the pictures an element's descendants draw as a CSS background
// (a childless, wordless element with one url() layer that is shown), in document order, so a list whose tiles draw their picture as
// `background-image:url({{ s.img }})` can give each tile its own (lib/fill-list-content.mjs::withPictures). A gradient, a hidden
// element, one holding words or an element, and two layers are no picture. Needs a browser (the page is read).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const A = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 30 20%27%3E%3Crect width=%2730%27 height=%2720%27 fill=%27red%27/%3E%3C/svg%3E';
const B = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27%3E%3Crect width=%2720%27 height=%2720%27 fill=%27blue%27/%3E%3C/svg%3E';
const bg = ( src ) => `<span class="pic" style="position:absolute;inset:0;background-size:cover;background-image:url(&quot;${ src }&quot;)"></span>`;
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0 } .grid { display: grid; grid-template-columns: repeat(3, 100px); gap: 10px } .tile { position: relative; height: 80px; display: block }
.veil { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.7)) }
</style></head><body><main>
<div class="tiles grid">
<button class="tile">${ bg( A ) }<span class="veil"></span><span class="name">Pilot</span></button>
<button class="tile"><span class="veil"></span><span class="name">Round</span></button>
<button class="tile">${ bg( B ) }<span class="veil"></span><span class="name">Square</span></button>
</div>
<div class="plain grid"><span class="tile veil"></span><span class="tile veil"></span></div>
<div class="hidden grid">${ bg( A ).replace( 'style="', 'style="display:none;' ) }${ bg( B ).replace( 'style="', 'style="display:none;' ) }</div>
<div class="nested grid"><div class="tile" style="background-image:url(&quot;${ A }&quot;)"><span></span></div></div>
<div class="words grid"><span class="tile" style="background-image:url(&quot;${ A }&quot;)">Words inside</span><span class="tile" style="background-image:url(&quot;${ B }&quot;)">More words</span></div>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/container', draftRef: '.tiles', attributes: {} },
	{ name: 'sgs/container', draftRef: '.plain', attributes: {} },
	{ name: 'sgs/container', draftRef: '.hidden', attributes: {} },
	{ name: 'sgs/container', draftRef: '.nested', attributes: {} },
	{ name: 'sgs/container', draftRef: '.words', attributes: {} },
] } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-bg-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const backgrounds = ( id ) => read.widths[ 1440 ][ id ].backgroundPictures;

test( 'MUST FAIL: the grid lists the pictures its tiles draw as backgrounds in document order, a tile without one adding none', () => {
	assert.deepEqual( backgrounds( '1:' ), [ A, B ] );
} );

test( 'negative control: gradients, hidden elements and elements holding an element or words are no picture', () => {
	assert.equal( backgrounds( '2:' ), null, 'a gradient only' );
	assert.equal( backgrounds( '3:' ), null, 'hidden' );
	assert.equal( backgrounds( '4:' ), null, 'holds an element' );
	assert.equal( backgrounds( '5:' ), null, 'holds words' );
} );
