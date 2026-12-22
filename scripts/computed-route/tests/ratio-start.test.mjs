// A draft box with a preferred aspect ratio starts in a grid or flex row left at `normal` (CSS Grid 6.2), and its computed
// `align-self` still says auto: the read states `start` where the box keeps its ratio beside another box
// (lib/fill-read-collect.mjs), so a clone parent that stretches its items does not overrule the ratio. Served local draft, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
body{margin:0}.tall{height:600px}.card{width:100%;aspect-ratio:16/10;background:#ccc}
.grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.centred{display:flex;align-items:center}.centred>*{flex:1}
.stretched{display:grid;grid-template-columns:1fr 1fr;align-items:stretch}
@media (max-width:700px){.grid{grid-template-columns:minmax(0,1fr)}}
</style></head><body><main>
<div class="grid"><div class="tall"></div><div class="card a"></div></div>
<div class="grid"><div class="card b"></div></div>
<div class="centred"><div class="tall"></div><div class="card c"></div></div>
<div class="stretched"><div class="tall"></div><div class="card d"></div></div>
<div><div class="tall" style="display:inline-block;width:40%;vertical-align:top"></div><div class="card e" style="display:inline-block;width:40%"></div></div>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ '.a', '.b', '.c', '.d', '.e' ].map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) ) } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'ratio-start-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const self = ( id, w = 1440 ) => read.widths[ w ][ id ].styles[ 'align-self' ];

test( 'MUST FAIL: a ratio box beside a taller one in a grid left at normal reads its start', () => {
	assert.equal( self( '1:' ), 'start' );
} );

test( 'negative control: stacked, alone, centred by its parent, stretched or in block flow reads what the draft computes', () => {
	assert.equal( self( '1:', 375 ), 'auto', 'stacked: nothing beside it' );
	for ( const id of [ '2:', '3:', '4:', '5:' ] ) {
		assert.equal( self( id ), 'auto', id );
	}
} );
