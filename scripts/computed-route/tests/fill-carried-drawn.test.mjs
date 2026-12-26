// A carried space (lib/fill-spacing.mjs::carriedGaps) is the margin of a draft wrapper the skeleton dissolved. Where the draft
// draws something between the two neighbours, such as the choices a buy box draws itself, the space is that thing's. Real case:
// a product's short line carried 804px under it, the height of the choices drawn below it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { carriedGaps } from '../lib/fill-spacing.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0; font: 16px/20px sans-serif } p, h2 { margin: 0 }
.choices div { height: 300px; background: #eee }
.group { margin-bottom: 28px }
.rule { height: 2px; background: #000; margin-top: 30px }
.ghost { position: absolute; top: 0; left: 0; width: 5px; height: 5px; background: red }
</style></head><body>
<section class="a"><p class="one">Short line</p><div class="choices"><div>Choices</div></div><p class="two">Gift switch</p><button>Add</button><p class="three">Under the button</p></section>
<section class="b"><div class="group"><h2 class="four">Heading in a group</h2><span class="ghost"></span></div><p class="five">Body</p></section>
<section class="c"><div class="group"><h2 class="six">Heading</h2><div class="rule"></div></div><p class="seven">Body</p></section>
</body></html>`;

const NAMES = [ 'one', 'two', 'three', 'four', 'five', 'six', 'seven' ];
const TREE = NAMES.map( ( n ) => ( { name: 'sgs/text', draftRef: `.${ n }`, attributes: {} } ) );

let served;
let reads;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-carried-drawn-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	reads = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

const carried = ( names, known = true ) => {
	const snaps = names.map( ( n ) => reads.widths[ 1440 ][ `${ NAMES.indexOf( n ) }:` ] );
	return carriedGaps( snaps.map( ( s ) => s.layoutRect ), snaps.map( () => ( { top: 0, bottom: 0 } ) ), true, known ? snaps.map( ( s ) => s.drawnBefore ) : [] ).map( ( c ) => c.at );
};

test( 'MUST FAIL: nothing is carried over choices or a button the draft draws between two neighbours', () => {
	assert.deepEqual( carried( [ 'one', 'two' ] ), [] );
	assert.deepEqual( carried( [ 'two', 'three' ] ), [] );
	assert.deepEqual( carried( [ 'one', 'two' ], false ), [ 0 ], 'the gap alone would be carried' );
} );

test( 'negative control: a dissolved wrapper\'s margin is still carried, with an absolute element beside it', () => {
	assert.deepEqual( carried( [ 'four', 'five' ] ), [ 0 ] );
} );

test( 'something drawn after the upper element inside its own dropped wrapper counts as between', () => {
	assert.deepEqual( carried( [ 'six', 'seven' ] ), [] );
} );
